// Las ventas de un mes día por día (qué se vendió y a quién) y quién compró más. Mismas reglas que
// Contabilidad: lo que reportan los locales en consignación y las facturas, sin impuesto y sin anuladas.
import type { IsoDate } from '../data/types';
import { type ClaseCliente, ID_MOSTRADOR, NOMBRE_MOSTRADOR, claseDe } from '../domain/clientes';
import { vigente } from '../domain/invoices';
import { type UnitNames, unitNames } from '../domain/products';
import type { DiaDeVenta } from '../domain/ventas-dia';
import { round2 } from '../lib/money';
import { addDaysToDate, monthKey, toIsoDate } from '../lib/time';
import { type Ctx, guard } from './context';
import { loadMarketIndex } from './markets';

export interface Comprador {
  storeId: string;
  nombre: string;
  clase: ClaseCliente;
  monto: number;
  unidades: number;
  compras: number;
  /** De todo lo vendido en el mes, de 0 a 1. */
  parte: number;
}

export interface DetalleDelDia {
  productos: { productId: string; nombre: string; monto: number; unidades: number }[];
  clientes: { storeId: string; nombre: string; monto: number; unidades: number }[];
}

export interface VentasDelMes {
  mes: string;
  /** Los meses con ventas, del más nuevo al más viejo. */
  meses: string[];
  /** Todos los días del mes; en el mes de hoy, hasta hoy. */
  dias: DiaDeVenta[];
  detalle: Record<IsoDate, DetalleDelDia>;
  total: number;
  unidades: number;
  /** Mazos si todo se cuenta por mazo; si no, unidades. */
  unidad: UnitNames;
  compradores: Comprador[];
  /** Lo vendido en el almacén sin decir a quién (no es un cliente). */
  mostrador: Comprador | null;
}

interface Venta {
  at: string;
  storeId: string;
  lineas: { productId: string; nombre: string; unidades: number; monto: number }[];
  monto: number;
}

export async function ventasDelMes(ctx: Ctx, opts: { mes?: string; marketId?: string | null }): Promise<VentasDelMes> {
  guard(ctx, 'reports.read');
  const [reports, invoices, stores, products, idx] = await Promise.all([
    ctx.repo.salesReports.all(),
    ctx.repo.invoices.all(),
    ctx.repo.stores.all(),
    ctx.repo.products.all(),
    loadMarketIndex(ctx),
  ]);
  const tiendas = new Map(stores.map((s) => [s.id, s]));
  const productos = new Map(products.map((p) => [p.id, p]));
  const enMercado = (storeId: string) => {
    if (!opts.marketId) return true;
    const s = tiendas.get(storeId);
    return s ? idx.storeMarket(s) === opts.marketId : false;
  };
  const nombreProducto = (id: string, alVender?: string) => productos.get(id)?.name ?? alVender ?? id;
  const ventas: Venta[] = [
    ...reports.map((r) => ({
      at: r.at,
      storeId: r.storeId,
      lineas: r.lines.map((l) => ({ productId: l.productId, nombre: nombreProducto(l.productId), unidades: l.qty, monto: l.qty * l.unitPrice })),
      monto: r.lines.reduce((a, l) => a + l.qty * l.unitPrice, 0),
    })),
    ...invoices.filter(vigente).map((i) => ({
      at: i.issuedAt,
      storeId: i.storeId,
      lineas: i.lines.map((l) => ({ productId: l.productId, nombre: nombreProducto(l.productId, l.name), unidades: l.qty, monto: l.amount })),
      monto: i.subtotal,
    })),
  ].filter((v) => enMercado(v.storeId));

  const hoy = toIsoDate(ctx.now());
  const meses = [...new Set(ventas.map((v) => monthKey(v.at)))].sort().reverse();
  const mes = opts.mes ?? meses[0] ?? hoy.slice(0, 7);

  const dias: DiaDeVenta[] = [];
  for (let d = `${mes}-01`; d.startsWith(mes) && (d <= hoy || !hoy.startsWith(mes)); d = addDaysToDate(d, 1)) dias.push({ dia: d, monto: 0, unidades: 0, ventas: 0 });
  const porDia = new Map(dias.map((d) => [d.dia, d]));
  const detalle: Record<IsoDate, { productos: Map<string, DetalleDelDia['productos'][number]>; clientes: Map<string, DetalleDelDia['clientes'][number]> }> = {};
  const compradores = new Map<string, Comprador>();
  const unidadesVistas = new Set<string>();

  for (const v of ventas) {
    if (monthKey(v.at) !== mes) continue;
    const dia = toIsoDate(v.at);
    // Una venta con la hora adelantada (reloj del teléfono) también cuenta: su día se agrega.
    let d = porDia.get(dia);
    if (!d) {
      d = { dia, monto: 0, unidades: 0, ventas: 0 };
      porDia.set(dia, d);
      dias.push(d);
    }
    const unidades = v.lineas.reduce((a, l) => a + l.unidades, 0);
    d.monto += v.monto;
    d.unidades += unidades;
    d.ventas += 1;
    const tienda = tiendas.get(v.storeId);
    const enAlmacen = v.storeId === ID_MOSTRADOR;
    const nombre = tienda?.name ?? (enAlmacen ? NOMBRE_MOSTRADOR : v.storeId);
    const det = (detalle[dia] ??= { productos: new Map(), clientes: new Map() });
    for (const l of v.lineas) {
      unidadesVistas.add(productos.get(l.productId)?.unitName ?? 'unidad');
      const p = det.productos.get(l.productId) ?? { productId: l.productId, nombre: l.nombre, monto: 0, unidades: 0 };
      p.monto += l.monto;
      p.unidades += l.unidades;
      det.productos.set(l.productId, p);
    }
    const c = det.clientes.get(v.storeId) ?? { storeId: v.storeId, nombre, monto: 0, unidades: 0 };
    c.monto += v.monto;
    c.unidades += unidades;
    det.clientes.set(v.storeId, c);
    const q = compradores.get(v.storeId) ?? { storeId: v.storeId, nombre, clase: enAlmacen ? 'almacen' : claseDe(tienda), monto: 0, unidades: 0, compras: 0, parte: 0 };
    q.monto += v.monto;
    q.unidades += unidades;
    q.compras += 1;
    compradores.set(v.storeId, q);
  }

  const bruto = dias.reduce((a, d) => a + d.monto, 0);
  const deMayorAMenor = <T extends { monto: number; nombre: string }>(xs: Iterable<T>): T[] =>
    [...xs].map((x) => ({ ...x, monto: round2(x.monto) })).sort((a, b) => b.monto - a.monto || a.nombre.localeCompare(b.nombre, 'es'));
  const todos = deMayorAMenor(compradores.values()).map((c) => ({ ...c, parte: bruto > 0 ? c.monto / bruto : 0 }));
  return {
    mes,
    meses: meses.includes(mes) ? meses : [mes, ...meses].sort().reverse(),
    dias: dias.map((d) => ({ ...d, monto: round2(d.monto) })).sort((a, b) => a.dia.localeCompare(b.dia)),
    detalle: Object.fromEntries(Object.entries(detalle).map(([d, x]) => [d, { productos: deMayorAMenor(x.productos.values()), clientes: deMayorAMenor(x.clientes.values()) }])),
    total: round2(bruto),
    unidades: dias.reduce((a, d) => a + d.unidades, 0),
    unidad: unitNames(unidadesVistas.size === 1 ? [...unidadesVistas][0]! : 'unidad'),
    compradores: todos.filter((c) => c.clase !== 'almacen'),
    mostrador: todos.find((c) => c.clase === 'almacen') ?? null,
  };
}
