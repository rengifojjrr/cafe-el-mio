// Preguntarle al asistente desde el teléfono: con señal contesta el servidor; sin señal, sin cupo o sin IA, la guía
// que trae la app. Sin internet: `usarFetch`.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { deLaGuia, preguntar } from '../../src/asistente/cliente';
import { SERVIDOR } from '../../src/servidor/config';
import { usarFetch } from '../../src/servidor/cliente';

const datos = new Map<string, string>();
let cuerpos: Record<string, unknown>[] = [];
let responder: (n: number) => Response | Promise<Response>;

beforeEach(() => {
  datos.clear();
  cuerpos = [];
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => datos.get(k) ?? null,
    setItem: (k: string, v: string) => void datos.set(k, v),
    removeItem: (k: string) => void datos.delete(k),
  };
  datos.set(
    'tabaco-servidor-sesion',
    JSON.stringify({ servidor: SERVIDOR.url, access_token: 'zz-token', refresh_token: 'zz-r', expires_at: Date.now() / 1000 + 3000, usuario: { id: 'u', correo: 'a@example.com' } }),
  );
  usarFetch(async (url, init) => {
    expect(url).toBe(`${SERVIDOR.url}/functions/v1/tabaco-asistente`);
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer zz-token');
    cuerpos.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    return responder(cuerpos.length);
  });
});
afterEach(() => usarFetch(null));

const yo = (texto: string) => ({ rol: 'yo' as const, texto });

describe('preguntar', () => {
  it('manda la conversación, las fichas que tocan y la pantalla, y trae la respuesta', async () => {
    responder = () => Response.json({ ok: true, texto: 'Así.', ir: 'cobros', restantes: 3 });
    const r = await preguntar('admin', [yo('¿cómo registro un pago?')], 'cobros');
    expect(r).toEqual({ texto: 'Así.', ir: 'cobros', nota: 'Te quedan 3 preguntas hoy.' });
    expect(cuerpos[0]).toMatchObject({ turnos: [yo('¿cómo registro un pago?')], pantalla: 'cobros' });
    expect(cuerpos[0]!.fichas).toContain('cobros');
  });

  it('una pregunta de seguimiento lleva también lo de antes', async () => {
    responder = () => Response.json({ ok: true, texto: 'Sí.', ir: null, restantes: 30 });
    const r = await preguntar('admin', [yo('¿cómo armo un reparto?'), { rol: 'bot', texto: 'Así…' }, yo('¿y después?')], '');
    expect(cuerpos[0]!.fichas).toContain('repartos');
    expect(r.nota).toBeUndefined();
  });

  it('solo manda lo último y nunca pasa de lo que acepta el servidor', async () => {
    responder = () => Response.json({ ok: true, texto: 'Sí.', ir: null, restantes: 30 });
    const largo = Array.from({ length: 41 }, (_, i) => (i % 2 ? { rol: 'bot' as const, texto: 'b' } : yo(`p${i}`)));
    await preguntar('admin', largo, '');
    const t = cuerpos[0]!.turnos as { rol: string; texto: string }[];
    expect([t.length <= 11, t[0]!.rol, t.at(-1)!.texto]).toEqual([true, 'yo', 'p40']);
  });

  it.each([
    ['sin señal', () => Promise.reject(new TypeError('red')), /sin señal/i],
    ['sin cupo', () => Response.json({ ok: false, motivo: 'tope' }), /por hoy/i],
    ['la IA no pudo', () => Response.json({ ok: false, motivo: 'ia' }), /guía/i],
    ['el servidor falló', () => new Response('x', { status: 500 }), /guía/i],
    ['una respuesta rara', () => Response.json({ ok: true }), /guía/i],
  ])('%s: contesta la guía de la app y lo dice', async (_n, resp, nota) => {
    responder = resp;
    const r = await preguntar('admin', [yo('¿cómo armo un reparto?')], '');
    expect(r.texto).toContain('Armar reparto');
    expect(r.ir).toBe('repartos');
    expect(r.nota).toMatch(nota);
  });
});

describe('la guía sin servidor', () => {
  it('si no encuentra nada lo dice, sin inventar', () => {
    const r = deLaGuia('admin', 'receta de arepas');
    expect(r.ir).toBeNull();
    expect(r.texto).toMatch(/no encontré/i);
    expect(deLaGuia('seller', 'receta de arepas').texto).toContain('Administración');
  });
  it('a cada rol, lo suyo', () => {
    expect(deLaGuia('seller', 'reporte para la contadora').texto).not.toContain('estado de resultados');
    expect(deLaGuia('fabrica', 'cómo subo el excel').texto).toContain('Subir el Excel');
  });
});
