// Sitio web: pedidos de la tienda en línea y solicitudes (mayoristas, consulta de producto y
// contacto). Reglas puras: las etiquetas de cada estado (las mismas que ve el cliente en la web),
// cómo leer un registro que escribió otro programa, los filtros y los enlaces de contacto.
import type { WebRequest, WebRequestKind, WebRequestLine, WebRequestStatus } from '../data/types';

export const WEB_KINDS: readonly WebRequestKind[] = ['pedido', 'mayorista', 'producto', 'contacto'];
export const WEB_STATUSES: readonly WebRequestStatus[] = ['nuevo', 'en_curso', 'resuelto', 'descartado'];

export const KIND_LABEL: Record<WebRequestKind, string> = {
  pedido: 'Pedido de la tienda',
  mayorista: 'Solicitud mayorista',
  producto: 'Consulta de producto',
  contacto: 'Contacto',
};

/** Para el filtro por tipo. */
export const KIND_SHORT: Record<WebRequestKind, string> = {
  pedido: 'Pedidos',
  mayorista: 'Mayoristas',
  producto: 'Producto',
  contacto: 'Contacto',
};

// Las palabras de cada estado. Las de un pedido son las que ve el cliente en la página de su pedido;
// las de una solicitud son del equipo (el sitio no le muestra al cliente el estado de su solicitud).
const STATUS_PEDIDO: Record<WebRequestStatus, string> = { nuevo: 'Por confirmar', en_curso: 'Confirmado', resuelto: 'Entregado', descartado: 'Cancelado' };
const STATUS_SOLICITUD: Record<WebRequestStatus, string> = { nuevo: 'Nueva', en_curso: 'En curso', resuelto: 'Atendida', descartado: 'Descartada' };

/** El estado como lo ve el cliente en la web («Por confirmar», «Atendida»…). */
export function statusLabel(kind: WebRequestKind, status: WebRequestStatus): string {
  return (kind === 'pedido' ? STATUS_PEDIDO : STATUS_SOLICITUD)[status];
}

const ACCION_PEDIDO: Record<WebRequestStatus, string> = {
  nuevo: 'Volver a «Por confirmar»',
  en_curso: 'Confirmar pedido',
  resuelto: 'Marcar entregado',
  descartado: 'Cancelar pedido',
};
const ACCION_SOLICITUD: Record<WebRequestStatus, string> = {
  nuevo: 'Volver a «Nueva»',
  en_curso: 'Pasar a «En curso»',
  resuelto: 'Marcar atendida',
  descartado: 'Descartar',
};

/** El botón que lleva a ese estado. */
export function statusAction(kind: WebRequestKind, status: WebRequestStatus): string {
  return (kind === 'pedido' ? ACCION_PEDIDO : ACCION_SOLICITUD)[status];
}

const FILTRO_GENERAL: Record<WebRequestStatus, string> = { nuevo: 'Nuevos', en_curso: 'En curso', resuelto: 'Resueltos', descartado: 'Descartados' };
const FILTRO_PEDIDO: Record<WebRequestStatus, string> = { nuevo: 'Por confirmar', en_curso: 'Confirmados', resuelto: 'Entregados', descartado: 'Cancelados' };
const FILTRO_SOLICITUD: Record<WebRequestStatus, string> = { nuevo: 'Nuevas', en_curso: 'En curso', resuelto: 'Atendidas', descartado: 'Descartadas' };

/** El estado en el filtro: en plural y, si se eligió un tipo, con las palabras de ese tipo. */
export function statusFilterLabel(status: WebRequestStatus, kind: WebRequestKind | '' = ''): string {
  return (kind === 'pedido' ? FILTRO_PEDIDO : kind ? FILTRO_SOLICITUD : FILTRO_GENERAL)[status];
}

/** El paso que sigue (el botón principal): nuevo → en curso → resuelto. */
export function nextStatus(status: WebRequestStatus): WebRequestStatus | null {
  return status === 'nuevo' ? 'en_curso' : status === 'en_curso' ? 'resuelto' : null;
}

/** A qué estados se puede pasar desde `status`: el que sigue primero; volver a «nuevo» al final. */
export function statusOptions(status: WebRequestStatus): WebRequestStatus[] {
  const next = nextStatus(status);
  const orden: WebRequestStatus[] = ['en_curso', 'resuelto', 'descartado', 'nuevo'];
  return [...(next ? [next] : []), ...orden.filter((s) => s !== status && s !== next)];
}

// ---------- Leer un registro que escribió otro programa ----------

const texto = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean' ? String(v) : '');
const numero = (v: unknown): number | undefined => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : undefined;
};
const objeto = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const esKind = (v: unknown): v is WebRequestKind => (WEB_KINDS as readonly unknown[]).includes(v);
const esStatus = (v: unknown): v is WebRequestStatus => (WEB_STATUSES as readonly unknown[]).includes(v);

/**
 * El registro tal como lo escribió el servidor, con lo que falte o venga mal puesto en su lugar
 * (texto vacío, sin líneas…): una pantalla nunca se cae por un dato raro de la web. Solo para
 * mostrar; al guardar se cambia el registro original.
 */
export function leerSolicitud(raw: unknown): WebRequest {
  const r = objeto(raw) ?? {};
  const fields: Record<string, string> = {};
  for (const [k, v] of Object.entries(objeto(r.fields) ?? {})) {
    const t = texto(v).trim();
    if (t) fields[k] = t;
  }
  const lines: WebRequestLine[] | undefined = Array.isArray(r.lines)
    ? r.lines.map((x) => {
        const l = objeto(x) ?? {};
        const qty = numero(l.qty) ?? 0;
        const unitPrice = numero(l.unitPrice) ?? 0;
        return { sku: texto(l.sku), name: texto(l.name), presentation: texto(l.presentation), qty, unitPrice, lineTotal: numero(l.lineTotal) ?? Math.round(qty * unitPrice * 100) / 100 };
      })
    : undefined;
  const envio = objeto(r.shipping);
  const history = (Array.isArray(r.history) ? r.history : [])
    .map((x) => objeto(x))
    .filter((h): h is Record<string, unknown> => Boolean(h) && esStatus(h!.status) && typeof h!.at === 'string')
    .map((h) => ({ status: h.status as WebRequestStatus, at: h.at as string, by: texto(h.by) }));
  const ref = texto(r.ref) || texto(r.id).replace(/^web-/, '');
  const total = numero(r.total);
  const units = numero(r.units);
  const sku = texto(r.sku);
  const note = texto(r.note);
  return {
    id: texto(r.id),
    ref,
    kind: esKind(r.kind) ? r.kind : 'contacto',
    lang: r.lang === 'en' ? 'en' : 'es',
    createdAt: texto(r.createdAt) || history[0]?.at || '',
    status: esStatus(r.status) ? r.status : 'nuevo',
    name: texto(r.name),
    company: texto(r.company),
    email: texto(r.email),
    phone: texto(r.phone),
    message: texto(r.message),
    fields,
    history,
    ...(sku ? { sku } : {}),
    ...(lines ? { lines } : {}),
    ...(units !== undefined ? { units } : {}),
    ...(total !== undefined ? { total } : {}),
    ...(envio ? { shipping: { line1: texto(envio.line1), line2: texto(envio.line2), city: texto(envio.city), state: texto(envio.state), zip: texto(envio.zip) } } : {}),
    ...(typeof r.ageChecked === 'boolean' ? { ageChecked: r.ageChecked } : {}),
    ...(note ? { note } : {}),
  };
}

/** Quién escribió: la empresa o, si no hay, el nombre (o el correo). */
export function quien(w: Pick<WebRequest, 'company' | 'name' | 'email'>): string {
  return w.company.trim() || w.name.trim() || w.email.trim() || 'Sin nombre';
}

// ---------- Lista y filtros ----------

export interface FiltroWeb {
  kind?: WebRequestKind | '';
  status?: WebRequestStatus | '';
  /** Referencia, nombre, empresa, correo o teléfono. */
  q?: string;
}

/** Sin acentos ni mayúsculas, para buscar. */
function clave(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

/** Más nuevo primero (la fecha en que llegó; a igual fecha, por referencia). */
export function porFecha(a: Pick<WebRequest, 'createdAt' | 'ref'>, b: Pick<WebRequest, 'createdAt' | 'ref'>): number {
  return b.createdAt.localeCompare(a.createdAt) || a.ref.localeCompare(b.ref);
}

export function filtrarWeb(lista: readonly WebRequest[], f: FiltroWeb): WebRequest[] {
  const q = clave(f.q ?? '');
  const digitos = q.replace(/\D/g, '');
  return lista.filter((w) => {
    if (f.kind && w.kind !== f.kind) return false;
    if (f.status && w.status !== f.status) return false;
    if (!q) return true;
    if (clave([w.ref, w.name, w.company, w.email, w.sku ?? ''].join(' ')).includes(q)) return true;
    // El teléfono, por sus números («(305) 555» encuentra «305-555-…»).
    return digitos.length >= 3 && w.phone.replace(/\D/g, '').includes(digitos);
  });
}

/** Cuántos hay por tipo y por estado (para los números de los filtros). */
export function contarWeb(lista: readonly WebRequest[]): { kind: Record<WebRequestKind, number>; status: Record<WebRequestStatus, number> } {
  const kind = Object.fromEntries(WEB_KINDS.map((k) => [k, 0])) as Record<WebRequestKind, number>;
  const status = Object.fromEntries(WEB_STATUSES.map((s) => [s, 0])) as Record<WebRequestStatus, number>;
  for (const w of lista) {
    kind[w.kind] += 1;
    status[w.status] += 1;
  }
  return { kind, status };
}

// ---------- Campos del formulario y contacto ----------

const CAMPO_LABEL: Record<string, string> = {
  businessType: 'Tipo de negocio',
  region: 'Región',
  interest: 'Interés',
  topic: 'Tema',
};
const VALOR_LABEL: Record<string, Record<string, string>> = {
  interest: { mazos: 'Mazos', premium: 'Premium', ambos: 'Mazos y premium' },
};

/** «businessType» → «Tipo de negocio»; uno que no se conoce, en palabras («deliveryDay» → «Delivery day»). */
export function campoLabel(key: string): string {
  if (CAMPO_LABEL[key]) return CAMPO_LABEL[key];
  const words = key
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .trim()
    .toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : key;
}

export function campoValor(key: string, value: string): string {
  return VALOR_LABEL[key]?.[value] ?? value;
}

/** `mailto:` solo para algo con forma de correo (lo escribió alguien en un formulario público). */
export function mailtoHref(email: string): string | null {
  const e = email.trim();
  return /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]+$/.test(e) ? `mailto:${encodeURIComponent(e).replace(/%40/g, '@')}` : null;
}

/** `tel:` con los números (y el + del principio); null si no parece un teléfono. */
export function telHref(phone: string): string | null {
  const t = phone.trim();
  const digits = t.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return null;
  return `tel:${t.startsWith('+') ? '+' : ''}${digits}`;
}
