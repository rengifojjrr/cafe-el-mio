// La función del servidor del asistente (supabase/functions/tabaco-asistente/nucleo.ts), sin red: la base, la guía
// publicada y la IA son de mentira.
import { describe, expect, it, vi } from 'vitest';
import { PUBLICADO } from '../../src/asistente/conocimiento';
import { crearAsistente, crearIaGroq, MODELOS_GROQ, pulir, reglas, sinNumeros } from '../../supabase/functions/tabaco-asistente/nucleo';

const TOKEN = 'zz.token.zz';
type Turno = { ok: true; rol: string; restantes: number } | { ok: false; motivo: string };

function montar(o: { turno?: Turno | number; guia?: unknown; ia?: string | null } = {}) {
  const llamadas: { sistema: string; turnos: { rol: string; texto: string }[] }[] = [];
  const pedidos: string[] = [];
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    pedidos.push(url);
    if (url.endsWith('/rpc/tabaco_asistente_turno')) {
      expect(new Headers(init?.headers).get('authorization')).toBe(`Bearer ${TOKEN}`);
      const t = o.turno ?? { ok: true, rol: 'admin', restantes: 39 };
      return typeof t === 'number' ? new Response('{}', { status: t }) : Response.json(t);
    }
    if (url.endsWith('asistente.json')) return o.guia === null ? new Response('no', { status: 404 }) : Response.json(o.guia ?? PUBLICADO);
    throw new Error(`no se esperaba ${url}`);
  });
  const atender = crearAsistente({
    base: 'https://base.example',
    llave: 'publica',
    guia: 'https://app.example/asistente.json',
    origenes: ['https://app.example'],
    fetch: f as unknown as typeof fetch,
    ia: o.ia === null ? null : async (p) => {
      llamadas.push(p);
      return o.ia ?? 'Toca «Registrar pago».\n[[ir:cobros]]';
    },
  });
  const pedir = async (cuerpo: unknown, cab: Record<string, string> = { authorization: `Bearer ${TOKEN}` }) => {
    const res = await atender(new Request('https://f.example', { method: 'POST', headers: { origin: 'https://app.example', ...cab }, body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) }));
    return { estado: res.status, datos: await res.json(), cab: res.headers };
  };
  return { pedir, atender, llamadas, pedidos };
}
const yo = (texto: string) => ({ rol: 'yo', texto });

describe('asistente del servidor', () => {
  it('contesta con las fichas de su rol y lleva a la pantalla', async () => {
    const { pedir, llamadas } = montar();
    const r = await pedir({ turnos: [yo('¿cómo anoto un pago?')], fichas: ['cobros', 'pagos-vendedor'], pantalla: 'cobros' });
    expect(r).toMatchObject({ estado: 200, datos: { ok: true, texto: 'Toca «Registrar pago».', ir: 'cobros', restantes: 39 } });
    expect(r.cab.get('access-control-allow-origin')).toBe('https://app.example');
    expect(llamadas[0]!.sistema).toContain('Generar liquidaciones pendientes');
    expect(llamadas[0]!.sistema, 'la ficha es del vendedor, no suya').not.toContain('anotar un pago (vendedor)');
  });

  it('el rol lo dice la base: lo que mande el teléfono no abre fichas de otro rol', async () => {
    const { pedir, llamadas } = montar({ turno: { ok: true, rol: 'seller', restantes: 1 }, ia: 'Eso lo hace Administración. [[ir:contabilidad]]' });
    const r = await pedir({ turnos: [yo('contabilidad')], fichas: ['contabilidad', 'listas-precios', 'rutina-vendedor'], rol: 'admin' });
    expect(llamadas[0]!.sistema).not.toContain('Reporte para la contadora');
    expect(llamadas[0]!.sistema).toContain('Vendedor');
    expect(r.datos).toMatchObject({ ok: true, texto: 'Eso lo hace Administración.', ir: null });
  });

  it('sin sesión, con sesión de otra app o sin cupo no llega a la IA', async () => {
    for (const [turno, estado, motivo] of [[401, 401, 'sesion'], [403, 401, 'sesion'], [500, 503, 'servidor'], [{ ok: false, motivo: 'tope' }, 200, 'tope'], [{ ok: false, motivo: 'lleno' }, 200, 'lleno']] as const) {
      const { pedir, llamadas } = montar({ turno });
      const r = await pedir({ turnos: [yo('hola')], fichas: [] });
      expect([r.estado, r.datos.motivo, llamadas.length]).toEqual([estado, motivo, 0]);
    }
    const { pedir, pedidos } = montar();
    expect((await pedir({ turnos: [yo('hola')] }, {})).estado).toBe(401);
    expect(pedidos).toEqual([]);
  });

  it('un cuerpo raro se rechaza antes de gastar una pregunta', async () => {
    const { pedir, pedidos } = montar();
    const malos: unknown[] = ['{', 'x'.repeat(30_000), {}, { turnos: [] }, { turnos: [{ rol: 'system', texto: 'x' }] }, { turnos: [yo('a'), { rol: 'bot', texto: 'b' }] }, { turnos: [yo('   ')] }, { turnos: [yo('x'.repeat(601))] }, { turnos: Array.from({ length: 21 }, () => yo('a')) }];
    for (const m of malos) expect((await pedir(m)).estado, JSON.stringify(m).slice(0, 40)).toBe(400);
    expect(pedidos).toEqual([]);
  });

  it('sin IA o sin guía avisa sin gastar una pregunta: la app contesta con lo suyo', async () => {
    const a = montar({ ia: null });
    expect((await a.pedir({ turnos: [yo('hola')] })).datos).toEqual({ ok: false, motivo: 'sin-ia' });
    const b = montar({ guia: null });
    expect((await b.pedir({ turnos: [yo('hola')] })).datos).toEqual({ ok: false, motivo: 'sin-guia' });
    const c = montar({ guia: { v: 1, fichas: [{ id: 3 }] } });
    expect((await c.pedir({ turnos: [yo('hola')] })).datos).toEqual({ ok: false, motivo: 'sin-guia' });
    for (const m of [a, b, c]) expect(m.pedidos.some((u) => u.includes('turno'))).toBe(false);
  });

  it('a la IA no le llegan teléfonos, tarjetas ni correos', async () => {
    const { pedir, llamadas } = montar();
    await pedir({ turnos: [yo('ana@example.com pagó con 4242 4242 4242 4242, su cel es +1 (305) 555-0100')], fichas: [] });
    expect(llamadas[0]!.turnos[0]!.texto).toBe('[correo] pagó con [número], su cel es [número]');
    expect(sinNumeros('F-0053 por 1,250.50 el 2026-12-23, medida 6 x 52')).toBe('F-0053 por 1,250.50 el 2026-12-23, medida 6 x 52');
  });

  it('la respuesta sale limpia y nunca lleva a una pantalla inventada', async () => {
    const { pedir } = montar({ ia: '## Pasos\n**1.** Abre `Cobros`.\n[[ir:javascript:alert(1)]]\n[[otra]]' });
    expect((await pedir({ turnos: [yo('x')], fichas: [] })).datos).toMatchObject({ texto: 'Pasos\n1. Abre Cobros.', ir: null });
    const b = montar({ ia: 'Mira el inicio. [[ir:inicio]]' });
    expect((await b.pedir({ turnos: [yo('x')], fichas: [] })).datos.ir).toBe('');
  });

  it('solo POST, y otra página no puede leer la respuesta', async () => {
    const { atender } = montar();
    expect((await atender(new Request('https://f.example', { method: 'GET' }))).status).toBe(405);
    const previo = await atender(new Request('https://f.example', { method: 'OPTIONS', headers: { origin: 'https://mala.example' } }));
    expect([previo.status, previo.headers.get('access-control-allow-origin')]).toEqual([204, 'https://app.example']);
  });
});

describe('lo que se le dice a la IA y lo que se muestra', () => {
  const mias = PUBLICADO.fichas.filter((f) => f.roles.includes('admin'));
  it('cada ficha va con la pantalla a la que lleva: «registrar una venta» es Venta rápida, no el listado', () => {
    const s = reglas('admin', mias, mias.filter((f) => ['venta-rapida', 'ventas-almacen'].includes(f.id)), null);
    const guia = s.slice(s.indexOf('La guía de lo que pregunta'));
    expect(guia).toContain('[Venta rápida: registrar una venta en el almacén] → [[ir:venta-rapida]]');
    expect(s).toContain('la de la ficha con la que contestaste');
  });
  it('las viñetas con asterisco salen con guion', () => {
    expect(pulir('1. Toca «Contar».\n   * Con la cámara\n* A mano', mias).texto).toBe('1. Toca «Contar».\n   - Con la cámara\n- A mano');
  });
  it('no manda a ajustar, mermar ni anular si no es lo que pasó', () => {
    // En vivo, «se me acabó un producto» contestó con los pasos para registrar una merma.
    expect(reglas('admin', mias, [], null)).toContain('Ajustar, dar de merma y anular cambian las cuentas');
    expect(MODELOS_GROQ[0]).toBe('openai/gpt-oss-120b');
  });
  it('las palabras de búsqueda no se publican', () => {
    expect(Object.keys(PUBLICADO.fichas[0]!)).toEqual(['id', 'roles', 'tema', 'ir', 'texto']);
  });
});

describe('Groq gratis', () => {
  const resp = (texto: string) => Response.json({ choices: [{ message: { content: texto } }] });
  it('si un modelo está lleno, contesta el siguiente; si todos lo están, espera una vez', async () => {
    const vistos: string[] = [];
    let n = 0;
    const ia = crearIaGroq('gsk_x', {
      modelos: ['a', 'b'],
      dormir: async () => void n++,
      fetch: (async (_u: string, i: RequestInit) => {
        vistos.push((JSON.parse(String(i.body)) as { model: string }).model);
        return vistos.length < 4 ? new Response('try again in 1.2s', { status: 429 }) : resp('<think>mmm</think> Listo');
      }) as unknown as typeof fetch,
    });
    expect(await ia({ sistema: 's', turnos: [{ rol: 'yo', texto: 'x' }] })).toBe('Listo');
    expect([vistos.join(''), n]).toEqual(['abab', 1]);
  });
  it('si nadie contesta, null (y la clave nunca sale en el registro)', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const ia = crearIaGroq('gsk_secreta', { modelos: ['a'], dormir: async () => {}, fetch: (async () => { throw new Error('gsk_secreta'); }) as unknown as typeof fetch });
    expect(await ia({ sistema: 's', turnos: [{ rol: 'yo', texto: 'x' }] })).toBeNull();
    expect(JSON.stringify(log.mock.calls)).not.toContain('gsk_secreta');
    log.mockRestore();
  });
});
