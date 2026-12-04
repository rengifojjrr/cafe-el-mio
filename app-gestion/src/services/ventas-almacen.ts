// Ventas del almacén (ronda 7): el registro de lo que se vendió con «Venta rápida» y la anulación
// de una venta, que deja rastro (quién, cuándo y por qué). Las reglas puras (periodo, filtros,
// totales, resumen por producto, CSV) están en domain/ventas-almacen.ts.
import { z } from 'zod';
import type { Invoice, Movement, PaymentMethod, Product, Store } from '../data/types';
import { WAREHOUSE } from '../domain/ledger';
import { ciudadDelLocal, claveLugar, estadoDelLocal } from '../domain/lugares';
import { sizeText, unitNames } from '../domain/products';
import type { FilaPorCobrar, LineaVenta, VentaAlmacen } from '../domain/ventas-almacen';
import { fmtMoney, round2 } from '../lib/money';
import { daysBetween } from '../lib/time';
import { type Ctx, NotFoundError, ValidationError, audit, guard, mutate, nowIso } from './context';
import { type InvoiceView, listInvoices } from './invoices';
import { PAYMENT_METHOD_LABEL } from './money';

/** «Efectivo», «Zelle + efectivo», «Pendiente de pago», «Efectivo (abono) · debe $10.00». */
export function textoDePago(formas: readonly PaymentMethod[], saldo: number, anulada: boolean): string {
  // El nombre corto («Tarjeta», no «Tarjeta (cobrada aparte)»): aquí van varios juntos.
  const corto = (m: PaymentMethod) => PAYMENT_METHOD_LABEL[m].replace(/\s*\(.*\)$/, '');
  const nombres = formas.map((m, i) => (i === 0 ? corto(m) : corto(m).toLowerCase()));
  const pagado = nombres.join(' + ');
  if (anulada) return pagado ? `${pagado} (devuelto al anular)` : 'Sin pagos';
  if (!formas.length) return 'Pendiente de pago';
  return saldo > 0 ? `${pagado} (abono) · debe ${fmtMoney(saldo)}` : pagado;
}

/** Ronda 9 · El estado y la ciudad del cliente de una venta (vacíos para personas y el mostrador). */
function lugarDe(store: Store | undefined): { estadoUS: string; ciudad: string; lugar: string } {
  if (!store || store.clase) return { estadoUS: '', ciudad: '', lugar: '' };
  const estadoUS = estadoDelLocal(store);
  const ciudad = ciudadDelLocal(store);
  return { estadoUS, ciudad, lugar: ciudad ? claveLugar(estadoUS, ciudad) : '' };
}

/** Una factura de venta rápida, vista como venta del almacén. */
function aVenta(i: InvoiceView, productos: ReadonlyMap<string, Pick<Product, 'attrs' | 'unitName'>>, nombres: ReadonlyMap<string, string>, locales: ReadonlyMap<string, Store>): VentaAlmacen {
  const lineas: LineaVenta[] = i.lines.map((l, k) => {
    const p = productos.get(l.productId);
    return {
      productId: l.productId,
      nombre: l.name,
      medida: p ? sizeText(p.attrs) : '',
      cantidad: i.qtyTexts[k] ?? String(l.packQty),
      unidades: l.qty,
      precioUnitario: l.unitPrice,
      por: l.pack === 'caja' ? 'caja' : p ? unitNames(p.unitName).one : 'unidad',
      descuento: l.precioSinDescuento ? round2(Math.max(0, l.precioSinDescuento - l.unitPrice) * l.packQty) : 0,
      importe: l.amount,
    };
  });
  // Las formas de pago, de la primera a la última y sin repetir.
  const formas = [...i.payments].sort((a, b) => a.at.localeCompare(b.at)).map((p) => p.method);
  const unicas = formas.filter((m, k) => formas.indexOf(m) === k);
  return {
    id: i.id,
    code: i.code,
    at: i.issuedAt,
    clienteId: i.storeId,
    cliente: i.storeName,
    clase: i.clase,
    ...lugarDe(locales.get(i.storeId)),
    vendedorId: i.createdBy,
    vendedor: nombres.get(i.createdBy) ?? '—',
    lineas,
    unidades: lineas.reduce((a, l) => a + l.unidades, 0),
    descuento: round2(lineas.reduce((a, l) => a + l.descuento, 0)),
    subtotal: i.subtotal,
    impuesto: i.tax,
    total: i.total,
    formas: unicas,
    pago: textoDePago(unicas, i.balance, Boolean(i.anulada)),
    saldo: i.balance,
    estado: i.estado,
    vence: i.vence,
    diasVencida: i.diasVencida,
    ...(i.cobro?.nota ? { notaCobro: i.cobro.nota } : {}),
    ...(i.anulada ? { anulada: { at: i.anulada.at, byName: i.anulada.byName, motivo: i.anulada.motivo, devuelto: i.anulada.devuelto } } : {}),
  };
}

/** Una venta que debe, para «Por cobrar». */
function aFilaPorCobrar(i: InvoiceView, now: Date, locales: ReadonlyMap<string, Store>): FilaPorCobrar {
  return {
    id: i.id,
    code: i.code,
    at: i.issuedAt,
    clienteId: i.storeId,
    cliente: i.storeName,
    clase: i.clase,
    ...lugarDe(locales.get(i.storeId)),
    origen: i.origin === 'venta_rapida' ? 'Venta rápida' : i.reorderId ? 'Pedido entregado' : 'Entrega',
    total: i.total,
    pagado: i.paid,
    saldo: i.balance,
    dias: daysBetween(i.issuedAt, now),
    vence: i.vence,
    estado: i.estado,
    diasVencida: i.diasVencida,
    ...(i.cobro?.nota ? { nota: i.cobro.nota } : {}),
  };
}

/**
 * Todas las ventas del almacén que el actor puede ver, de la más nueva a la más vieja (con las
 * anuladas, marcadas). Administración: todas. Un vendedor: las de sus locales (las de personas y del
 * mostrador no son de ningún vendedor). Las facturas, igual que en Cobros: sin costos para él.
 * Ronda 8: también «Por cobrar»: toda venta en firme que todavía debe (la venta rápida y los pedidos
 * entregados), para verla y registrar su pago desde aquí.
 */
export async function ventasDelAlmacen(ctx: Ctx): Promise<{ ventas: VentaAlmacen[]; facturas: Map<string, InvoiceView>; puedeAnular: boolean; porCobrar: FilaPorCobrar[] }> {
  guard(ctx, 'invoice.read');
  const [facturas, productos, usuarios, stores] = await Promise.all([listInvoices(ctx), ctx.repo.products.all(), ctx.repo.users.all(), ctx.repo.stores.all()]);
  const locales = new Map(stores.map((s) => [s.id, s]));
  const delAlmacen = facturas.filter((i) => i.origin === 'venta_rapida');
  const porProducto = new Map(productos.map((p) => [p.id, p]));
  const nombres = new Map(usuarios.map((u) => [u.id, u.name]));
  const now = ctx.now();
  const deben = facturas.filter((i) => !i.anulada && i.balance > 0);
  return {
    ventas: delAlmacen.map((i) => aVenta(i, porProducto, nombres, locales)),
    facturas: new Map([...delAlmacen, ...deben].map((i) => [i.id, i])),
    puedeAnular: ctx.actor.role === 'admin' && !ctx.actor.readOnly,
    porCobrar: deben.map((i) => aFilaPorCobrar(i, now, locales)),
  };
}

const anularSchema = z.object({
  motivo: z.string().trim().min(5, 'Escribe por qué se anula (al menos 5 letras).').max(200, 'El motivo es muy largo (200 letras como mucho).'),
});

/**
 * Anula una venta del almacén. Nada se borra ni se cambia de lo vendido: la factura queda como
 * estaba, con quién la anuló, cuándo y por qué; deja de contar en ventas, saldos y cobros; lo vendido
 * vuelve al almacén, a los mismos lotes de donde salió; y si estaba pagada, se anota que se devolvió
 * el dinero (la app no mueve dinero). Queda en la auditoría. Solo Administración.
 */
export async function anularVenta(ctx: Ctx, invoiceId: string, input: z.input<typeof anularSchema>): Promise<Invoice> {
  guard(ctx, 'sale.void');
  const { motivo } = anularSchema.parse(input);
  return mutate(ctx, async () => {
    const inv = await ctx.repo.invoices.get(invoiceId);
    if (!inv) throw new NotFoundError('la venta');
    if (inv.origin !== 'venta_rapida') throw new ValidationError('Aquí solo se anulan ventas del almacén (venta rápida). Una factura de una entrega se corrige con una devolución.');
    if (inv.anulada) throw new ValidationError(`La venta ${inv.code} ya está anulada.`);
    // Una venta rápida no lleva comisión; si alguna quedó ligada, mejor no tocarla desde aquí.
    if ((await ctx.repo.commissions.where('storeId', inv.storeId)).some((c) => c.invoiceId === inv.id)) {
      throw new ValidationError('Esta venta tiene comisiones: no se puede anular desde aquí.');
    }
    const at = nowIso(ctx);
    // Lo vendido vuelve al almacén, lote por lote (los mismos lotes que salieron).
    const salidas = (await ctx.repo.movements.where('storeId', inv.storeId)).filter((m) => m.refType === 'invoice' && m.refId === inv.id && m.to.kind === 'sold');
    for (const m of salidas) {
      const vuelta: Movement = {
        id: ctx.newId('mov'),
        at,
        type: 'anulacion',
        productId: m.productId,
        lotId: m.lotId,
        qty: m.qty,
        from: { kind: 'sold' },
        to: WAREHOUSE,
        storeId: inv.storeId,
        refType: 'invoice',
        refId: inv.id,
        actorId: ctx.actor.userId,
        reason: motivo,
      };
      await ctx.repo.movements.put(vuelta);
    }
    const anulada: Invoice = { ...inv, anulada: { at, by: ctx.actor.userId, byName: ctx.actor.name, motivo, devuelto: round2(inv.paid) } };
    await ctx.repo.invoices.put(anulada);
    const store = await ctx.repo.stores.get(inv.storeId);
    await audit(
      ctx,
      'venta.anular',
      'invoice',
      inv.id,
      `Venta ${inv.code} a ${store?.name ?? inv.storeId} (${fmtMoney(inv.total)}) anulada: ${motivo}${inv.paid > 0 ? `. Se devolvieron ${fmtMoney(inv.paid)}` : ''}`,
    );
    return anulada;
  });
}
