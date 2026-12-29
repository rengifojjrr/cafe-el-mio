// El reporte del almacén por medida: agrupa, ordena y suma lo mismo que se ve en Existencias. Datos inventados.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Product } from '../../src/data/types';
import { openCoreRepo, openLineRepo } from '../../src/data/local/dexie';
import { SIN_MEDIDA, existenciasPorMedida, filasReporte, filasSeguras, filasTotal, marcasDe, posicionesTotal, totalTexto } from '../../src/domain/existencias-medida';
import type { Actor } from '../../src/domain/permissions';
import { seedEverything } from '../../src/seed';
import { toCsv } from '../../src/services/analytics';
import { type Ctx, lineCtx } from '../../src/services/context';
import { stockSummary } from '../../src/services/inventory';

const tabaco = (id: string, attrs: Product['attrs'], extra: Partial<Product> = {}): Product =>
  ({ id, name: id, sku: `T-${id}`, brandLine: 'Casa', active: true, unitName: 'mazo', attrs, ...extra }) as Product;
const linea = (warehouse: number, reserved = 0) => ({ warehouse, reserved, available: Math.max(0, warehouse - reserved) });

const productos = [
  tabaco('Gordo', { lengthIn: 6, ringGauge: 60 }),
  tabaco('Robusto B', { lengthIn: 5, ringGauge: 50 }),
  tabaco('Robusto A', { lengthIn: 5, ringGauge: 50 }, { brandLine: 'Otra' }),
  tabaco('Suelto', { lengthIn: 5, ringGauge: 50 }, { unitName: 'tabaco' }),
  tabaco('Grande', { lengthIn: 10, ringGauge: 48 }),
  tabaco('Raro', {}),
  tabaco('Agotado', { lengthIn: 7, ringGauge: 70 }),
];
const lineas = new Map([
  ['Gordo', linea(30, 5)],
  ['Robusto B', linea(12)],
  ['Robusto A', linea(8, 8)],
  ['Suelto', linea(40)],
  ['Grande', linea(3)],
  ['Raro', linea(7)],
  ['Agotado', linea(0)],
]);

describe('existencias por medida', () => {
  it('ordena por la medida, no por el alfabeto, y deja lo que no tiene medida al final sin esconderlo', () => {
    expect(existenciasPorMedida(productos, lineas).grupos.map((g) => g.medida)).toEqual(['5 × 50', '6 × 60', '10 × 48', SIN_MEDIDA]);
  });

  it('suma lo de cada medida sin mezclar mazos con tabacos', () => {
    const [robustos] = existenciasPorMedida(productos, lineas).grupos;
    expect(robustos!.filas.map((f) => f.nombre)).toEqual(['Robusto A', 'Robusto B', 'Suelto']);
    expect(robustos!.totales).toEqual([
      { unidad: 'mazo', almacen: 20, apartado: 8, disponible: 12 },
      { unidad: 'tabaco', almacen: 40, apartado: 0, disponible: 40 },
    ]);
    expect(totalTexto(robustos!.totales)).toBe('20 mazos y 40 tabacos');
  });

  it('lo que está en cero solo sale si se pide', () => {
    expect(existenciasPorMedida(productos, lineas).grupos.some((g) => g.medida === '7 × 70')).toBe(false);
    const r = existenciasPorMedida(productos, lineas, { conCero: true });
    expect(r.grupos.find((g) => g.medida === '7 × 70')?.totales).toEqual([{ unidad: 'mazo', almacen: 0, apartado: 0, disponible: 0 }]);
    expect(r.productos).toBe(productos.length);
  });

  it('el filtro de marca cambia los grupos y los totales', () => {
    expect(marcasDe(productos)).toEqual(['Casa', 'Otra']);
    const r = existenciasPorMedida(productos, lineas, { marca: 'Otra' });
    expect(r.grupos.map((g) => g.medida)).toEqual(['5 × 50']);
    expect(r.totales).toEqual([{ unidad: 'mazo', almacen: 8, apartado: 8, disponible: 0 }]);
  });

  it('almacén vacío: sin grupos ni totales', () => {
    expect(existenciasPorMedida([], new Map())).toEqual({ grupos: [], totales: [], productos: 0 });
    expect(filasTotal(existenciasPorMedida([], new Map()))).toEqual([]);
  });

  it('las filas para exportar cuadran con el total, con detalle o solo con totales', () => {
    const r = existenciasPorMedida(productos, lineas);
    const suma = (filas: (string | number)[][]) => filas.reduce((a, f) => a + Number(f[4]), 0);
    expect(suma(filasReporte(r, false))).toBe(suma(filasTotal(r)));
    expect(suma(filasReporte(r, true))).toBe(2 * suma(filasTotal(r)));
    expect(filasReporte(r, false)[0]).toEqual(['5 × 50', '3 productos', '', 'mazos', 20, 8, 12]);
  });

  it('marca en negrita justo las filas de total', () => {
    const r = existenciasPorMedida(productos, lineas);
    for (const detalle of [true, false]) {
      const filas = filasReporte(r, detalle);
      const pos = posicionesTotal(r, detalle);
      expect(filas.flatMap((f, i) => (/^(Total |\d+ producto)/.test(String(f[1])) ? [i] : []))).toEqual([...pos]);
    }
  });

  it('en los PDF los octavos se escriben: 5⅝ × 46 nunca puede salir como 5 × 46', async () => {
    const { tablePdf } = await import('../../src/lib/report-pdf');
    const { PDFDocument, decodePDFRawStream, PDFRawStream } = await import('pdf-lib');
    const doc = await PDFDocument.load(await tablePdf({ title: 'x', subtitle: [], columns: [{ label: 'Medida', width: 1 }], rows: [['5⅝ × 46'], ['6½ × 52']] }));
    const hex = doc.context
      .enumerateIndirectObjects()
      .flatMap(([, o]) => (o instanceof PDFRawStream ? [new TextDecoder('latin1').decode(decodePDFRawStream(o).decode())] : []))
      .join('');
    const textos = [...hex.matchAll(/<([0-9A-F]+)> Tj/g)].map((m) => m[1]!.replace(/../g, (h) => String.fromCharCode(Number.parseInt(h, 16))));
    expect(textos).toContain('5 5/8 × 46');
    expect(textos).toContain('6½ × 52');
  });

  it('un nombre que parece fórmula llega a Excel como texto y los números siguen siendo números', () => {
    const r = existenciasPorMedida([tabaco('=1+1', {}, { sku: '@x' })], new Map([['=1+1', linea(2)]]));
    expect(toCsv(filasSeguras(filasReporte(r, true)))).toBe("Sin medida,'=1+1,'@x,mazos,2,0,2\nSin medida,Total Sin medida,,mazos,2,0,2");
  });
});

describe('con el almacén de ejemplo', () => {
  const P = 'pruebas-medidas-';
  const NOW = new Date('2026-12-03T15:00:00Z');
  let ctx: Ctx;
  beforeAll(async () => {
    const repos = { tabaco: openLineRepo('tabaco', P), cafe: openLineRepo('cafe', P) };
    await seedEverything(openCoreRepo(P), repos, NOW);
    const u = (await repos.tabaco.users.all()).find((x) => x.role === 'admin')!;
    const actor: Actor = { accountId: `tabaco:${u.id}`, userId: u.id, role: u.role, line: 'tabaco', storeId: u.storeId, name: u.name, readOnly: false };
    ctx = lineCtx('tabaco', actor, { repo: repos.tabaco, now: () => NOW });
  });

  it('el total por unidad es exactamente el de Existencias', async () => {
    const s = await stockSummary(ctx);
    const esperado = new Map<string, number>();
    for (const p of s.products) esperado.set(p.unitName, (esperado.get(p.unitName) ?? 0) + s.lines.get(p.id)!.warehouse);
    const r = existenciasPorMedida(s.products, s.lines, { conCero: true });
    expect(new Map(r.totales.map((t) => [t.unidad, t.almacen]))).toEqual(esperado);
    expect(r.productos).toBe(s.products.length);
    expect(r.grupos.length).toBeGreaterThan(1);
  });
});
