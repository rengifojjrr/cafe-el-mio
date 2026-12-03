// Sitio web: los pedidos de la tienda en línea y las solicitudes (mayoristas, consulta de producto y
// contacto). No los crea la app: los escribe el servidor cuando alguien los manda desde el sitio y
// bajan con la sincronización de siempre (ver docs/SUPABASE.md). Aquí se listan y se atienden:
// cambiar el estado (el de un pedido lo ve el cliente en la página de su pedido; el de una solicitud,
// solo el equipo; queda en el historial con quién y cuándo, y en la auditoría) y la nota interna. Solo Administración; Dirección los mira dentro de la
// línea, en solo lectura. Las reglas puras (etiquetas, filtros) están en domain/web.ts.
import { z } from 'zod';
import type { WebRequest, WebRequestStatus } from '../data/types';
import { type FiltroWeb, KIND_LABEL, filtrarWeb, leerSolicitud, porFecha, quien, statusLabel } from '../domain/web';
import { type Ctx, NotFoundError, ValidationError, audit, guard, mutate, nowIso } from './context';
import { markNotificationsRead } from './messages';

/** Quién hizo un cambio de estado: la web (el cliente al mandarlo) o alguien del equipo. */
export const WEB_AUTOR = 'web';

export interface WebHistoryView {
  status: WebRequestStatus;
  at: string;
  by: string;
  /** «La web (el cliente)» o el nombre de quien lo cambió. */
  byName: string;
  /** El estado como lo ve el cliente. */
  label: string;
}

export interface WebRequestView extends WebRequest {
  quien: string;
  historyView: WebHistoryView[];
  /** Los productos del catálogo con el mismo SKU que el pedido o la consulta (para abrir su ficha). */
  productos: Record<string, { id: string; name: string }>;
}

/** Todo lo que llegó de la web, lo más nuevo primero (con un filtro, solo lo que coincide). */
export async function listarWeb(ctx: Ctx, filtro?: FiltroWeb): Promise<WebRequest[]> {
  guard(ctx, 'web.read');
  const todo = (await ctx.repo.webRequests.all()).map(leerSolicitud).sort(porFecha);
  return filtro ? filtrarWeb(todo, filtro) : todo;
}

/** Cuántos están sin atender («nuevo»). */
export async function contarNuevos(ctx: Ctx): Promise<number> {
  guard(ctx, 'web.read');
  return (await ctx.repo.webRequests.where('status', 'nuevo')).length;
}

/** Un pedido o una solicitud, con el historial en palabras. */
export async function verSolicitud(ctx: Ctx, id: string): Promise<WebRequestView> {
  guard(ctx, 'web.read');
  const raw = await ctx.repo.webRequests.get(id);
  if (!raw) throw new NotFoundError('ese pedido o solicitud de la web');
  const w = leerSolicitud(raw);
  const skus = new Set([w.sku ?? '', ...(w.lines ?? []).map((l) => l.sku)].filter(Boolean));
  const [users, products] = await Promise.all([ctx.repo.users.all(), skus.size ? ctx.repo.products.all() : Promise.resolve([])]);
  const nombres = new Map(users.map((u) => [u.id, u.name]));
  return {
    ...w,
    quien: quien(w),
    productos: Object.fromEntries(products.filter((p) => skus.has(p.sku)).map((p) => [p.sku, { id: p.id, name: p.name }])),
    historyView: w.history.map((h) => ({
      ...h,
      byName: h.by === WEB_AUTOR ? 'La web (el cliente)' : (nombres.get(h.by) ?? (h.by === ctx.actor.userId ? ctx.actor.name : 'Alguien del equipo')),
      label: statusLabel(w.kind, h.status),
    })),
  };
}

/** El registro, o «no encontré» (se pregunta antes de abrir la transacción: Dexie cambia los errores de adentro). */
async function existente(ctx: Ctx, id: string): Promise<WebRequest> {
  const raw = await ctx.repo.webRequests.get(id);
  if (!raw) throw new NotFoundError('ese pedido o solicitud de la web');
  return raw;
}

const statusSchema = z.enum(['nuevo', 'en_curso', 'resuelto', 'descartado'] satisfies WebRequestStatus[], { error: 'Ese estado no existe.' });

/**
 * Pasa un pedido o una solicitud a otro estado. El de un pedido lo ve el cliente en la página de su
 * pedido («Confirmado», «Entregado»…); el de una solicitud es solo para el equipo. Queda en el historial (quién y cuándo) y en la auditoría. Solo se cambia el estado:
 * lo que mandó el cliente queda como llegó.
 */
export async function cambiarEstado(ctx: Ctx, id: string, status: WebRequestStatus): Promise<WebRequest> {
  guard(ctx, 'web.manage');
  const nuevo = statusSchema.parse(status);
  await existente(ctx, id);
  return mutate(ctx, async () => {
    const raw = await existente(ctx, id);
    const w = leerSolicitud(raw);
    if (w.status === nuevo) throw new ValidationError(`Ya está «${statusLabel(w.kind, nuevo)}».`);
    const history = [...(Array.isArray(raw.history) ? raw.history : []), { status: nuevo, at: nowIso(ctx), by: ctx.actor.userId }];
    const cambiado: WebRequest = { ...raw, status: nuevo, history };
    await ctx.repo.webRequests.put(cambiado);
    await audit(ctx, 'web.estado', 'webRequest', id, `${KIND_LABEL[w.kind]} ${w.ref} de ${quien(w)}: de «${statusLabel(w.kind, w.status)}» a «${statusLabel(w.kind, nuevo)}»`);
    return leerSolicitud(cambiado);
  });
}

const notaSchema = z.string().trim().max(2000, 'La nota es muy larga (2000 letras como mucho).');

/** La nota interna del equipo (el cliente no la ve). Vacía, se quita. */
export async function guardarNota(ctx: Ctx, id: string, nota: string): Promise<WebRequest> {
  guard(ctx, 'web.manage');
  const texto = notaSchema.parse(nota);
  await existente(ctx, id);
  return mutate(ctx, async () => {
    const raw = await existente(ctx, id);
    if ((raw.note ?? '') === texto) return leerSolicitud(raw);
    const { note: _antes, ...resto } = raw;
    const cambiado: WebRequest = texto ? { ...resto, note: texto } : resto;
    await ctx.repo.webRequests.put(cambiado);
    const w = leerSolicitud(cambiado);
    await audit(ctx, 'web.nota', 'webRequest', id, texto ? `Nota interna de ${w.ref}: ${texto.length > 80 ? `${texto.slice(0, 80)}…` : texto}` : `Nota interna de ${w.ref} borrada`);
    return w;
  });
}

/**
 * Al abrir un pedido o una solicitud, sus avisos de la campana quedan leídos (los de quien lo abre).
 * Con «ver como…» no se cambia nada. Devuelve cuántos marcó.
 */
export async function marcarAvisosLeidos(ctx: Ctx, id: string): Promise<number> {
  guard(ctx, 'web.read');
  if (ctx.actor.readOnly) return 0;
  const link = `/${ctx.line}/web/${id}`;
  const ids = (await ctx.repo.notifications.where('userId', ctx.actor.userId)).filter((n) => !n.read && n.link === link).map((n) => n.id);
  if (ids.length) await markNotificationsRead(ctx, ids);
  return ids.length;
}
