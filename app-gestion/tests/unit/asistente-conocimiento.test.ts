// El asistente solo habla de lo que existe: cada botón que nombra está en la app, y cada pantalla, en el menú del rol.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NAV } from '../../src/app/nav';
import { FICHAS, fichasDe } from '../../src/asistente/conocimiento';

const SRC = join(__dirname, '..', '..', 'src');
const archivos = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? archivos(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
const llano = (s: string) => s.replace(/\s+/g, ' ').toLowerCase();
const APP = llano(
  archivos(SRC)
    .filter((f) => !f.includes('/asistente/') && !f.includes('/ayuda/'))
    .map((f) => readFileSync(f, 'utf8'))
    .join('\n'),
);
/** Ejemplos de lo que la persona escribe, no nombres de la app. */
const EJEMPLOS = new Set(['toro', 'maduro', '6x52', '7 × 70', 'abc-101.jpg', 'abc-101-2.jpg', '3 por subir', '10 toro maduro, 5 robusto habano, 2 cajas torpedo', '']);

describe('lo que sabe el asistente', () => {
  it('cada nombre entre «» existe en la app', () => {
    const faltan = FICHAS.flatMap((f) =>
      [...`${f.tema}\n${f.texto}`.matchAll(/«([^»]*)»/g)]
        .map((m) => llano(m[1]!).replace(/…$/, '').trim())
        .filter((x) => !EJEMPLOS.has(x) && !APP.includes(x))
        .map((x) => `${f.id}: «${x}»`),
    );
    expect(faltan).toEqual([]);
  });

  it('cada ficha lleva a una pantalla que su rol tiene en el menú', () => {
    const mal: string[] = [];
    for (const f of FICHAS) {
      if (f.ir === null) continue;
      for (const r of f.roles) {
        if (r === 'fabrica') mal.push(`${f.id}: la fábrica no tiene menú`);
        else if (!NAV[r === 'direccion' ? 'admin' : r].some((i) => i.path === f.ir)) mal.push(`${f.id}: ${r} no tiene «${f.ir}»`);
      }
    }
    expect(mal).toEqual([]);
  });

  it('cada pantalla del menú de Administración y del vendedor está explicada', () => {
    const cubre = (rol: 'admin' | 'seller') => {
      const t = llano(fichasDe(rol).map((f) => `${f.tema} ${f.texto}`).join('\n'));
      return NAV[rol].filter((i) => !fichasDe(rol).some((f) => f.ir === i.path) && !t.includes(llano(i.label))).map((i) => i.label);
    };
    expect(cubre('admin')).toEqual([]);
    expect(cubre('seller')).toEqual([]);
  });

  it('sin ids repetidos, cortas, y ningún rol se queda sin nada', () => {
    expect(new Set(FICHAS.map((f) => f.id)).size).toBe(FICHAS.length);
    expect(FICHAS.filter((f) => f.texto.length > 1400).map((f) => f.id)).toEqual([]);
    for (const r of ['admin', 'direccion', 'seller', 'store', 'fabrica']) expect(fichasDe(r).length, r).toBeGreaterThan(2);
    expect(fichasDe('otro')).toEqual([]);
    expect(fichasDe(null)).toEqual([]);
  });

  it('al vendedor no se le cuenta cómo se ven los costos ni las listas de precios', () => {
    const t = llano(fichasDe('seller').map((f) => f.texto).join('\n'));
    expect(t).not.toContain('reporte para la contadora');
    expect(t).not.toContain('listas de precios');
  });
});
