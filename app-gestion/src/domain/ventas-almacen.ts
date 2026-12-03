// Ventas del almacén (ronda 7): el registro detallado de lo que se vendió en el almacén con «Venta
// rápida», a un local, a una persona o en el mostrador. Reglas puras: el periodo (hoy, esta semana,
// este mes o un rango, en la hora de Miami), los filtros, los totales y el resumen por producto.
// Una venta anulada se ve en la lista, marcada, pero nunca cuenta en los totales.
import type { IsoDate, IsoDateTime, PaymentMethod } from '../data/types';
import { round2 } from '../lib/money';
import { ny, toIsoDate } from '../lib/time';
import type { ClaseCliente } from './clientes';

export type Periodo = 'hoy' | 'semana' | 'mes' | 'rango';
/** Cómo se pagó: una forma de pago, o «a cuenta» (no se cobró en el momento). */
export type FormaDePago = PaymentMethod | 'cuenta';

export interface LineaVenta {
  productId: string;
  nombre: string;
  /** Largo × cepo («6 × 52»); vacío si el producto no tiene medida. */
  medida: string;
  /** «2 cajas (40 tabacos)», «10 mazos». */
  cantidad: string;
  /** Unidades base (mazos, tabacos o unidades). */
  unidades: number;
  precioUnitario: number;
  /** Por qué se cobra el precio: «caja», «mazo», «tabaco»… */
  por: string;
  /** Lo que se rebajó (el precio «desde N cajas»); 0 si no hubo. */
  descuento: number;
  importe: number;
}

export interface VentaAlmacen {
  id: string;
  code: string;
  at: IsoDateTime;
  clienteId: string;
  cliente: string;
  clase: ClaseCliente;
  /** Quién la hizo (la registró en el almacén). */
  vendedorId: string;
  vendedor: string;
  lineas: LineaVenta[];
  unidades: number;
  descuento: number;
  subtotal: number;
  impuesto: number;
  total: number;
  /** Las formas de pago de lo cobrado, en orden; vacío si no se cobró nada. */
  formas: PaymentMethod[];
  /** «Efectivo», «Zelle + efectivo», «A cuenta»… */
  pago: string;
  saldo: number;
  anulada?: { at: IsoDateTime; byName: string; motivo: string; devuelto: number };
}

export interface FiltroVentas {
  periodo: Periodo;
  /** Para «rango» (fechas de Miami). */
  desde?: IsoDate | '';
  hasta?: IsoDate | '';
  clienteId?: string;
  productId?: string;
  vendedorId?: string;
  pago?: FormaDePago | '';
  /** Mostrar también las anuladas en la lista (los totales nunca las cuentan). */
  anuladas?: boolean;
}

/** El nombre con su medida, sin repetirla si el nombre ya la trae («Toro 6 × 52 · Habano»). */
export function conMedida(nombre: string, medida: string): string {
  return medida && !nombre.includes(medida) ? `${nombre} · ${medida}` : nombre;
}

/** Las fechas (de Miami) que cubre el filtro: hoy, desde el lunes, desde el día 1 o el rango escrito. */
export function rangoDelPeriodo(f: Pick<FiltroVentas, 'periodo' | 'desde' | 'hasta'>, now: Date): { desde: IsoDate | null; hasta: IsoDate } {
  const hoy = ny(now).startOf('day');
  const iso = (d: typeof hoy) => d.toISODate() as IsoDate;
  if (f.periodo === 'hoy') return { desde: iso(hoy), hasta: iso(hoy) };
  if (f.periodo === 'semana') return { desde: iso(hoy.startOf('week')), hasta: iso(hoy) };
  if (f.periodo === 'mes') return { desde: iso(hoy.startOf('month')), hasta: iso(hoy) };
  // Rango: lo escrito. Sin «desde», desde siempre; sin «hasta», hasta hoy; si están al revés, se dan vuelta.
  let desde = f.desde || null;
  let hasta = f.hasta || iso(hoy);
  if (desde && desde > hasta) [desde, hasta] = [hasta, desde];
  return { desde, hasta };
}

/** Las ventas que entran en el filtro, de la más nueva a la más vieja. */
export function filtrarVentas(ventas: readonly VentaAlmacen[], f: FiltroVentas, now: Date): VentaAlmacen[] {
  const { desde, hasta } = rangoDelPeriodo(f, now);
  return ventas
    .filter((v) => {
      const dia = toIsoDate(v.at);
      if (desde && dia < desde) return false;
      if (dia > hasta) return false;
      if (v.anulada && !f.anuladas) return false;
      if (f.clienteId && v.clienteId !== f.clienteId) return false;
      if (f.productId && !v.lineas.some((l) => l.productId === f.productId)) return false;
      if (f.vendedorId && v.vendedorId !== f.vendedorId) return false;
      if (f.pago === 'cuenta' && v.formas.length > 0) return false;
      if (f.pago && f.pago !== 'cuenta' && !v.formas.includes(f.pago)) return false;
      return true;
    })
    .sort((a, b) => b.at.localeCompare(a.at));
}

export interface TotalesVentas {
  ventas: number;
  unidades: number;
  descuento: number;
  total: number;
  /** Total ÷ número de ventas. */
  ticket: number;
  /** Ventas anuladas en la lista (no cuentan en lo de arriba). */
  anuladas: number;
}

/** Los totales de lo filtrado, sin las anuladas. */
export function totalesVentas(ventas: readonly VentaAlmacen[]): TotalesVentas {
  const vivas = ventas.filter((v) => !v.anulada);
  const total = round2(vivas.reduce((a, v) => a + v.total, 0));
  return {
    ventas: vivas.length,
    unidades: vivas.reduce((a, v) => a + v.unidades, 0),
    descuento: round2(vivas.reduce((a, v) => a + v.descuento, 0)),
    total,
    ticket: vivas.length ? round2(total / vivas.length) : 0,
    anuladas: ventas.length - vivas.length,
  };
}

export interface ResumenProducto {
  productId: string;
  nombre: string;
  medida: string;
  unidades: number;
  /** Lo vendido de ese producto (sin impuesto). */
  importe: number;
  /** En cuántas ventas estuvo. */
  ventas: number;
}

/** Cuánto se vendió de cada producto en lo filtrado (sin las anuladas), de lo que más se vendió a lo que menos. */
export function resumenPorProducto(ventas: readonly VentaAlmacen[], productId?: string): ResumenProducto[] {
  const m = new Map<string, ResumenProducto>();
  for (const v of ventas) {
    if (v.anulada) continue;
    const vistos = new Set<string>();
    for (const l of v.lineas) {
      if (productId && l.productId !== productId) continue;
      const cur = m.get(l.productId) ?? { productId: l.productId, nombre: l.nombre, medida: l.medida, unidades: 0, importe: 0, ventas: 0 };
      cur.unidades += l.unidades;
      cur.importe = round2(cur.importe + l.importe);
      if (!vistos.has(l.productId)) cur.ventas += 1;
      vistos.add(l.productId);
      m.set(l.productId, cur);
    }
  }
  return [...m.values()].sort((a, b) => b.importe - a.importe || b.unidades - a.unidades || a.nombre.localeCompare(b.nombre, 'es'));
}

/** Las columnas del CSV: una fila por producto vendido (la venta se repite en cada una). */
export const COLUMNAS_CSV = [
  'Fecha',
  'Hora',
  'Venta',
  'Cliente',
  'Tipo de cliente',
  'Vendió',
  'Producto',
  'Medida',
  'Cantidad',
  'Unidades',
  'Precio unitario',
  'Por',
  'Descuento',
  'Importe',
  'Total de la venta',
  'Forma de pago',
  'Estado',
  'Anulada por',
  'Motivo',
] as const;

/** Las filas del CSV (sin el encabezado): dinero con dos decimales y punto, para la hoja de cálculo. */
export function filasCsv(
  ventas: readonly VentaAlmacen[],
  fmt: { fecha: (at: IsoDateTime) => string; hora: (at: IsoDateTime) => string; clase: (c: ClaseCliente) => string },
): (string | number)[][] {
  return ventas.flatMap((v) =>
    v.lineas.map((l) => [
      fmt.fecha(v.at),
      fmt.hora(v.at),
      v.code,
      v.cliente,
      fmt.clase(v.clase),
      v.vendedor,
      l.nombre,
      l.medida,
      l.cantidad,
      l.unidades,
      l.precioUnitario.toFixed(2),
      l.por,
      l.descuento.toFixed(2),
      l.importe.toFixed(2),
      v.total.toFixed(2),
      v.pago,
      v.anulada ? 'Anulada' : v.saldo > 0 ? 'Por cobrar' : 'Pagada',
      v.anulada?.byName ?? '',
      v.anulada?.motivo ?? '',
    ]),
  );
}
