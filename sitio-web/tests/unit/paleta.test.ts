// Paleta del logo (tailwind.paleta-tnc.js): los colores son los del archivo de Illustrator y todo texto
// tiene contraste AA (4,5:1) sobre su fondo, en la página (juego claro) y en la barra superior y el pie
// (juego marino). Se revisan las clases de todas las vistas: cada color de texto contra el fondo de la
// misma clase o, si no tiene, contra los fondos de la página.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import paleta from '../../tailwind.paleta-tnc.js';

type Juego = Record<string, string>;
const { MARCA, CLARO, MARINO } = paleta as { MARCA: Record<string, string>; CLARO: Juego; MARINO: Juego };

function luminancia(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
}
export function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? archivos(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
}

const RE_CLASES = /["'`]([^"'`\n]*\b(?:text|bg)-[^"'`\n]*)["'`]/g;
type Cadena = { archivo: string; clases: string[] };
function cadenas(archivo: string, texto: string): Cadena[] {
  return [...texto.matchAll(RE_CLASES)].map((m) => ({ archivo, clases: m[1]!.split(/\s+/).filter(Boolean) }));
}
const FUENTES = () => [...archivos('src/views'), ...archivos('src/components'), ...archivos('src/app')];

/** Las cadenas de clases de las vistas y componentes (className="…", constantes con clases). */
function clases(): Cadena[] {
  return FUENTES().flatMap((f) => cadenas(f, readFileSync(f, 'utf8')));
}

/** Solo lo que va dentro de una barra superior o un pie marino (<header|footer className="tema-marino …">…</…>). */
function clasesMarino(): Cadena[] {
  return FUENTES().flatMap((f) =>
    [...readFileSync(f, 'utf8').matchAll(/<(header|footer)\s+className="tema-marino[\s\S]*?<\/\1>/g)].flatMap((m) => cadenas(f, m[0])),
  );
}

const NOMBRES = new Set(Object.keys(CLARO));
/** «hover:text-primary» → ['hover', 'text', 'primary']; null si no es un color de la paleta (o es dark:, que no se usa). */
function color(c: string): { estado: string; tipo: 'text' | 'bg'; nombre: string } | null {
  const m = /^(?:(hover|placeholder|focus|group-hover|disabled):)?(text|bg)-([a-z-]+?)(?:\/(\d+))?$/.exec(c);
  if (!m || !NOMBRES.has(m[3]!) || m[4]) return null;
  return { estado: m[1] ?? '', tipo: m[2] as 'text' | 'bg', nombre: m[3]! };
}

/** Textos claros, pensados para ir sobre un fondo oscuro que pone el elemento de afuera. */
const TEXTO_CLARO = new Set(['on-primary', 'on-primary-container', 'on-secondary', 'on-tertiary', 'on-error', 'inverse-primary', 'inverse-on-surface', 'surface', 'surface-variant', 'surface-container-low', 'surface-container-lowest', 'surface-bright', 'background', 'on-tertiary-container']);
/** Los fondos sobre los que va un texto sin fondo propio. */
const FONDOS_CLARO = ['surface-container-lowest', 'surface-container-low', 'surface', 'surface-container'];
const FONDOS_MARINO = ['surface', 'surface-container', 'surface-container-high'];
/** Bordes y fondos usados como texto solo en detalles decorativos (sin información). */
const DECORATIVO = new Set(['outline-variant']);

/**
 * Cada texto contra el fondo que tiene en el mismo estado: el normal con el normal y el de «hover» (o el
 * normal, si no cambia) con el fondo de «hover» (o el normal). Sin fondo en la cadena, contra los de la página.
 */
function fallos(juego: Juego, fondosSinPropio: string[], todas: Cadena[]): string[] {
  const malos = new Set<string>();
  for (const { archivo, clases: cs } of todas) {
    const colores = cs.map(color).filter((x) => x !== null);
    const textos = (e: string) => colores.filter((x) => x.tipo === 'text' && x.estado === e && !DECORATIVO.has(x.nombre));
    const fondos = (e: string) => colores.filter((x) => x.tipo === 'bg' && x.estado === e).map((x) => x.nombre);
    const estados = new Set(colores.map((x) => x.estado));
    for (const e of estados) {
      const ts = textos(e).length || e === '' ? textos(e) : fondos(e).length ? textos('') : [];
      const fs = fondos(e).length && e !== 'placeholder' ? fondos(e) : fondos('');
      for (const t of ts) {
        const sobre = fs.length ? fs : TEXTO_CLARO.has(t.nombre) ? [] : fondosSinPropio;
        for (const f of sobre) {
          const r = contraste(juego[t.nombre]!, juego[f]!);
          if (r < 4.5) malos.add(`${archivo}: ${e ? `${e}:` : ''}text-${t.nombre} sobre bg-${f} = ${r.toFixed(2)}`);
        }
      }
    }
  }
  return [...malos];
}

describe('paleta del logo', () => {
  it('usa los colores exactos del archivo de Illustrator', () => {
    expect(MARCA).toMatchObject({ marino: '#0C1C2E', azul: '#172A49', rojo: '#A91E22', rojoHover: '#B82728', blanco: '#FFFFFF', claro: '#F7F8F9', casiNegro: '#040505' });
    expect(CLARO['primary-container']).toBe('#A91E22'); // botón principal
    expect(CLARO['primary-hover']).toBe('#B82728');
    expect(CLARO.primary).toBe('#172A49'); // enlaces
    expect(CLARO['on-surface']).toBe('#0C1C2E'); // títulos y texto
    expect(MARINO.surface).toBe('#0C1C2E'); // barra superior y pie
  });

  it('no queda el crema y café del diseño anterior en ningún color', () => {
    const viejos = ['#461813', '#612d27', '#fdf9f0', '#f7f3ea', '#77592a', '#d7c2bf', '#524341'];
    const todos = [...Object.values(CLARO), ...Object.values(MARINO)].map((c) => c.toLowerCase());
    expect(todos.filter((c) => viejos.includes(c))).toEqual([]);
    expect(readFileSync('src/app/globals.css', 'utf8')).not.toMatch(/#f7f3ea/i);
  });

  it('todo texto de la página tiene contraste AA (juego claro)', () => {
    expect(fallos(CLARO, FONDOS_CLARO, clases())).toEqual([]);
  });

  it('todo texto de la barra superior y el pie tiene contraste AA (juego marino)', () => {
    expect(clasesMarino().length).toBeGreaterThan(100); // encontró las barras y pies
    expect(fallos(MARINO, FONDOS_MARINO, clasesMarino())).toEqual([]);
  });

  it('el botón principal y los campos de los formularios se ven', () => {
    expect(contraste(CLARO['on-primary']!, CLARO['primary-container']!)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(CLARO['on-primary']!, CLARO['primary-hover']!)).toBeGreaterThanOrEqual(4.5);
    // Borde de los campos (globals.css lo pone en outline): 3:1 o más sobre los fondos claros.
    for (const f of FONDOS_CLARO) expect(contraste(CLARO.outline!, CLARO[f]!)).toBeGreaterThanOrEqual(3);
    expect(readFileSync('src/app/globals.css', 'utf8')).toMatch(/:is\(input, select, textarea\)\.border-outline-variant\s*\{\s*border-color: rgb\(var\(--c-outline\)\)/);
  });
});
