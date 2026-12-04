// Ventas del almacén (ronda 7): el registro detallado de lo que se vendió en el almacén con «Venta
// rápida», a un local, a una persona o en el mostrador. Reglas puras: el periodo (hoy, esta semana,
// este mes o un rango, en la hora de Miami), los filtros, los totales y el resumen por producto.
// Una venta anulada se ve en la lista, marcada, pero nunca cuenta en los totales.
import type { IsoDate, IsoDateTime, PaymentMethod } from '../data/types';
import { round2 } from '../lib/money';
import { ny, toIsoDate } from '../lib/time';
import type { ClaseCliente } from './clientes';
import { ESTADO_PAGO_LABEL, type EstadoPago, debe } from './estado-pago';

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
  /** Ronda 9 · El estado («FL») y la ciudad del cliente, y la clave de la ciudad en su estado (vacíos: persona o mostrador). */
  estadoUS: string;
  ciudad: string;
  lugar: string;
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
  /** «Efectivo», «Zelle + efectivo», «Pendiente de pago»… */
  pago: string;
  saldo: number;
  /** Ronda 8: el estado de pago, el día en que paga (o venció) y los días que lleva vencida. */
  estado: EstadoPago;
  vence: IsoDate;
  diasVencida: number;
  /** Ronda 8: la nota del cobro («pasa el viernes»), si quedó pendiente. */
  notaCobro?: string;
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
  /** Ronda 8: el estado de pago; «debe»: pendiente, parcial o vencida. */
  estado?: EstadoPago | 'debe' | '';
  /** Mostrar también las anuladas en la lista (los totales nunca las cuentan). */
  anuladas?: boolean;
  /** Ronda 9 · Estado («NJ») y ciudad (clave «NJ|newark») del cliente. */
  estadoUS?: string;
  ciudad?: string;
}

/** Las opciones del filtro «Estado de pago». */
export const FILTRO_ESTADO: { value: NonNullable<FiltroVentas['estado']>; label: string }[] = [
  { value: '', label: 'Todos' },
  { value: 'debe', label: 'Debe (pendiente, parcial o vencida)' },
  { value: 'pendiente', label: ESTADO_PAGO_LABEL.pendiente },
  { value: 'parcial', label: ESTADO_PAGO_LABEL.parcial },
  { value: 'vencida', label: ESTADO_PAGO_LABEL.vencida },
  { value: 'pagada', label: ESTADO_PAGO_LABEL.pagada },
  { value: 'anulada', label: ESTADO_PAGO_LABEL.anulada },
];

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
      // Las anuladas solo si se piden (o si el filtro es justo «Anulada»).
      if (v.anulada && !f.anuladas && f.estado !== 'anulada') return false;
      if (f.estado === 'debe' && !debe(v.estado)) return false;
      if (f.estado && f.estado !== 'debe' && v.estado !== f.estado) return false;
      if (f.clienteId && v.clienteId !== f.clienteId) return false;
      if (f.productId && !v.lineas.some((l) => l.productId === f.productId)) return false;
      if (f.vendedorId && v.vendedorId !== f.vendedorId) return false;
      if (f.pago === 'cuenta' && v.formas.length > 0) return false;
      if (f.pago && f.pago !== 'cuenta' && !v.formas.includes(f.pago)) return false;
      if (f.estadoUS && v.estadoUS !== f.estadoUS) return false;
      if (f.ciudad && v.lugar !== f.ciudad) return false;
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
  /** Ronda 8: lo que todavía se debe de lo filtrado, y de eso, lo vencido. */
  porCobrar: number;
  vencido: number;
  /** Cuántas de lo filtrado todavía deben. */
  conSaldo: number;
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
    porCobrar: round2(vivas.reduce((a, v) => a + v.saldo, 0)),
    vencido: round2(vivas.filter((v) => v.estado === 'vencida').reduce((a, v) => a + v.saldo, 0)),
    conSaldo: vivas.filter((v) => v.saldo > 0).length,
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
  'Debe',
  'Paga el',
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
      ESTADO_PAGO_LABEL[v.estado],
      v.anulada?.byName ?? '',
      v.anulada?.motivo ?? '',
      v.saldo.toFixed(2),
      debe(v.estado) ? v.vence : '',
    ]),
  );
}

// ---------- Ronda 8 · Por cobrar ----------

/** Una venta que todavía debe algo (de la venta rápida o de un pedido entregado). */
export interface FilaPorCobrar {
  id: string;
  code: string;
  at: IsoDateTime;
  clienteId: string;
  cliente: string;
  clase: ClaseCliente;
  /** Ronda 9 · Estado, ciudad y clave de la ciudad del cliente (vacíos: persona o mostrador). */
  estadoUS: string;
  ciudad: string;
  lugar: string;
  /** «Venta rápida», «Pedido entregado», «Entrega». */
  origen: string;
  total: number;
  pagado: number;
  saldo: number;
  /** Días desde la venta. */
  dias: number;
  vence: IsoDate;
  estado: EstadoPago;
  diasVencida: number;
  nota?: string;
}

export interface DeudaCliente {
  clienteId: string;
  cliente: string;
  clase: ClaseCliente;
  saldo: number;
  vencido: number;
  ventas: number;
  /** La venta más vieja que debe. */
  desde: IsoDateTime;
}

/** Lo que se debe: de la venta más vieja a la más nueva, con el total, lo vencido y lo de cada cliente. */
export function resumenPorCobrar(
  filas: readonly FilaPorCobrar[],
  f: { clienteId?: string; estadoUS?: string; ciudad?: string } = {},
): { filas: FilaPorCobrar[]; total: number; vencido: number; porCliente: DeudaCliente[] } {
  const lista = filas
    .filter((r) => r.saldo > 0 && debe(r.estado))
    .filter((r) => !f.clienteId || r.clienteId === f.clienteId)
    .filter((r) => (!f.estadoUS || r.estadoUS === f.estadoUS) && (!f.ciudad || r.lugar === f.ciudad))
    .sort((a, b) => a.at.localeCompare(b.at) || a.code.localeCompare(b.code));
  const m = new Map<string, DeudaCliente>();
  for (const r of lista) {
    const cur = m.get(r.clienteId) ?? { clienteId: r.clienteId, cliente: r.cliente, clase: r.clase, saldo: 0, vencido: 0, ventas: 0, desde: r.at };
    cur.saldo = round2(cur.saldo + r.saldo);
    if (r.estado === 'vencida') cur.vencido = round2(cur.vencido + r.saldo);
    cur.ventas += 1;
    if (r.at < cur.desde) cur.desde = r.at;
    m.set(r.clienteId, cur);
  }
  return {
    filas: lista,
    total: round2(lista.reduce((a, r) => a + r.saldo, 0)),
    vencido: round2(lista.filter((r) => r.estado === 'vencida').reduce((a, r) => a + r.saldo, 0)),
    porCliente: [...m.values()].sort((a, b) => b.saldo - a.saldo || a.cliente.localeCompare(b.cliente, 'es')),
  };
}

export const COLUMNAS_POR_COBRAR = ['Cliente', 'Tipo de cliente', 'Venta', 'Origen', 'Fecha', 'Días', 'Total', 'Pagado', 'Debe', 'Paga el', 'Estado', 'Nota'] as const;

/** Las filas del CSV de «Por cobrar» (sin el encabezado), de la más vieja a la más nueva. */
export function filasCsvPorCobrar(filas: readonly FilaPorCobrar[], fmt: { fecha: (at: IsoDateTime | IsoDate) => string; clase: (c: ClaseCliente) => string }): (string | number)[][] {
  return filas.map((r) => [
    r.cliente,
    fmt.clase(r.clase),
    r.code,
    r.origen,
    fmt.fecha(r.at),
    r.dias,
    r.total.toFixed(2),
    r.pagado.toFixed(2),
    r.saldo.toFixed(2),
    fmt.fecha(r.vence),
    r.estado === 'vencida' ? `Vencida (${r.diasVencida} ${r.diasVencida === 1 ? 'día' : 'días'})` : ESTADO_PAGO_LABEL[r.estado],
    r.nota ?? '',
  ]);
}

/** Ronda 9 · Los estados y las ciudades que aparecen (Florida primero; la ciudad con su estado si no es Florida). */
export function opcionesDeLugar(filas: readonly { estadoUS: string; ciudad: string; lugar: string }[]): { estados: string[]; ciudades: { value: string; label: string; estado: string }[] } {
  const estados = [...new Set(filas.map((r) => r.estadoUS).filter(Boolean))].sort((a, b) => (a === 'FL' ? -1 : b === 'FL' ? 1 : a.localeCompare(b)));
  const ciudades = new Map<string, { value: string; label: string; estado: string }>();
  for (const r of filas) {
    if (!r.lugar || !r.ciudad || ciudades.has(r.lugar)) continue;
    ciudades.set(r.lugar, { value: r.lugar, label: r.estadoUS === 'FL' ? r.ciudad : `${r.ciudad}, ${r.estadoUS}`, estado: r.estadoUS });
  }
  return { estados, ciudades: [...ciudades.values()].sort((a, b) => a.label.localeCompare(b.label, 'es')) };
}
