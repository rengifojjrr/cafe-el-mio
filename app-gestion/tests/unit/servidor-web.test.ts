// Sitio web → servidor → app: el servidor escribe `webRequests` y un aviso para cada administrador
// (como tabaco.web_a_la_app). Administración los baja con la sincronización de siempre y, al cambiar
// el estado, lo sube (el cliente lo ve en la web). Un vendedor ni los baja ni puede escribirlos.
// Contra el servidor de mentira (tests/servidor-falso.ts), sin internet.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getLineRepo, setDbPrefix } from '../../src/data';
import { anotarCambios } from '../../src/data/local/dexie';
import type { User, WebRequest } from '../../src/data/types';
import { setProgramLines } from '../../src/lines/programa';
import { salir, usarFetch } from '../../src/servidor/cliente';
import { aDatos } from '../../src/servidor/registros';
import { enCalma, estadoSync, sincronizar, vinculo } from '../../src/servidor/sincronizar';
import { buildLine } from '../../src/seed';
import { entrarConCorreo } from '../../src/services/acceso';
import { lineCtx } from '../../src/services/context';
import { exigirInicioDeSesion } from '../../src/services/puerta';
import { allowDemoData, resolveActor, seedIfNeeded } from '../../src/services/session';
import { cambiarEstado, contarNuevos, guardarNota, listarWeb } from '../../src/services/web';
import { ServidorFalso } from '../servidor-falso';

const NOW = new Date('2026-12-03T15:00:00Z');

class Almacen implements Storage {
  private m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  clear() {
    this.m.clear();
  }
  getItem(k: string) {
    return this.m.has(k) ? this.m.get(k)! : null;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v));
  }
}

let n = 0;
async function telefono(nombre: string): Promise<void> {
  await enCalma();
  (globalThis as { localStorage?: Storage }).localStorage = new Almacen();
  setDbPrefix(`pruebas-servidor-web-${nombre}-${++n}-`);
  anotarCambios(vinculo() !== null);
  await seedIfNeeded(NOW, { demo: false });
}

const repo = () => getLineRepo('tabaco');
async function yo() {
  const r = await resolveActor('tabaco');
  if (!r) throw new Error('No hay nadie adentro');
  return lineCtx('tabaco', r.actor, { now: () => NOW });
}

const servidor = new ServidorFalso();
const tablas = buildLine('tabaco', NOW);
const usuarios = tablas.users as User[];
const ADMIN = usuarios.find((u) => u.role === 'admin')!;
const VENDEDOR = usuarios.find((u) => u.role === 'seller' && u.active)!;
servidor.sembrar(
  Object.entries(tablas).flatMap(([tabla, filas]) =>
    tabla === 'photos' || tabla === 'templates' ? [] : (filas as Record<string, unknown>[]).map((fila) => ({ tabla, id: String(fila.id), datos: aDatos(tabla, fila) })),
  ),
);

// Lo que escribe la función del servidor cuando llega un pedido de la tienda en línea (datos de ejemplo).
const AT = '2026-12-03T14:00:00.000Z';
const PEDIDO: Omit<WebRequest, 'id'> = {
  ref: 'TNC-7K2M9Q',
  kind: 'pedido',
  lang: 'en',
  createdAt: AT,
  status: 'nuevo',
  name: 'Cliente de Ejemplo',
  company: '',
  email: 'cliente@example.com',
  phone: '(305) 555-0100',
  message: '',
  fields: {},
  lines: [{ sku: 'SKU-001', name: 'Producto de ejemplo', presentation: 'Caja de 10', qty: 1, unitPrice: 45, lineTotal: 45 }],
  units: 1,
  total: 45,
  shipping: { line1: '100 Calle Ejemplo', line2: '', city: 'Miami', state: 'FL', zip: '33101' },
  ageChecked: true,
  history: [{ status: 'nuevo', at: AT, by: 'web' }],
};
servidor.sembrar([
  { tabla: 'webRequests', id: 'web-TNC-7K2M9Q', datos: PEDIDO as unknown as Record<string, unknown> },
  {
    tabla: 'notifications',
    id: `ntf-web-TNC-7K2M9Q-${ADMIN.id}`,
    datos: { userId: ADMIN.id, kind: 'web_nueva', title: 'Pedido de la web TNC-7K2M9Q', body: 'Cliente de Ejemplo · $45.00', link: '/tabaco/web/web-TNC-7K2M9Q', at: AT, read: false },
  },
]);
const CLAVE = 'clave-segura-1';
servidor.agregarUsuario('admin@example.com', CLAVE, { rol: 'admin', usuario_app: ADMIN.id, tienda: null, nombre: 'Admin' });
servidor.agregarUsuario('vendedor@example.com', CLAVE, { rol: 'seller', usuario_app: VENDEDOR.id, tienda: null, nombre: VENDEDOR.name });

beforeAll(() => {
  allowDemoData(false);
  setProgramLines(null);
  exigirInicioDeSesion(true);
  usarFetch(servidor.fetch);
});

afterAll(async () => {
  await enCalma();
  usarFetch(null);
  anotarCambios(false);
  exigirInicioDeSesion(false);
  setProgramLines(['tabaco', 'cafe']);
  allowDemoData(true);
  delete (globalThis as { localStorage?: Storage }).localStorage;
});

describe('del sitio web a la app', () => {
  it('Administración baja el pedido y su aviso; al confirmarlo, el cambio sube al servidor sin tocar lo demás', async () => {
    await telefono('admin');
    expect((await entrarConCorreo('admin@example.com', CLAVE)).tipo).toBe('adentro');
    await enCalma();
    const ctx = await yo();
    expect((await listarWeb(ctx)).map((w) => w.ref)).toEqual(['TNC-7K2M9Q']);
    expect(await contarNuevos(ctx)).toBe(1);
    expect((await repo().notifications.where('userId', ADMIN.id)).find((x) => x.kind === 'web_nueva')).toMatchObject({ link: '/tabaco/web/web-TNC-7K2M9Q', read: false });

    await cambiarEstado(ctx, 'web-TNC-7K2M9Q', 'en_curso');
    await guardarNota(ctx, 'web-TNC-7K2M9Q', 'Confirmado por teléfono.');
    await sincronizar();
    await enCalma();
    expect(estadoSync().rechazos).toHaveLength(0);
    const enServidor = servidor.vivos().get('webRequests/web-TNC-7K2M9Q') as unknown as WebRequest;
    expect(enServidor.status).toBe('en_curso');
    expect(enServidor.note).toBe('Confirmado por teléfono.');
    expect(enServidor.history).toEqual([PEDIDO.history[0], { status: 'en_curso', at: NOW.toISOString(), by: ADMIN.id }]);
    const { status: _s, history: _h, note: _n, ...resto } = enServidor;
    const { status: _s0, history: _h0, ...original } = PEDIDO;
    expect(resto).toEqual(original);
    // Y la auditoría también sube.
    expect([...servidor.vivos().entries()].some(([k, d]) => k.startsWith('audit/') && d.action === 'web.estado')).toBe(true);
    await salir();
  });

  it('un vendedor no los baja y, si su teléfono intentara escribir uno, el servidor no lo acepta', async () => {
    await telefono('vendedor');
    expect((await entrarConCorreo('vendedor@example.com', CLAVE)).tipo).toBe('adentro');
    await enCalma();
    expect(await repo().webRequests.count()).toBe(0);
    expect((await repo().notifications.all()).some((x) => x.kind === 'web_nueva')).toBe(false);
    await expect(listarWeb(await yo())).rejects.toThrow(/No tienes permiso/);
    // Como si la app estuviera alterada: lo escribe directo en su base.
    await repo().webRequests.put({ ...PEDIDO, id: 'web-TNC-7K2M9Q', status: 'descartado' });
    await sincronizar();
    await enCalma();
    expect(estadoSync().rechazos.map((r) => r.clave)).toEqual(['webRequests/web-TNC-7K2M9Q']);
    expect((servidor.vivos().get('webRequests/web-TNC-7K2M9Q') as unknown as WebRequest).status).toBe('en_curso');
    await salir();
  });
});
