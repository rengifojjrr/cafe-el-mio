// Venta en firme (mayoreo): la factura que nace al recibir la entrega de un local que compra en firme,
// o en la «Venta rápida» del almacén; sus pagos (solo el apunte: la app no cobra ni mueve dinero) y las
// comisiones que genera. La mercancía sale del almacén a «vendido» lote por lote, con su costo.
import { ruleFromContext, sellerCommissionContext } from './commission-scheme';
import { z } from 'zod';
import type { CobroPedido, DeliveryItem, Commission, CommissionRule, Invoice, InvoiceCobro, InvoiceLine, InvoiceOrigin, IsoDate, LineId, Movement, Payment, PaymentMethod, Product, SalePack, Store } from '../data/types';
import { type ClaseCliente, claseDe, esLocal } from '../domain/clientes';
import { ComplianceError, firmSaleCheck, pideEdad, supplyCheck } from '../domain/compliance';
import { type EstadoPago, debe, diasVencida, estadoDePago, pagoVigente, revisarFechaDePago, revisarVence, sumaPagos, venceEl, venceSugerido } from '../domain/estado-pago';
import { type Actor, can } from '../domain/permissions';
import { creditDaysFor, creditText, hasValidResaleCert, invoiceBalance, invoiceCommissions, invoiceDueOn, invoiceStatus, invoiceTotals, isInvoiceOverdue, vigente } from '../domain/invoices';
import { WAREHOUSE, allocate } from '../domain/ledger';
import { type AgingBucket, agingBucket } from '../domain/money-rules';
import { baseQty, priceForStore } from '../domain/pricing';
import { countText, unitNames, unitsText } from '../domain/products';
import { fmtMoney, round2 } from '../lib/money';
import { addDays, daysBetween, fmtDate, nyDate, toIsoDate } from '../lib/time';
import { type Ctx, NotFoundError, ValidationError, audit, getSettings, guard, mutate, notify, nowIso } from './context';
import { type InventorySnapshot, loadInventory } from './inventory';
import { PAYMENT_METHODS, PAYMENT_METHOD_LABEL, needsReference } from './money';

export { needsReference };
import { type StorePriceRow, computeStorePrices, storeList } from './prices';
import { scopedStores } from './stores';

export const INVOICE_ORIGIN_LABEL: Record<InvoiceOrigin, string> = {
  entrega: 'Entrega firmada',
  venta_rapida: 'Venta rápida en el almacén',
};

/** «1 caja (50 mazos)», «2 cajas (40 tabacos)» o «10 mazos». */
export function packQtyText(p: Pick<Product, 'unitName' | 'packSize'>, pack: SalePack, packQty: number): string {
  if (pack === 'unidad') return unitsText(p, packQty);
  return `${countText(packQty, unitNames('caja'))} (${unitsText(p, packQty * p.packSize)})`;
}

export interface InvoiceItem {
  productId: string;
  pack: SalePack;
  packQty: number;
}

async function nextInvoiceCode(ctx: Ctx): Promise<string> {
  return `F-${String((await ctx.repo.invoices.count()) + 1).padStart(4, '0')}`;
}

/**
 * Comisiones de una factura en firme: una por línea, si tiene vendedor (la venta directa no lleva).
 * La regla sale de un solo lugar (`invoiceCommissionRule`, en domain/invoices.ts).
 */
export async function accrueInvoiceCommissions(ctx: Ctx, invoice: Invoice): Promise<Commission[]> {
  if (!invoice.sellerId) return [];
  const [seller, settings, products, scheme] = await Promise.all([
    ctx.repo.users.get(invoice.sellerId),
    getSettings(ctx),
    ctx.repo.products.all(),
    // Comisión progresiva: el % del vendedor con lo que lleva del mes antes de esta venta.
    sellerCommissionContext(ctx, invoice.sellerId, invoice.issuedAt),
  ]);
  const ruleOf = (product: Pick<Product, 'sellerCommission' | 'commissionCustom'>): CommissionRule => ruleFromContext(scheme, product) ?? { type: 'percent', value: 0 };
  const list = invoiceCommissions(invoice, new Map(products.map((p) => [p.id, p])), seller, settings.commissionPayableOn, ctx.newId, ruleOf);
  if (list.length) await ctx.repo.commissions.bulkPut(list);
  return list;
}

/**
 * Escribe una venta en firme dentro de la transacción de quien llama (nunca abre otra): precios de la
 * lista del local, salida del almacén por lote (FEFO en café, FIFO en tabaco) a «vendido», costo por
 * lote, la factura con su vencimiento, comisiones si hay vendedor, auditoría y aviso al local. Uso interno.
 */
export async function writeFirmInvoice(
  ctx: Ctx,
  args: {
    store: Store;
    items: readonly InvoiceItem[];
    origin: InvoiceOrigin;
    sellerId: string | null;
    deliveryId?: string;
    reorderId?: string;
    note?: string;
    /** Venta rápida: no se toca lo apartado para las entregas ya preparadas. */
    respectReserved?: boolean;
    snap?: InventorySnapshot;
    /** Tabaco a una persona o en el mostrador: se comprobó su edad (21 o más). */
    edadComprobada?: boolean;
    /** Precios fijados al preparar la entrega (por producto): mandan sobre las listas. */
    preciosFijos?: ReadonlyMap<string, NonNullable<DeliveryItem['precio']>>;
    /** Ronda 8: cómo queda el cobro. «pendiente» con `vence`: ese día es el vencimiento. */
    cobro?: { modo: InvoiceCobro['modo']; nota?: string; vence?: IsoDate };
  },
): Promise<Invoice> {
  const { store } = args;
  const [settings, snap] = await Promise.all([getSettings(ctx), args.snap ? Promise.resolve(args.snap) : loadInventory(ctx)]);
  const list = await storeList(ctx, store, settings);
  const now = ctx.now();
  const at = nowIso(ctx);
  const id = ctx.newId('fac');
  const need = new Map<string, number>();
  for (const it of args.items) {
    const p = snap.productsById.get(it.productId);
    if (!p) throw new ValidationError('Uno de los productos no existe en el catálogo.');
    need.set(p.id, (need.get(p.id) ?? 0) + baseQty(p, it.pack, it.packQty));
  }
  if (args.respectReserved) {
    for (const [pid, qty] of need) {
      const p = snap.productsById.get(pid)!;
      const available = Math.max(0, snap.balances.qty(WAREHOUSE, pid) - (snap.reserved.get(pid) ?? 0));
      if (qty > available) {
        throw new ValidationError(
          available > 0
            ? `No alcanza ${p.name}: hay ${unitsText(p, available)} en el almacén y se piden ${unitsText(p, qty)}.`
            : `No hay ${p.name} en el almacén: no se puede vender.`,
        );
      }
    }
  }
  const lines: InvoiceLine[] = [];
  for (const it of args.items) {
    const p = snap.productsById.get(it.productId)!;
    const qty = baseQty(p, it.pack, it.packQty);
    // El precio que le puso su vendedor a este local manda sobre la lista (nunca menos que el base).
    // Si la entrega ya traía su precio (fijado al prepararla), se factura a ese.
    const fijo = args.preciosFijos?.get(p.id);
    const quote = fijo ? precioFijado(fijo, it.pack, it.packQty) : priceForStore(p, store, list, { pack: it.pack, qty: it.packQty });
    // El precio sin descuento (el de una sola caja, sin el «desde N cajas»): si se cobró menos, la
    // diferencia es el descuento de la línea y queda anotada (ventas del almacén).
    const regular = fijo ? precioFijado(fijo, it.pack, 1).price : priceForStore(p, store, list, { pack: it.pack, qty: 1 }).price;
    const parts = allocate(snap.balances, snap.lotsById, WAREHOUSE, p.id, qty, p.name);
    let cost = 0;
    const lots: InvoiceLine['lots'] = [];
    for (const part of parts) {
      // Un vendedor no tiene los costos (el servidor los pone al subir): aquí van en cero, nunca NaN.
      const unitCost = snap.lotsById.get(part.lotId)?.unitCost ?? p.cost ?? 0;
      cost += part.qty * unitCost;
      lots.push({ lotId: part.lotId, qty: part.qty, unitCost });
      const mv: Movement = {
        id: ctx.newId('mov'),
        at,
        type: 'venta_firme',
        productId: p.id,
        lotId: part.lotId,
        qty: part.qty,
        from: WAREHOUSE,
        to: { kind: 'sold' },
        storeId: store.id,
        refType: 'invoice',
        refId: id,
        actorId: ctx.actor.userId,
      };
      await ctx.repo.movements.put(mv);
      snap.balances.apply(mv);
    }
    lines.push({
      productId: p.id,
      name: p.name,
      pack: it.pack,
      packQty: it.packQty,
      qty,
      unitPrice: quote.price,
      ...(regular > quote.price + 0.004 ? { precioSinDescuento: round2(regular) } : {}),
      amount: round2(quote.price * it.packQty),
      cost: round2(cost),
      lots,
    });
  }
  if (lines.length === 0) throw new ValidationError('Agrega al menos un producto.');
  const withoutResaleCert = !hasValidResaleCert(store, now);
  const totals = invoiceTotals(lines, settings.salesTaxPercent, withoutResaleCert);
  const hoy = toIsoDate(now);
  // Pendiente con el día que promete pagar: ese es el vencimiento (nunca antes de hoy).
  const vence = args.cobro?.modo === 'pendiente' && args.cobro.vence ? (args.cobro.vence < hoy ? hoy : args.cobro.vence) : null;
  const creditDays = vence ? Math.max(0, daysBetween(hoy, vence)) : creditDaysFor(store, settings);
  const nota = args.cobro?.nota?.trim();
  const invoice: Invoice = {
    id,
    code: await nextInvoiceCode(ctx),
    storeId: store.id,
    sellerId: args.sellerId,
    origin: args.origin,
    deliveryId: args.deliveryId,
    reorderId: args.reorderId,
    priceListId: list?.id,
    lines,
    ...totals,
    paid: 0,
    status: 'pendiente',
    issuedAt: at,
    dueOn: vence ?? invoiceDueOn(hoy, creditDays),
    creditDays,
    withoutResaleCert,
    note: args.note?.trim() ?? '',
    ...(args.edadComprobada ? { edadComprobada: true } : {}),
    createdBy: ctx.actor.userId,
    ...(args.cobro ? { cobro: { modo: args.cobro.modo, ...(args.cobro.modo === 'pendiente' && nota ? { nota } : {}) } } : {}),
  };
  await ctx.repo.invoices.put(invoice);
  await accrueInvoiceCommissions(ctx, invoice);
  await audit(ctx, 'factura.emitir', 'invoice', invoice.id, `${invoice.code} para ${store.name}: ${invoice.total.toFixed(2)} USD (${INVOICE_ORIGIN_LABEL[invoice.origin].toLowerCase()})`);
  const storeUsers = await ctx.repo.users.where('storeId', store.id);
  await notify(
    ctx,
    storeUsers.map((u) => u.id),
    'factura_nueva',
    `Factura ${invoice.code}`,
    `${fmtMoney(invoice.total)}. ${creditDays > 0 ? `${vence ? 'Paga' : 'Vence'} el ${fmtDate(invoice.dueOn)}.` : 'De contado.'}`,
    `/${ctx.line}/cuentas`,
  );
  return invoice;
}

const isoDateOrEmptyBase = z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Escribe la fecha como día, mes y año.'), z.literal('')]);

const paymentSchema = z.object({
  amount: z.number({ error: 'Escribe el monto.' }).positive('El monto tiene que ser mayor que cero.'),
  method: z.enum(PAYMENT_METHODS),
  reference: z.string().trim().max(60).default(''),
  /** Ronda 8: el día en que pagó (vacío: hoy). No antes de la venta ni después de hoy. */
  fecha: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Escribe el día del pago.'), z.literal('')]).default(''),
  /** Ronda 8: una nota corta. */
  nota: z.string().trim().max(120, 'La nota es muy larga (120 letras como mucho).').default(''),
});

export type PaymentInput = z.input<typeof paymentSchema>;

/** El instante de un pago de otro día: el mediodía de ese día en Miami (hoy: ahora mismo). */
function instanteDelPago(ctx: Ctx, fecha: IsoDate | ''): string {
  if (!fecha || fecha === toIsoDate(ctx.now())) return nowIso(ctx);
  return nyDate(fecha).set({ hour: 12 }).toUTC().toISO() as string;
}

/** Apunta un pago de una factura dentro de la transacción de quien llama. Uso interno. */
async function writeInvoicePayment(ctx: Ctx, inv: Invoice, data: z.output<typeof paymentSchema>): Promise<Payment> {
  if (inv.anulada) throw new ValidationError(`La venta ${inv.code} está anulada: no se le anotan pagos.`);
  const balance = invoiceBalance(inv);
  if (balance <= 0) throw new ValidationError(`La factura ${inv.code} ya está pagada.`);
  if (data.amount > balance + 0.001) throw new ValidationError(`El pago no puede pasar del saldo (${fmtMoney(balance)}).`);
  const fechaMala = data.fecha ? revisarFechaDePago(data.fecha as IsoDate, inv.issuedAt, ctx.now()) : null;
  if (fechaMala) throw new ValidationError(fechaMala);
  const recordedAt = nowIso(ctx);
  const payment: Payment = {
    id: ctx.newId('pag'),
    invoiceId: inv.id,
    storeId: inv.storeId,
    amount: round2(data.amount),
    method: data.method,
    reference: data.reference,
    at: instanteDelPago(ctx, data.fecha as IsoDate | ''),
    recordedBy: ctx.actor.userId,
    recordedByName: ctx.actor.name,
    recordedAt,
    ...(data.nota ? { nota: data.nota } : {}),
  };
  await ctx.repo.payments.put(payment);
  inv.paid = round2(inv.paid + payment.amount);
  inv.status = invoiceStatus(inv.total, inv.paid);
  if (inv.status === 'pagada') inv.paidAt = recordedAt;
  await ctx.repo.invoices.put(inv);
  const settings = await getSettings(ctx);
  let freed = 0;
  if (inv.status === 'pagada' && settings.commissionPayableOn === 'cobro') {
    const comms = (await ctx.repo.commissions.where('storeId', inv.storeId)).filter((c) => c.invoiceId === inv.id && c.status === 'devengada');
    for (const c of comms) {
      c.status = 'pagable';
      c.payableAt = recordedAt;
      freed += c.amount;
      await ctx.repo.commissions.put(c);
    }
  }
  const store = await ctx.repo.stores.get(inv.storeId);
  const queda = invoiceBalance(inv);
  await audit(
    ctx,
    'pago.registrar',
    'payment',
    payment.id,
    `Pago de ${fmtMoney(payment.amount)} (${PAYMENT_METHOD_LABEL[payment.method]}) a ${inv.code} de ${store?.name ?? inv.storeId}${queda > 0 ? `; queda ${fmtMoney(queda)}` : '; queda pagada'}`,
  );
  const storeUsers = await ctx.repo.users.where('storeId', inv.storeId);
  await notify(ctx, storeUsers.map((u) => u.id), 'pago_registrado', `Pago registrado: ${inv.code}`, `${fmtMoney(payment.amount)} por ${PAYMENT_METHOD_LABEL[payment.method]}.`, `/${ctx.line}/cuentas`);
  if (freed > 0 && inv.sellerId) {
    await notify(ctx, [inv.sellerId], 'pago_registrado', `${store?.name ?? 'Un local'} pagó ${inv.code}`, `Tienes ${round2(freed).toFixed(2)} USD en comisiones listas para cobrar.`, `/${ctx.line}/comisiones`);
  }
  return payment;
}

/**
 * ¿Puede este actor registrar el pago de esta venta? Administración: de todas. Un vendedor: solo de las
 * suyas (las de sus locales con él como vendedor; las del almacén no son de ningún vendedor).
 */
export function puedeRegistrarPago(actor: Actor, line: LineId, inv: Pick<Invoice, 'sellerId' | 'anulada'> & { balance?: number }): boolean {
  if (inv.anulada) return false;
  return can(actor, 'invoice.pay', line, { type: 'seller', sellerId: inv.sellerId ?? '' });
}

/** ¿Puede este actor anular un pago? Solo Administración (el vendedor que se equivoca se lo pide). */
export function puedeAnularPago(actor: Actor, line: LineId): boolean {
  return can(actor, 'payment.void', line);
}

/**
 * Registra un pago de una venta (solo el apunte: la app no cobra). Se puede pagar en partes: menos del
 * saldo es un abono. Administración, de todas; un vendedor, solo de sus ventas.
 */
export async function recordInvoicePayment(ctx: Ctx, invoiceId: string, input: PaymentInput): Promise<Payment> {
  const data = paymentSchema.parse(input);
  if (needsReference(data.method) && data.reference.length < 2) throw new ValidationError('Escribe la referencia (número de cheque o de confirmación).');
  return mutate(ctx, async () => {
    const inv = await ctx.repo.invoices.get(invoiceId);
    if (!inv) throw new NotFoundError('la factura');
    guard(ctx, 'invoice.pay', { type: 'seller', sellerId: inv.sellerId ?? '' });
    if (ctx.actor.role !== 'admin') {
      const store = await ctx.repo.stores.get(inv.storeId);
      if (!store) throw new NotFoundError('el local');
      guard(ctx, 'invoice.pay', { type: 'store', store });
    }
    return writeInvoicePayment(ctx, inv, data);
  });
}

const anularPagoSchema = z.object({
  motivo: z.string().trim().min(5, 'Escribe por qué se anula el pago (al menos 5 letras).').max(200, 'El motivo es muy largo (200 letras como mucho).'),
});

/**
 * Anula un pago mal anotado. No se borra: queda en la lista, tachado, con quién lo anuló, cuándo y por
 * qué; deja de contar en lo pagado y el saldo vuelve a subir. Si con eso la venta deja de estar pagada,
 * las comisiones «al cobrar» que se habían liberado (y no se pagaron) vuelven a quedar devengadas.
 * Solo Administración.
 */
export async function anularPago(ctx: Ctx, paymentId: string, input: z.input<typeof anularPagoSchema>): Promise<{ payment: Payment; invoice: Invoice }> {
  guard(ctx, 'payment.void');
  const { motivo } = anularPagoSchema.parse(input);
  return mutate(ctx, async () => {
    const pago = await ctx.repo.payments.get(paymentId);
    if (!pago) throw new NotFoundError('el pago');
    if (!pago.invoiceId) throw new ValidationError('Aquí solo se anulan pagos de ventas.');
    if (pago.anulado) throw new ValidationError('Ese pago ya está anulado.');
    const inv = await ctx.repo.invoices.get(pago.invoiceId);
    if (!inv) throw new NotFoundError('la venta');
    if (inv.anulada) throw new ValidationError(`La venta ${inv.code} está anulada: sus pagos quedan como estaban.`);
    const at = nowIso(ctx);
    const anulado: Payment = { ...pago, anulado: { at, by: ctx.actor.userId, byName: ctx.actor.name, motivo } };
    await ctx.repo.payments.put(anulado);
    const pagos = (await ctx.repo.payments.all()).filter((p) => p.invoiceId === inv.id).map((p) => (p.id === anulado.id ? anulado : p));
    const estabaPagada = inv.status === 'pagada';
    inv.paid = sumaPagos(pagos);
    inv.status = invoiceStatus(inv.total, inv.paid);
    if (inv.status !== 'pagada') delete inv.paidAt;
    await ctx.repo.invoices.put(inv);
    if (estabaPagada && inv.status !== 'pagada') {
      const comms = (await ctx.repo.commissions.where('storeId', inv.storeId)).filter((c) => c.invoiceId === inv.id && c.status === 'pagable');
      const settings = await getSettings(ctx);
      if (settings.commissionPayableOn === 'cobro') {
        for (const c of comms) {
          c.status = 'devengada';
          delete c.payableAt;
          await ctx.repo.commissions.put(c);
        }
      }
    }
    const store = await ctx.repo.stores.get(inv.storeId);
    await audit(
      ctx,
      'pago.anular',
      'payment',
      pago.id,
      `Pago de ${fmtMoney(pago.amount)} (${PAYMENT_METHOD_LABEL[pago.method]}) a ${inv.code} de ${store?.name ?? inv.storeId} anulado: ${motivo}. Queda debiendo ${fmtMoney(invoiceBalance(inv))}`,
    );
    return { payment: anulado, invoice: inv };
  });
}

// ---------- Ronda 8 · El cobro de un pedido por teléfono o pegado ----------

const cobroPedidoSchema = z
  .object({
    modo: z.enum(['ahora', 'pendiente']),
    metodo: z.enum(PAYMENT_METHODS).optional(),
    referencia: z.string().trim().max(60).default(''),
    vence: isoDateOrEmptyBase.optional(),
    nota: z.string().trim().max(120, 'La nota es muy larga (120 letras como mucho).').default(''),
    abono: z.number().min(0, 'El abono no puede ser negativo.').default(0),
  })
  .optional();

/**
 * Revisa y completa «¿Cómo paga?» de un pedido (solo si el cliente compra en firme: en consignación se
 * cobra con la liquidación). «ahora»: pide la forma de pago. «pendiente»: el día que promete pagar (si
 * falta, los días de crédito del local o los de Ajustes) y, si deja un abono, cómo lo dejó.
 */
export async function revisarCobroPedido(ctx: Ctx, store: Store, input: z.input<typeof cobroPedidoSchema>): Promise<CobroPedido | undefined> {
  const c = cobroPedidoSchema.parse(input);
  if (!c || store.saleMode !== 'firme') return undefined;
  if (store.clase === 'almacen' && c.modo === 'pendiente') throw new ValidationError('En el mostrador se cobra en el momento: no se deja pendiente de pago.');
  if (c.modo === 'ahora') {
    if (!c.metodo) throw new ValidationError('Elige cómo pagó.');
    if (needsReference(c.metodo) && c.referencia.length < 2) throw new ValidationError('Escribe la referencia del pago (número de confirmación o de cheque).');
    return { modo: 'ahora', metodo: c.metodo, ...(c.referencia ? { referencia: c.referencia } : {}) };
  }
  const hoy = toIsoDate(ctx.now());
  const vence = (c.vence || venceSugerido(hoy, store, await getSettings(ctx))) as IsoDate;
  const mala = revisarVence(vence, hoy);
  if (mala) throw new ValidationError(mala);
  if (c.abono > 0) {
    if (!c.metodo) throw new ValidationError('Elige cómo dejó el abono.');
    if (needsReference(c.metodo) && c.referencia.length < 2) throw new ValidationError('Escribe la referencia del abono (número de confirmación o de cheque).');
  }
  return {
    modo: 'pendiente',
    vence,
    ...(c.nota ? { nota: c.nota } : {}),
    ...(c.abono > 0 ? { abono: round2(c.abono), metodo: c.metodo, ...(c.referencia ? { referencia: c.referencia } : {}) } : {}),
  };
}

/** ¿Este actor deja anotados los pagos de un pedido al entregarlo? Solo Administración (ver `cobroAlEntregar`). */
function anotaPagosDelPedido(ctx: Ctx): boolean {
  return ctx.actor.role === 'admin';
}

/**
 * Cómo queda el cobro de la factura que nace al entregar un pedido con «¿Cómo paga?». Si entrega un
 * vendedor, el pago que se anotó al pedir no lo escribe él (lo anota Administración): la venta queda
 * pendiente con una nota que lo dice.
 */
export async function cobroAlEntregar(ctx: Ctx, store: Store, plan: CobroPedido | undefined, code: string): Promise<{ modo: InvoiceCobro['modo']; nota?: string; vence?: IsoDate } | undefined> {
  if (!plan) return undefined;
  if (plan.modo === 'pendiente') {
    const abonoSinAnotar = plan.abono && !anotaPagosDelPedido(ctx) ? `Dejó ${fmtMoney(plan.abono)} de abono al pedir (${code}): falta que Administración lo anote` : '';
    return { modo: 'pendiente', nota: [plan.nota, abonoSinAnotar].filter(Boolean).join(' · ').slice(0, 200), vence: plan.vence };
  }
  if (anotaPagosDelPedido(ctx)) return { modo: 'ahora' };
  const metodo = plan.metodo ? PAYMENT_METHOD_LABEL[plan.metodo].toLowerCase() : 'otra forma';
  return { modo: 'pendiente', nota: `Pagó al pedir (${code}, ${metodo}): falta que Administración anote el pago`, vence: venceSugerido(toIsoDate(ctx.now()), store, await getSettings(ctx)) };
}

/** Deja anotado el pago (o el abono) que se anotó al tomar el pedido, en la factura recién nacida. Solo Administración. */
export async function pagarAlEntregar(ctx: Ctx, invoice: Invoice, plan: CobroPedido | undefined, code: string): Promise<Payment | undefined> {
  if (!plan || !anotaPagosDelPedido(ctx) || !plan.metodo) return undefined;
  const amount = plan.modo === 'ahora' ? invoice.total : Math.min(plan.abono ?? 0, invoice.total);
  if (amount <= 0 || invoice.total <= 0) return undefined;
  return writeInvoicePayment(ctx, invoice, {
    amount,
    method: plan.metodo,
    reference: plan.referencia ?? '',
    fecha: '',
    nota: plan.modo === 'ahora' ? `Pagó al pedir (${code})` : `Abono al pedir (${code})`,
  });
}

/** El día que se propone para pagar si la venta queda pendiente (para mostrarlo antes de vender). */
export async function venceSugeridoPara(ctx: Ctx, store: Pick<Store, 'saleMode' | 'creditDays'> | undefined): Promise<IsoDate> {
  return venceSugerido(toIsoDate(ctx.now()), store, await getSettings(ctx));
}

// ---------- Venta rápida ----------

export type QuickPayment = PaymentMethod | 'cuenta';

const isoDateOrEmpty = isoDateOrEmptyBase.default('');

const quickSaleSchema = z.object({
  storeId: z.string().min(1, 'Elige el local.'),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        pack: z.enum(['unidad', 'caja']),
        packQty: z.number().int('Las cantidades son números enteros.').positive('Cada cantidad tiene que ser mayor que cero.'),
      }),
    )
    .min(1, 'Agrega al menos un producto.')
    .refine((items) => new Set(items.map((i) => `${i.productId}|${i.pack}`)).size === items.length, 'Hay un producto repetido.'),
  /**
   * ¿Cómo paga? Una forma de pago: «Pagado ahora» (queda el pago anotado). «cuenta»: «Pendiente de
   * pago», hasta `vence` (vacío: los días de crédito del local o los de Ajustes), con una nota corta y,
   * si quiere, un abono ahora.
   */
  payment: z.object({
    method: z.union([z.enum(PAYMENT_METHODS), z.literal('cuenta')]),
    reference: z.string().trim().max(60).default(''),
    vence: isoDateOrEmpty,
    nota: z.string().trim().max(120, 'La nota es muy larga (120 letras como mucho).').default(''),
    abono: z
      .object({
        amount: z.number({ error: 'Escribe el abono.' }).positive('El abono tiene que ser mayor que cero.'),
        method: z.enum(PAYMENT_METHODS),
        reference: z.string().trim().max(60).default(''),
      })
      .optional(),
  }),
  note: z.string().trim().max(200).default(''),
  /** Tabaco a una persona o en el mostrador: se comprobó su identificación (21 o más). */
  edadComprobada: z.boolean().default(false),
});

export type QuickSaleInput = z.input<typeof quickSaleSchema>;

/**
 * «Venta rápida»: el dueño de un local registrado, una persona o alguien en el mostrador viene al
 * almacén y se lleva lo suyo. Es venta en firme aunque el local trabaje en consignación: baja el stock,
 * nace la factura y, si paga ahí, el pago. Si queda pendiente, vence el día que promete pagar (con su
 * nota) y puede dejar un abono. Sin vendedor: sin comisión.
 */
export async function quickSale(ctx: Ctx, input: QuickSaleInput): Promise<{ invoice: Invoice; payment?: Payment }> {
  guard(ctx, 'sale.quick');
  const data = quickSaleSchema.parse(input);
  const method = data.payment.method;
  if (method !== 'cuenta' && needsReference(method) && data.payment.reference.length < 2) {
    throw new ValidationError('Escribe la referencia del pago (número de confirmación o de cheque).');
  }
  const abono = method === 'cuenta' ? data.payment.abono : undefined;
  if (abono && needsReference(abono.method) && abono.reference.length < 2) throw new ValidationError('Escribe la referencia del abono (número de confirmación o de cheque).');
  return mutate(ctx, async () => {
    const store = await ctx.repo.stores.get(data.storeId);
    if (!store) throw new NotFoundError('el local');
    const check = firmSaleCheck(ctx.line, store, ctx.now());
    if (!check.ok) throw new ComplianceError(check.reason);
    if (pideEdad(ctx.line, store) && !data.edadComprobada) throw new ComplianceError('Comprueba con su identificación que tiene 21 años o más: no se le vende tabaco a menores de 21.');
    // Al mostrador no se le fía: no hay a quién cobrarle después.
    if (store.clase === 'almacen' && method === 'cuenta') throw new ValidationError('En el mostrador se cobra en el momento: no se deja pendiente de pago.');
    for (const it of data.items) {
      const p = await ctx.repo.products.get(it.productId);
      if (!p || !p.active) throw new ValidationError('Uno de los productos no está activo en el catálogo.');
    }
    const hoy = toIsoDate(ctx.now());
    let vence: IsoDate | undefined;
    if (method === 'cuenta') {
      vence = (data.payment.vence || venceSugerido(hoy, store, await getSettings(ctx))) as IsoDate;
      const mala = revisarVence(vence, hoy);
      if (mala) throw new ValidationError(mala);
    }
    const invoice = await writeFirmInvoice(ctx, {
      store,
      items: data.items,
      origin: 'venta_rapida',
      sellerId: null,
      note: data.note,
      respectReserved: true,
      edadComprobada: data.edadComprobada && pideEdad(ctx.line, store),
      cobro: method === 'cuenta' ? { modo: 'pendiente', nota: data.payment.nota, vence } : { modo: 'ahora' },
    });
    let payment: Payment | undefined;
    if (method !== 'cuenta') {
      payment = await writeInvoicePayment(ctx, invoice, { amount: invoice.total, method, reference: data.payment.reference, fecha: '', nota: '' });
    } else if (abono) {
      if (abono.amount >= invoice.total - 0.001) throw new ValidationError(`El abono es todo lo que se debe (${fmtMoney(invoice.total)}): elige «Pagado ahora».`);
      payment = await writeInvoicePayment(ctx, invoice, { amount: abono.amount, method: abono.method, reference: abono.reference, fecha: '', nota: 'Abono al comprar' });
    }
    const como =
      method !== 'cuenta'
        ? PAYMENT_METHOD_LABEL[method].toLowerCase()
        : `pendiente de pago hasta el ${fmtDate(invoice.dueOn)}${payment ? `, con un abono de ${fmtMoney(payment.amount)}` : ''}${data.payment.nota ? ` (${data.payment.nota})` : ''}`;
    await audit(ctx, 'venta_rapida.registrar', 'invoice', invoice.id, `Venta rápida ${invoice.code} a ${store.name}: ${invoice.total.toFixed(2)} USD, ${como}`);
    return { invoice, payment };
  });
}

export interface QuickStore {
  store: Store;
  /** Cómo compra: «En firme · de contado», «Consignación»… */
  terms: string;
  /** Por qué no se le puede vender (permiso vencido, pausado…). */
  blocked?: string;
  lastAt?: string;
  count: number;
}

/**
 * Locales para la venta rápida (o para anotar un pedido por teléfono): los recientes y frecuentes
 * primero; los que no pueden comprar, al final y con el motivo.
 */
export async function quickSaleStores(ctx: Ctx, purpose: 'venta' | 'pedido' = 'venta'): Promise<QuickStore[]> {
  guard(ctx, purpose === 'venta' ? 'sale.quick' : 'order.phone');
  const [stores, invoices, deliveries] = await Promise.all([ctx.repo.stores.all(), ctx.repo.invoices.all().then((l) => l.filter(vigente)), ctx.repo.deliveries.all()]);
  const now = ctx.now();
  const since = addDays(now, -90);
  const activity = new Map<string, { lastAt: string; count: number }>();
  const bump = (storeId: string, at: string) => {
    if (at < since) return;
    const cur = activity.get(storeId) ?? { lastAt: '', count: 0 };
    cur.count += 1;
    if (at > cur.lastAt) cur.lastAt = at;
    activity.set(storeId, cur);
  };
  for (const i of invoices) bump(i.storeId, i.issuedAt);
  for (const d of deliveries) if (d.status === 'entregada' && d.deliveredAt) bump(d.storeId, d.deliveredAt);
  return stores
    // Las personas y el mostrador se eligen aparte (Persona · Almacén).
    .filter((s) => s.status !== 'cerrado' && esLocal(s))
    .map((s) => {
      // En la venta rápida se vende en firme; un pedido sigue el camino de cómo compra el local.
      const check = purpose === 'venta' ? firmSaleCheck(ctx.line, s, now) : supplyCheck(ctx.line, s, now);
      const a = activity.get(s.id);
      return { store: s, terms: creditText(s), blocked: check.ok ? undefined : check.reason, lastAt: a?.lastAt, count: a?.count ?? 0 };
    })
    .sort(
      (a, b) =>
        Number(Boolean(a.blocked)) - Number(Boolean(b.blocked)) ||
        (b.lastAt ?? '').slice(0, 10).localeCompare((a.lastAt ?? '').slice(0, 10)) ||
        b.count - a.count ||
        a.store.name.localeCompare(b.store.name, 'es'),
    );
}

export interface QuickProduct {
  product: Product;
  /** Disponible en almacén (sin lo apartado para entregas preparadas). */
  available: number;
  price: StorePriceRow;
  /** Unidades vendidas en firme en los últimos 90 días (todas las tiendas). */
  sold90: number;
  /** Última vez que este local lo compró en firme. */
  lastForStore?: string;
}

/** Productos para vender: lo que el local compra seguido y lo que más sale primero; con sus precios. */
export async function quickSaleProducts(ctx: Ctx, storeId: string | null, purpose: 'venta' | 'pedido' = 'venta'): Promise<{ products: QuickProduct[]; listName: string }> {
  guard(ctx, purpose === 'venta' ? 'sale.quick' : 'order.phone');
  const [snap, invoices, settings, store] = await Promise.all([
    loadInventory(ctx),
    ctx.repo.invoices.all().then((l) => l.filter(vigente)),
    getSettings(ctx),
    storeId ? ctx.repo.stores.get(storeId) : Promise.resolve(undefined),
  ]);
  const list = await storeList(ctx, store, settings);
  const prices = computeStorePrices(store ?? { id: '', saleMode: 'firme' }, snap.products, list);
  const since = addDays(ctx.now(), -90);
  const sold = new Map<string, number>();
  const last = new Map<string, string>();
  for (const inv of invoices) {
    for (const l of inv.lines) {
      if (inv.issuedAt >= since) sold.set(l.productId, (sold.get(l.productId) ?? 0) + l.qty);
      if (store && inv.storeId === store.id && inv.issuedAt > (last.get(l.productId) ?? '')) last.set(l.productId, inv.issuedAt);
    }
  }
  const products = snap.products
    .filter((p) => p.active)
    .map((p) => ({
      product: p,
      available: Math.max(0, snap.balances.qty(WAREHOUSE, p.id) - (snap.reserved.get(p.id) ?? 0)),
      price: prices.prices[p.id]!,
      sold90: sold.get(p.id) ?? 0,
      lastForStore: last.get(p.id),
    }))
    .sort(
      (a, b) =>
        Number(a.available === 0) - Number(b.available === 0) ||
        (b.lastForStore ?? '').localeCompare(a.lastForStore ?? '') ||
        b.sold90 - a.sold90 ||
        a.product.name.localeCompare(b.product.name, 'es'),
    );
  return { products, listName: prices.listName };
}

// ---------- Lecturas ----------

export interface InvoiceView extends Invoice {
  /** Cada línea con su cantidad en palabras: «1 caja (50 mazos)», «10 mazos». */
  qtyTexts: string[];
  storeName: string;
  /** A quién: un local, una persona o el almacén (mostrador). */
  clase: ClaseCliente;
  sellerName: string;
  balance: number;
  overdue: boolean;
  bucket: AgingBucket;
  daysOld: number;
  /** Los pagos que cuentan, del más nuevo al más viejo (con el nombre de quién lo registró). */
  payments: Payment[];
  /** Ronda 8: los pagos anulados (tachados en la lista, con el motivo); no cuentan. */
  pagosAnulados: Payment[];
  /** Ronda 8: el estado de pago (Pagada, Pendiente de pago, Pago parcial, Vencida o Anulada). */
  estado: EstadoPago;
  /** Ronda 8: el día en que vence de verdad (en las ventas de contado de antes, la venta + 7). */
  vence: IsoDate;
  /** Ronda 8: días que lleva vencida (0 si no lo está). */
  diasVencida: number;
}

/** Facturas que el actor puede ver: todas (administración), las de sus locales (vendedor) o las suyas (local). */
export async function listInvoices(ctx: Ctx, filter?: { storeId?: string; open?: boolean }): Promise<InvoiceView[]> {
  guard(ctx, 'invoice.read');
  const stores = await scopedStores(ctx);
  const storesById = new Map(stores.map((s) => [s.id, s]));
  const [all, payments, users, products] = await Promise.all([
    filter?.storeId ? ctx.repo.invoices.where('storeId', filter.storeId) : ctx.repo.invoices.all(),
    ctx.repo.payments.all(),
    ctx.repo.users.all(),
    ctx.repo.products.all(),
  ]);
  const usersById = new Map(users.map((u) => [u.id, u]));
  const productsById = new Map(products.map((p) => [p.id, p]));
  const now = ctx.now();
  const isAdmin = ctx.actor.role === 'admin';
  // Los pagos de cada factura, con el nombre de quién lo registró (los de antes no lo traían).
  const porFactura = new Map<string, Payment[]>();
  for (const p of payments) {
    if (!p.invoiceId) continue;
    const named = p.recordedByName ? p : { ...p, recordedByName: usersById.get(p.recordedBy)?.name ?? '—' };
    porFactura.set(p.invoiceId, [...(porFactura.get(p.invoiceId) ?? []), named]);
  }
  const pagosDe = (id: string) => {
    const lista = (porFactura.get(id) ?? []).sort((a, b) => b.at.localeCompare(a.at) || (b.recordedAt ?? '').localeCompare(a.recordedAt ?? ''));
    return { payments: lista.filter(pagoVigente), pagosAnulados: lista.filter((p) => !pagoVigente(p)) };
  };
  return all
    .filter((i) => storesById.has(i.storeId))
    .filter((i) => !filter?.open || invoiceBalance(i) > 0)
    .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt))
    .map((i) => ({
      ...i,
      lines: isAdmin ? i.lines : i.lines.map((l) => ({ ...l, cost: 0, lots: [] })),
      qtyTexts: i.lines.map((l) => {
        const p = productsById.get(l.productId);
        return p ? packQtyText(p, l.pack, l.packQty) : String(l.qty);
      }),
      storeName: storesById.get(i.storeId)?.name ?? '—',
      clase: claseDe(storesById.get(i.storeId)),
      sellerName: i.sellerId ? (usersById.get(i.sellerId)?.name ?? '—') : 'Venta directa',
      balance: invoiceBalance(i),
      overdue: isInvoiceOverdue(i, now),
      bucket: agingBucket(i.issuedAt, now),
      daysOld: daysBetween(i.issuedAt, now),
      ...pagosDe(i.id),
      estado: estadoDePago(i, now),
      vence: venceEl(i),
      diasVencida: diasVencida(i, now),
    }));
}

export async function getInvoice(ctx: Ctx, invoiceId: string): Promise<InvoiceView> {
  const inv = await ctx.repo.invoices.get(invoiceId);
  if (!inv) throw new NotFoundError('la factura');
  const found = (await listInvoices(ctx, { storeId: inv.storeId })).find((i) => i.id === invoiceId);
  if (!found) throw new NotFoundError('la factura');
  return found;
}

export interface InvoiceDocument {
  invoice: InvoiceView;
  store: Pick<Store, 'name' | 'address' | 'city' | 'state' | 'zip' | 'marketId' | 'managerName' | 'phone' | 'email' | 'taxId' | 'resaleCert' | 'clase'>;
  companyName: string;
  warehouseName: string;
  lines: { name: string; qtyText: string; unitPrice: number; priceText: string; amount: number }[];
  /** «Pagada en efectivo», «A cuenta: vence el 20 nov 2026»… */
  paymentText: string;
  terms: string;
}

/** Lo que va en la factura o recibo en PDF. */
export async function invoiceDocument(ctx: Ctx, invoiceId: string): Promise<InvoiceDocument> {
  const invoice = await getInvoice(ctx, invoiceId);
  const [store, settings, products] = await Promise.all([ctx.repo.stores.get(invoice.storeId), getSettings(ctx), ctx.repo.products.all()]);
  if (!store) throw new NotFoundError('el local');
  const byId = new Map(products.map((p) => [p.id, p]));
  const lines = invoice.lines.map((l) => {
    const p = byId.get(l.productId);
    const qtyText = p ? packQtyText(p, l.pack, l.packQty) : `${l.packQty}`;
    const per = l.pack === 'caja' ? 'caja' : p ? unitNames(p.unitName).one : 'unidad';
    return { name: l.name, qtyText, unitPrice: l.unitPrice, priceText: `${fmtMoney(l.unitPrice)} por ${per}`, amount: l.amount };
  });
  const last = invoice.payments[0];
  const paymentText =
    invoice.estado === 'anulada'
      ? 'ANULADA'
      : invoice.estado === 'pagada'
        ? `PAGADA${last ? ` · ${PAYMENT_METHOD_LABEL[last.method].toLowerCase()}` : ''}`
        : invoice.estado === 'parcial'
          ? `Pago parcial: pagó ${fmtMoney(invoice.paid)}, debe ${fmtMoney(invoice.balance)} · paga el ${fmtDate(invoice.vence)}`
          : invoice.estado === 'vencida'
            ? `VENCIDA el ${fmtDate(invoice.vence)}: debe ${fmtMoney(invoice.balance)}`
            : `Pendiente de pago: debe ${fmtMoney(invoice.balance)} · paga el ${fmtDate(invoice.vence)}`;
  return {
    invoice,
    store: { name: store.name, address: store.address, city: store.city, state: store.state, zip: store.zip, marketId: store.marketId, managerName: store.managerName, phone: store.phone, email: store.email, taxId: store.taxId, resaleCert: store.resaleCert, clase: store.clase },
    companyName: settings.companyName,
    warehouseName: settings.warehouseName,
    lines,
    paymentText,
    // «De contado» no va con una venta que todavía se debe (Ronda 8).
    terms: debe(invoice.estado) && store.saleMode === 'firme' && (store.creditDays ?? 0) <= 0 ? 'En firme · pendiente de pago' : creditText(store),
  };
}

/** El precio de una línea con el precio fijado al preparar la entrega (mismas reglas que una lista). */
function precioFijado(fijo: NonNullable<DeliveryItem['precio']>, pack: SalePack, packQty: number): { unit: number; box: number; price: number } {
  const porVolumen = pack === 'caja' && fijo.volume && fijo.volume.box > 0 && fijo.volume.minBoxes > 0 && packQty >= fijo.volume.minBoxes;
  const box = porVolumen ? fijo.volume!.box : fijo.box;
  return { unit: fijo.unit, box, price: pack === 'caja' ? box : fijo.unit };
}
