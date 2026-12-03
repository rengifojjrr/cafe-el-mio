// Sitio web: los pedidos de la tienda en línea y las solicitudes que escribe el servidor
// (`webRequests`). Las etiquetas son las que ve el cliente en la web; cambiar el estado agrega al
// historial y a la auditoría sin tocar lo que mandó el cliente; la nota interna; leer un registro
// raro sin caerse; y los permisos: solo Administración (Dirección mira), nunca un vendedor ni un local.
import { beforeAll, describe, expect, it } from 'vitest';
import type { AppNotification, User, WebRequest } from '../../src/data/types';
import { openCoreRepo, openLineRepo } from '../../src/data/local/dexie';
import { LINE_TABLES, type LineRepo } from '../../src/data/repo';
import { type Action, type Actor, can, isWrite } from '../../src/domain/permissions';
import {
  campoLabel,
  campoValor,
  contarWeb,
  filtrarWeb,
  leerSolicitud,
  mailtoHref,
  nextStatus,
  porFecha,
  quien,
  statusAction,
  statusFilterLabel,
  statusLabel,
  statusOptions,
  telHref,
} from '../../src/domain/web';
import { seedEverything } from '../../src/seed';
import { type Ctx, ForbiddenError, NotFoundError, ValidationError, lineCtx } from '../../src/services/context';
import { cambiarEstado, contarNuevos, guardarNota, listarWeb, marcarAvisosLeidos, verSolicitud } from '../../src/services/web';

const NOW = new Date('2026-12-03T15:00:00Z');
const P = 'pruebas-web-';
let repo: LineRepo;
let users: User[];
let reloj = NOW.getTime();
const actorOf = (u: User, readOnly = false): Actor => ({ accountId: `tabaco:${u.id}`, userId: u.id, role: u.role, line: 'tabaco', storeId: u.storeId, name: u.name, readOnly });
const T = (a: Actor): Ctx => lineCtx('tabaco', a, { repo, now: () => new Date((reloj += 60_000)) });
const admin = () => users.find((u) => u.role === 'admin')!;
const vendedor = () => users.find((u) => u.role === 'seller')!;
const local = () => users.find((u) => u.role === 'store')!;
/** Dirección dentro de la línea: entra como Administración, en solo lectura (session.ts). */
const DIRECCION: Actor = { accountId: 'tabaco:direccion', userId: 'direccion', role: 'admin', line: 'tabaco', name: 'Dirección', readOnly: true };

/** Lo que escribe el servidor (tabaco.web_a_la_app): datos genéricos de ejemplo. */
function deLaWeb(ref: string, kind: WebRequest['kind'], at: string, extra: Partial<WebRequest> = {}): WebRequest {
  return {
    id: `web-${ref}`,
    ref,
    kind,
    lang: 'es',
    createdAt: at,
    status: 'nuevo',
    name: 'Cliente de Ejemplo',
    company: '',
    email: 'cliente@example.com',
    phone: '(305) 555-0100',
    message: '',
    fields: {},
    history: [{ status: 'nuevo', at, by: 'web' }],
    ...extra,
  };
}

const PEDIDO = deLaWeb('TNC-7K2M9Q', 'pedido', '2026-12-02T14:30:00.000Z', {
  lines: [
    { sku: 'SKU-001', name: 'Producto de ejemplo', presentation: 'Caja de 10', qty: 2, unitPrice: 45, lineTotal: 90 },
    { sku: 'SKU-002', name: 'Otro producto', presentation: 'Unidad', qty: 1, unitPrice: 12.5, lineTotal: 12.5 },
  ],
  units: 3,
  total: 102.5,
  shipping: { line1: '100 Calle Ejemplo', line2: 'Apto 2', city: 'Miami', state: 'FL', zip: '33101' },
  ageChecked: true,
  message: 'Dejar en la puerta.',
});
const MAYORISTA = deLaWeb('SOL-AB12CD', 'mayorista', '2026-12-03T13:00:00.000Z', {
  company: 'Tienda Ejemplo',
  message: 'Queremos precios por volumen.',
  fields: { businessType: 'Tienda', region: 'Sur de Florida', interest: 'ambos' },
});
const PRODUCTO = deLaWeb('SOL-CD34EF', 'producto', '2026-12-01T10:00:00.000Z', { name: '', company: 'Otra Tienda Ejemplo', phone: '', sku: 'SKU-001', message: '¿Lo tienen en caja?' });
const CONTACTO = deLaWeb('SOL-EF56GH', 'contacto', '2026-11-30T18:00:00.000Z', { fields: { topic: 'Otro' }, message: 'Hola.' });

beforeAll(async () => {
  const repos = { tabaco: openLineRepo('tabaco', P), cafe: openLineRepo('cafe', P) };
  await seedEverything(openCoreRepo(P), repos, NOW);
  repo = repos.tabaco;
  users = await repo.users.all();
  // Como si la sincronización los hubiera bajado del servidor.
  await repo.webRequests.bulkPut([PEDIDO, MAYORISTA, PRODUCTO, CONTACTO]);
  const aviso: AppNotification = { id: `ntf-web-${PEDIDO.ref}-${admin().id}`, userId: admin().id, kind: 'web_nueva', title: `Pedido de la web ${PEDIDO.ref}`, body: 'Cliente de Ejemplo · $102.50', link: `/tabaco/web/${PEDIDO.id}`, at: PEDIDO.createdAt, read: false };
  await repo.notifications.put(aviso);
});

describe('las etiquetas (las mismas que ve el cliente en la web)', () => {
  it('pedido: Por confirmar, Confirmado, Entregado, Cancelado; solicitudes: Nueva, En curso, Atendida, Descartada', () => {
    expect(['nuevo', 'en_curso', 'resuelto', 'descartado'].map((s) => statusLabel('pedido', s as WebRequest['status']))).toEqual(['Por confirmar', 'Confirmado', 'Entregado', 'Cancelado']);
    for (const k of ['mayorista', 'producto', 'contacto'] as const) {
      expect(['nuevo', 'en_curso', 'resuelto', 'descartado'].map((s) => statusLabel(k, s as WebRequest['status']))).toEqual(['Nueva', 'En curso', 'Atendida', 'Descartada']);
    }
    expect(statusAction('pedido', 'en_curso')).toBe('Confirmar pedido');
    expect(statusAction('pedido', 'descartado')).toBe('Cancelar pedido');
    expect(statusAction('contacto', 'resuelto')).toBe('Marcar atendida');
    expect(statusFilterLabel('resuelto')).toBe('Resueltos');
    expect(statusFilterLabel('resuelto', 'pedido')).toBe('Entregados');
    expect(statusFilterLabel('resuelto', 'mayorista')).toBe('Atendidas');
  });

  it('el paso que sigue va primero; nunca se ofrece el estado de ahora', () => {
    expect(nextStatus('nuevo')).toBe('en_curso');
    expect(nextStatus('en_curso')).toBe('resuelto');
    expect(nextStatus('resuelto')).toBeNull();
    expect(statusOptions('nuevo')).toEqual(['en_curso', 'resuelto', 'descartado']);
    expect(statusOptions('en_curso')).toEqual(['resuelto', 'descartado', 'nuevo']);
    expect(statusOptions('descartado')).toEqual(['en_curso', 'resuelto', 'nuevo']);
  });

  it('los campos del formulario en palabras', () => {
    expect(campoLabel('businessType')).toBe('Tipo de negocio');
    expect(campoLabel('topic')).toBe('Tema');
    expect(campoLabel('deliveryDay')).toBe('Delivery day');
    expect(campoValor('interest', 'ambos')).toBe('Mazos y premium');
    expect(campoValor('region', 'Norte')).toBe('Norte');
  });
});

describe('leer lo que escribió el servidor', () => {
  it('un registro incompleto o con datos raros no rompe nada', () => {
    const w = leerSolicitud({ id: 'web-SOL-ZZ99ZZ', kind: 'otro', status: 'raro', fields: { a: 1, b: null, c: '  ' }, lines: [{ qty: '2', unitPrice: 3 }], history: [{ status: 'nuevo', at: '2026-12-01T00:00:00.000Z', by: 'web' }, 'basura'] });
    expect(w).toMatchObject({ ref: 'SOL-ZZ99ZZ', kind: 'contacto', status: 'nuevo', lang: 'es', name: '', email: '', message: '', fields: { a: '1' }, createdAt: '2026-12-01T00:00:00.000Z' });
    expect(w.lines).toEqual([{ sku: '', name: '', presentation: '', qty: 2, unitPrice: 3, lineTotal: 6 }]);
    expect(w.history).toHaveLength(1);
    expect(leerSolicitud(null)).toMatchObject({ id: '', kind: 'contacto', status: 'nuevo', history: [] });
  });

  it('quién: la empresa o, si no hay, el nombre', () => {
    expect(quien(MAYORISTA)).toBe('Tienda Ejemplo');
    expect(quien(PEDIDO)).toBe('Cliente de Ejemplo');
    expect(quien({ company: '', name: '', email: 'x@example.com' })).toBe('x@example.com');
  });

  it('enlaces de contacto solo con datos que lo parecen', () => {
    expect(mailtoHref('cliente@example.com')).toBe('mailto:cliente@example.com');
    expect(mailtoHref('no es un correo')).toBeNull();
    expect(mailtoHref('javascript:alert(1)')).toBeNull();
    expect(telHref('(305) 555-0100')).toBe('tel:3055550100');
    expect(telHref('+1 305 555 0100')).toBe('tel:+13055550100');
    expect(telHref('123')).toBeNull();
  });
});

describe('la lista', () => {
  it('Administración ve todo, lo más nuevo primero, y cuántos están sin atender', async () => {
    const ctx = T(actorOf(admin()));
    const todo = await listarWeb(ctx);
    expect(todo.map((w) => w.ref)).toEqual(['SOL-AB12CD', 'TNC-7K2M9Q', 'SOL-CD34EF', 'SOL-EF56GH']);
    expect(await contarNuevos(ctx)).toBe(4);
    expect([...todo].sort(porFecha).map((w) => w.ref)).toEqual(todo.map((w) => w.ref));
  });

  it('filtra por tipo, por estado y por búsqueda (referencia, empresa, correo o teléfono)', async () => {
    const todo = await listarWeb(T(actorOf(admin())));
    expect(filtrarWeb(todo, { kind: 'pedido' }).map((w) => w.ref)).toEqual(['TNC-7K2M9Q']);
    expect(filtrarWeb(todo, { status: 'resuelto' })).toEqual([]);
    expect(filtrarWeb(todo, { q: 'tnc-7k' }).map((w) => w.ref)).toEqual(['TNC-7K2M9Q']);
    expect(filtrarWeb(todo, { q: 'otra tienda' }).map((w) => w.ref)).toEqual(['SOL-CD34EF']);
    expect(filtrarWeb(todo, { q: '305 555' }).map((w) => w.ref)).toEqual(['SOL-AB12CD', 'TNC-7K2M9Q', 'SOL-EF56GH']);
    expect(contarWeb(todo)).toEqual({ kind: { pedido: 1, mayorista: 1, producto: 1, contacto: 1 }, status: { nuevo: 4, en_curso: 0, resuelto: 0, descartado: 0 } });
  });
});

describe('atender un pedido', () => {
  it('cambiar el estado agrega al historial (quién y cuándo) y a la auditoría, sin tocar lo que mandó el cliente', async () => {
    const ctx = T(actorOf(admin()));
    const antes = await repo.audit.count();
    const w = await cambiarEstado(ctx, PEDIDO.id, 'en_curso');
    expect(w.status).toBe('en_curso');
    const guardado = (await repo.webRequests.get(PEDIDO.id))!;
    expect(guardado.history).toHaveLength(2);
    expect(guardado.history[0]).toEqual({ status: 'nuevo', at: PEDIDO.createdAt, by: 'web' });
    expect(guardado.history[1]).toMatchObject({ status: 'en_curso', by: admin().id });
    // Mismo formato de fecha que el servidor (la web ordena el historial por texto).
    expect(guardado.history[1]!.at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    const { status: _s, history: _h, ...resto } = guardado;
    const { status: _s0, history: _h0, ...original } = PEDIDO;
    expect(resto).toEqual(original);
    const audit = (await repo.audit.all()).slice(antes);
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ action: 'web.estado', entity: 'webRequest', entityId: PEDIDO.id, actorId: admin().id });
    expect(audit[0]!.summary).toContain('de «Por confirmar» a «Confirmado»');
    expect(await contarNuevos(ctx)).toBe(3);

    await cambiarEstado(ctx, PEDIDO.id, 'resuelto');
    const v = await verSolicitud(ctx, PEDIDO.id);
    expect(v.historyView.map((h) => [h.label, h.byName])).toEqual([
      ['Por confirmar', 'La web (el cliente)'],
      ['Confirmado', admin().name],
      ['Entregado', admin().name],
    ]);
  });

  it('no se pasa al mismo estado, ni a uno que no existe, ni se atiende lo que no está', async () => {
    const ctx = T(actorOf(admin()));
    await expect(cambiarEstado(ctx, PEDIDO.id, 'resuelto')).rejects.toThrow(ValidationError);
    await expect(cambiarEstado(ctx, PEDIDO.id, 'pagado' as WebRequest['status'])).rejects.toThrow();
    await expect(cambiarEstado(ctx, 'web-NO-EXISTE', 'en_curso')).rejects.toThrow(NotFoundError);
    // Se puede volver atrás (un clic equivocado), y queda anotado.
    await cambiarEstado(ctx, MAYORISTA.id, 'descartado');
    await cambiarEstado(ctx, MAYORISTA.id, 'nuevo');
    expect((await repo.webRequests.get(MAYORISTA.id))!.history.map((h) => h.status)).toEqual(['nuevo', 'descartado', 'nuevo']);
  });

  it('la nota interna: se guarda sin espacios de más, vacía se quita, y queda en la auditoría', async () => {
    const ctx = T(actorOf(admin()));
    await guardarNota(ctx, CONTACTO.id, '  Lo llamé; vuelve a escribir el lunes.  ');
    expect((await repo.webRequests.get(CONTACTO.id))!.note).toBe('Lo llamé; vuelve a escribir el lunes.');
    const n = await repo.audit.count();
    await guardarNota(ctx, CONTACTO.id, 'Lo llamé; vuelve a escribir el lunes.');
    expect(await repo.audit.count()).toBe(n);
    await guardarNota(ctx, CONTACTO.id, '   ');
    expect('note' in (await repo.webRequests.get(CONTACTO.id))!).toBe(false);
    expect((await repo.audit.all()).at(-1)).toMatchObject({ action: 'web.nota', entityId: CONTACTO.id });
    await expect(guardarNota(ctx, CONTACTO.id, 'x'.repeat(2001))).rejects.toThrow(/muy larga/);
  });

  it('al abrirlo, su aviso de la campana queda leído (el de quien lo abre)', async () => {
    const aviso = `ntf-web-${PEDIDO.ref}-${admin().id}`;
    expect(await marcarAvisosLeidos(T({ ...actorOf(admin()), readOnly: true }), PEDIDO.id)).toBe(0);
    expect((await repo.notifications.get(aviso))!.read).toBe(false);
    expect(await marcarAvisosLeidos(T(actorOf(admin())), PEDIDO.id)).toBe(1);
    expect((await repo.notifications.get(aviso))!.read).toBe(true);
    expect(await marcarAvisosLeidos(T(actorOf(admin())), PEDIDO.id)).toBe(0);
  });

  it('el producto de la consulta se enlaza al catálogo si tiene el mismo SKU', async () => {
    const p = (await repo.products.all())[0]!;
    await repo.webRequests.put({ ...PRODUCTO, id: 'web-SOL-SK0001', ref: 'SOL-SK0001', sku: p.sku });
    const v = await verSolicitud(T(actorOf(admin())), 'web-SOL-SK0001');
    expect(v.productos[p.sku]).toEqual({ id: p.id, name: p.name });
    expect((await verSolicitud(T(actorOf(admin())), PRODUCTO.id)).productos).toEqual({});
    await repo.webRequests.remove('web-SOL-SK0001');
  });
});

describe('permisos', () => {
  it('solo Administración: un vendedor y un local no leen ni cambian nada', async () => {
    for (const u of [vendedor(), local()]) {
      const ctx = T(actorOf(u));
      await expect(listarWeb(ctx), u.role).rejects.toThrow(ForbiddenError);
      await expect(contarNuevos(ctx), u.role).rejects.toThrow(ForbiddenError);
      await expect(verSolicitud(ctx, CONTACTO.id), u.role).rejects.toThrow(ForbiddenError);
      await expect(cambiarEstado(ctx, CONTACTO.id, 'en_curso'), u.role).rejects.toThrow(ForbiddenError);
      await expect(guardarNota(ctx, CONTACTO.id, 'hola'), u.role).rejects.toThrow(ForbiddenError);
      await expect(marcarAvisosLeidos(ctx, CONTACTO.id), u.role).rejects.toThrow(ForbiddenError);
    }
    expect((await repo.webRequests.get(CONTACTO.id))!.status).toBe('nuevo');
  });

  it('«ver como» y Dirección miran, pero no cambian', async () => {
    for (const a of [actorOf(admin(), true), DIRECCION]) {
      const ctx = T(a);
      expect((await listarWeb(ctx)).length).toBeGreaterThan(0);
      expect((await verSolicitud(ctx, CONTACTO.id)).ref).toBe(CONTACTO.ref);
      await expect(cambiarEstado(ctx, CONTACTO.id, 'en_curso')).rejects.toThrow(/ver como/);
      await expect(guardarNota(ctx, CONTACTO.id, 'hola')).rejects.toThrow(ForbiddenError);
    }
    expect((await repo.webRequests.get(CONTACTO.id))!.status).toBe('nuevo');
  });

  it('la matriz: web.read y web.manage solo para Administración de la línea; cambiar es escribir', () => {
    const acciones: Action[] = ['web.read', 'web.manage'];
    const base = { accountId: 'x', userId: 'u', name: 'X', readOnly: false };
    for (const a of acciones) {
      expect(can({ ...base, role: 'admin', line: 'tabaco' }, a, 'tabaco'), a).toBe(true);
      expect(can({ ...base, role: 'admin', line: 'cafe' }, a, 'tabaco'), `${a} de la otra línea`).toBe(false);
      expect(can({ ...base, role: 'seller', line: 'tabaco' }, a, 'tabaco'), a).toBe(false);
      expect(can({ ...base, role: 'store', line: 'tabaco', storeId: 's' }, a, 'tabaco'), a).toBe(false);
      expect(can({ ...base, role: 'direccion', line: null, readOnly: true }, a, 'tabaco'), a).toBe(false);
    }
    expect(isWrite('web.manage')).toBe(true);
    expect(isWrite('web.read')).toBe(false);
  });

  it('la tabla viaja con la sincronización y tiene sus índices', async () => {
    expect(LINE_TABLES).toContain('webRequests');
    expect((await repo.webRequests.where('kind', 'contacto')).map((w) => w.id)).toEqual([CONTACTO.id]);
    expect((await repo.dump()).webRequests!.length).toBe(4);
  });
});
