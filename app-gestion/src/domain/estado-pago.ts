// Ronda 8 · Estado de pago de una venta en firme (venta rápida, pedido por teléfono o pegado, entrega):
// Pagada, Pendiente de pago, Pago parcial, Vencida o Anulada. Funciones puras: las usan los servicios,
// las pantallas, los PDF y las pruebas. La app no cobra ni mueve dinero: solo anota.
import type { Invoice, IsoDate, IsoDateTime, LineSettings, Payment, Store } from '../data/types';
import { fmtMoney, round2 } from '../lib/money';
import { addDaysToDate, daysBetween, fmtDate, toIsoDate } from '../lib/time';
import { type FacturaConVencimiento, invoiceBalance, venceEl } from './invoices';

export { DIAS_CONTADO_VIEJO, esContadoViejo, venceEl } from './invoices';

export type EstadoPago = 'pagada' | 'pendiente' | 'parcial' | 'vencida' | 'anulada';

export const ESTADO_PAGO_LABEL: Record<EstadoPago, string> = {
  pagada: 'Pagada',
  pendiente: 'Pendiente de pago',
  parcial: 'Pago parcial',
  vencida: 'Vencida',
  anulada: 'Anulada',
};

/** Verde, ámbar, ámbar, rojo y gris (sin tono). */
export const ESTADO_PAGO_TONO: Record<EstadoPago, 'ok' | 'warn' | 'danger' | undefined> = {
  pagada: 'ok',
  pendiente: 'warn',
  parcial: 'warn',
  vencida: 'danger',
  anulada: undefined,
};

/** Los estados en el orden de los filtros. */
export const ESTADOS_PAGO: EstadoPago[] = ['pendiente', 'parcial', 'vencida', 'pagada', 'anulada'];

/** Días que se le dan a una venta que queda pendiente, si Ajustes no dice otra cosa. */
export const DIAS_PENDIENTE_POR_DEFECTO = 7;

/** Lo que dice Ajustes (1 a 120 días); si falta o no sirve, 7. */
export function diasPendiente(settings: Pick<LineSettings, 'diasPendiente'> | undefined): number {
  const d = Math.round(settings?.diasPendiente ?? DIAS_PENDIENTE_POR_DEFECTO);
  return Number.isFinite(d) && d >= 1 && d <= 120 ? d : DIAS_PENDIENTE_POR_DEFECTO;
}

/**
 * El día que se propone para pagar una venta que queda pendiente: con los días de crédito del local si
 * los tiene (lo que ya se acordó con él), y si no, con los días de Ajustes (7 si no dice nada).
 */
export function venceSugerido(hoy: IsoDate, store: Pick<Store, 'saleMode' | 'creditDays'> | undefined, settings: Pick<LineSettings, 'diasPendiente'> | undefined): IsoDate {
  const credito = store?.saleMode === 'firme' ? Math.max(0, Math.round(store.creditDays ?? 0)) : 0;
  return addDaysToDate(hoy, credito > 0 ? credito : diasPendiente(settings));
}

/** Un pago que cuenta: no anulado. */
export function pagoVigente(p: Pick<Payment, 'anulado'>): boolean {
  return !p.anulado;
}

/** Lo pagado de verdad: la suma de los pagos que no se anularon. */
export function sumaPagos(pagos: readonly Pick<Payment, 'amount' | 'anulado'>[]): number {
  return round2(pagos.filter(pagoVigente).reduce((a, p) => a + p.amount, 0));
}

type FacturaParaEstado = FacturaConVencimiento & Pick<Invoice, 'total' | 'paid'>;

/**
 * El estado de pago. Vencida solo cuando ya pasó el día de pago (desde el día siguiente) y todavía
 * debe: una venta que se deja pendiente hoy nunca sale vencida el mismo día.
 */
export function estadoDePago(inv: FacturaParaEstado, now: Date): EstadoPago {
  if (inv.anulada) return 'anulada';
  if (invoiceBalance(inv) <= 0) return 'pagada';
  if (daysBetween(venceEl(inv), now) > 0) return 'vencida';
  return inv.paid > 0 ? 'parcial' : 'pendiente';
}

/** Cuántos días lleva vencida (0 si no está vencida). */
export function diasVencida(inv: FacturaParaEstado, now: Date): number {
  return estadoDePago(inv, now) === 'vencida' ? daysBetween(venceEl(inv), now) : 0;
}

/** ¿Todavía debe algo? (pendiente, parcial o vencida). */
export function debe(estado: EstadoPago): boolean {
  return estado === 'pendiente' || estado === 'parcial' || estado === 'vencida';
}

/**
 * El estado en palabras, para la lista y el detalle: «Pagada», «Pendiente de pago · paga el 11 dic
 * 2026», «Pago parcial · debe $25.00», «Vencida hace 3 días · debe $50.00», «Anulada».
 */
export function textoEstadoPago(inv: FacturaParaEstado, now: Date): string {
  const e = estadoDePago(inv, now);
  const saldo = invoiceBalance(inv);
  if (e === 'pendiente') return `${ESTADO_PAGO_LABEL.pendiente} · paga el ${fmtDate(venceEl(inv))}`;
  if (e === 'parcial') return `${ESTADO_PAGO_LABEL.parcial} · debe ${fmtMoney(saldo)}`;
  if (e === 'vencida') {
    const d = diasVencida(inv, now);
    return `Vencida ${d === 1 ? 'ayer' : `hace ${d} días`} · debe ${fmtMoney(saldo)}`;
  }
  return ESTADO_PAGO_LABEL[e];
}

/** Lo que se le cobra a una venta: el saldo, sin pasarse. */
export function montoPorDefecto(inv: Pick<Invoice, 'total' | 'paid'> & { anulada?: unknown }): number {
  return invoiceBalance(inv);
}

/** ¿El día del pago sirve? No antes de la venta ni después de hoy. Devuelve el motivo si no sirve. */
export function revisarFechaDePago(fecha: IsoDate, venta: IsoDateTime, now: Date): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return 'Escribe el día del pago.';
  if (fecha > toIsoDate(now)) return 'El día del pago no puede ser después de hoy.';
  if (fecha < toIsoDate(venta)) return `El día del pago no puede ser antes de la venta (${fmtDate(venta)}).`;
  return null;
}

/** ¿El día prometido sirve? Desde hoy y hasta dentro de un año. */
export function revisarVence(vence: IsoDate, hoy: IsoDate): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(vence)) return 'Escribe el día en que promete pagar.';
  if (vence < hoy) return 'El día en que promete pagar no puede ser antes de hoy.';
  if (vence > addDaysToDate(hoy, 365)) return 'El día en que promete pagar es muy lejano (un año como mucho).';
  return null;
}
