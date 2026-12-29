// Lo que hay hoy en el almacén, agrupado por medida (largo × cepo), para verlo, exportarlo e
// imprimirlo. No calcula existencias: parte de las del libro (`stockSummary`), las mismas que se
// ven en Almacén → Existencias. Mazos y tabacos nunca se suman entre sí.
import type { Product } from '../data/types';
import { medidaDe, medidaTexto } from './precio-medida';
import { countText, unitNames } from './products';

export const SIN_MEDIDA = 'Sin medida';

export interface Cantidades {
  /** Lo que hay en el almacén, con lo apartado incluido (sigue ahí). */
  almacen: number;
  /** Preparado para entregas que todavía no se firman. */
  apartado: number;
  disponible: number;
}

export interface FilaExistencia extends Cantidades {
  productId: string;
  nombre: string;
  sku: string;
  unidad: string;
}

export interface TotalUnidad extends Cantidades {
  unidad: string;
}

export interface GrupoMedida {
  medida: string;
  filas: FilaExistencia[];
  /** Un total por cada unidad en que se cuentan los productos de la medida. */
  totales: TotalUnidad[];
}

export interface ReporteMedidas {
  grupos: GrupoMedida[];
  totales: TotalUnidad[];
  productos: number;
}

export interface FiltrosMedida {
  /** Marca o línea; vacío = todas. */
  marca?: string;
  /** Incluir los productos que no tienen nada en el almacén. */
  conCero?: boolean;
}

type ProductoStock = Pick<Product, 'id' | 'name' | 'sku' | 'brandLine' | 'unitName' | 'attrs'>;
type LineaStock = { warehouse: number; reserved: number; available: number };

/** El orden es el de la medida (5 × 50 antes que 6 × 60), no el alfabético; sin medida va al final. */
function claveOrden(p: ProductoStock): [number, number] {
  const m = medidaDe(p.attrs);
  return m ? [m.largo, m.cepo] : [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
}

export function sumarPorUnidad(filas: readonly FilaExistencia[]): TotalUnidad[] {
  const porUnidad = new Map<string, TotalUnidad>();
  for (const f of filas) {
    const t = porUnidad.get(f.unidad) ?? { unidad: f.unidad, almacen: 0, apartado: 0, disponible: 0 };
    t.almacen += f.almacen;
    t.apartado += f.apartado;
    t.disponible += f.disponible;
    porUnidad.set(f.unidad, t);
  }
  // Los mazos primero (es como se vende); lo demás, por su nombre. Siempre igual en todas las medidas.
  const rango = (u: string) => (u === 'mazo' ? 0 : 1);
  return [...porUnidad.values()].sort((a, b) => rango(a.unidad) - rango(b.unidad) || a.unidad.localeCompare(b.unidad, 'es'));
}

export function existenciasPorMedida(productos: readonly ProductoStock[], lineas: ReadonlyMap<string, LineaStock>, filtros: FiltrosMedida = {}): ReporteMedidas {
  const grupos = new Map<string, { orden: [number, number]; filas: FilaExistencia[] }>();
  for (const p of productos) {
    const l = lineas.get(p.id);
    if (!l) continue;
    if (filtros.marca && p.brandLine !== filtros.marca) continue;
    if (!filtros.conCero && l.warehouse === 0) continue;
    const m = medidaDe(p.attrs);
    const medida = m ? medidaTexto(m) : SIN_MEDIDA;
    const g = grupos.get(medida) ?? { orden: claveOrden(p), filas: [] };
    g.filas.push({ productId: p.id, nombre: p.name, sku: p.sku, unidad: p.unitName, almacen: l.warehouse, apartado: l.reserved, disponible: l.available });
    grupos.set(medida, g);
  }
  const lista = [...grupos]
    .sort(([ma, a], [mb, b]) => cmp(a.orden[0], b.orden[0]) || cmp(a.orden[1], b.orden[1]) || ma.localeCompare(mb, 'es'))
    .map(([medida, g]) => {
      const filas = g.filas.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es') || a.sku.localeCompare(b.sku));
      return { medida, filas, totales: sumarPorUnidad(filas) };
    });
  const todas = lista.flatMap((g) => g.filas);
  return { grupos: lista, totales: sumarPorUnidad(todas), productos: todas.length };
}

// Con `Infinity - Infinity` la resta da NaN: se compara, no se resta.
const cmp = (a: number, b: number) => (a === b ? 0 : a < b ? -1 : 1);

/** Las marcas que hay, para el filtro. */
export function marcasDe(productos: readonly Pick<Product, 'brandLine'>[]): string[] {
  return [...new Set(productos.map((p) => p.brandLine).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
}

/** «120 mazos», o «120 mazos y 40 tabacos» si la medida se cuenta de las dos formas. */
export function totalTexto(totales: readonly TotalUnidad[], campo: keyof Cantidades = 'almacen'): string {
  const partes = totales.map((t) => countText(t[campo], unitNames(t.unidad)));
  if (partes.length <= 1) return partes[0] ?? '0';
  return `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}`;
}

/** Para el CSV: un nombre que empiece por =, +, - o @ no puede llegar a Excel como si fuera una fórmula. */
export function filasSeguras(filas: readonly (string | number)[][]): (string | number)[][] {
  return filas.map((f) => f.map((v) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v)));
}

export const COLUMNAS_MEDIDA = ['Medida', 'Producto', 'Código', 'Unidad', 'En almacén', 'Apartado', 'Disponible'] as const;

/** Filas para el CSV y el PDF: cada medida con sus productos (si es con detalle) y su total. */
export function filasReporte(r: ReporteMedidas, detalle: boolean): (string | number)[][] {
  const total = (medida: string, titulo: string, t: TotalUnidad) => [medida, titulo, '', unitNames(t.unidad).many, t.almacen, t.apartado, t.disponible];
  return r.grupos.flatMap((g) => [
    ...(detalle ? g.filas.map((f) => [g.medida, f.nombre, f.sku, unitNames(f.unidad).many, f.almacen, f.apartado, f.disponible]) : []),
    ...g.totales.map((t) => total(g.medida, detalle ? `Total ${g.medida}` : `${g.filas.length} producto${g.filas.length === 1 ? '' : 's'}`, t)),
  ]);
}

/** Qué filas de `filasReporte` son totales (van en negrita). */
export function posicionesTotal(r: ReporteMedidas, detalle: boolean): Set<number> {
  const out = new Set<number>();
  let n = 0;
  for (const g of r.grupos) {
    if (detalle) n += g.filas.length;
    for (let i = 0; i < g.totales.length; i += 1) out.add(n++);
  }
  return out;
}

export function filasTotal(r: ReporteMedidas): (string | number)[][] {
  return r.totales.map((t) => ['Total general', '', '', unitNames(t.unidad).many, t.almacen, t.apartado, t.disponible]);
}
