// Compra: el servidor vuelve a calcular todo en centavos con el precio vigente, comprueba
// disponibilidad, edad mínima y destino, y guarda el pedido con una clave de idempotencia (reintentar o
// hacer doble clic devuelve el mismo pedido). «Pagado» solo lo marca una confirmación auténtica del
// proveedor: el webhook firmado del entorno de prueba o la transacción confirmada en Odoo.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { ageOn, type CheckoutData, checkoutSchema, type FieldErrors, validate } from '@/lib/forms';
import type { Lang } from '@/lib/i18n';
import { href } from '@/lib/paths';
import { formatUSD } from '@/lib/products';
import { readCart } from './cart';
import { config, paymentAvailable, sandboxEnabled } from './config';
import { db, logSync, nowIso, tx } from './db';
import { createSaleOrder, portalPaymentUrl, saleOrderPayment } from './odoo';
import { deliverPending, enqueue } from './outbox';
import { allProducts, pricingStatus } from './products';
import { rpc, serverSettings } from './remote';
import { newRef } from './requests';

export type OrderStatus = 'pending_payment' | 'payment_failed' | 'paid' | 'cancelled';
/** Estado que el equipo le da al pedido en la app de gestión (pedidos «por confirmar», sin pago en línea). */
export type TeamStatus = 'nuevo' | 'en_curso' | 'resuelto' | 'descartado';
export type OrderPaymentProvider = 'sandbox' | 'odoo' | 'manual';

export interface OrderLine {
  sku: string;
  name: string;
  presentation: string;
  qty: number;
  unitCents: number;
  lineCents: number;
}

export interface Order {
  ref: string;
  env: 'test' | 'live';
  status: OrderStatus;
  lang: Lang;
  customer: { name: string; email: string; phone: string };
  shipping: { line1: string; line2: string; city: string; state: string; zip: string; country: 'US' };
  lines: OrderLine[];
  units: number;
  subtotalCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  currency: 'USD';
  paymentProvider: OrderPaymentProvider;
  paymentAttempts: number;
  syncStatus: string;
  createdAt: string;
  paidAt: string | null;
  /** Solo pedidos «por confirmar»: lo que el equipo marcó en la app (null = aún no lo ve nadie). */
  teamStatus?: TeamStatus | null;
  teamStatusAt?: string | null;
}

interface OrderRow {
  id: number;
  ref: string;
  idempotency_key: string;
  cart_id: string | null;
  env: 'test' | 'live';
  status: OrderStatus;
  lang: Lang;
  customer: string;
  shipping: string;
  lines: string;
  units: number;
  subtotal_cents: number;
  shipping_cents: number;
  tax_cents: number;
  total_cents: number;
  currency: 'USD';
  payment_provider: OrderPaymentProvider;
  payment_session: string | null;
  payment_attempts: number;
  access_hash: string;
  odoo_order_id: number | null;
  sync_status: string;
  created_at: string;
  paid_at: string | null;
}

function toOrder(r: OrderRow): Order {
  return {
    ref: r.ref, env: r.env, status: r.status, lang: r.lang, customer: JSON.parse(r.customer), shipping: JSON.parse(r.shipping),
    lines: JSON.parse(r.lines), units: r.units, subtotalCents: r.subtotal_cents, shippingCents: r.shipping_cents, taxCents: r.tax_cents,
    totalCents: r.total_cents, currency: r.currency, paymentProvider: r.payment_provider, paymentAttempts: r.payment_attempts,
    syncStatus: r.sync_status, createdAt: r.created_at, paidAt: r.paid_at,
  };
}

const rowByRef = (ref: string) => db().prepare('SELECT * FROM orders WHERE ref = ?').get(ref) as OrderRow | undefined;

export const orderCookie = (ref: string) => `tnc_ord_${ref.replace(/[^A-Z0-9-]/gi, '')}`;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

interface RemoteOrder {
  ref: string;
  lang: Lang;
  customer: Order['customer'];
  shipping: Omit<Order['shipping'], 'country'> & { country?: 'US' };
  lines: OrderLine[];
  units: number;
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  createdAt: string;
  test: boolean;
  teamStatus: TeamStatus | null;
  teamStatusAt: string | null;
}

function fromRemote(o: RemoteOrder): Order {
  return {
    ref: o.ref, env: o.test ? 'test' : 'live', status: o.teamStatus === 'descartado' ? 'cancelled' : 'pending_payment', lang: o.lang,
    customer: o.customer, shipping: { ...o.shipping, line2: o.shipping.line2 ?? '', country: 'US' }, lines: o.lines, units: o.units,
    subtotalCents: o.subtotalCents, shippingCents: o.shippingCents, taxCents: 0, totalCents: o.totalCents, currency: 'USD',
    paymentProvider: 'manual', paymentAttempts: 0, syncStatus: 'synced', createdAt: o.createdAt, paidAt: null,
    teamStatus: o.teamStatus ?? 'nuevo', teamStatusAt: o.teamStatusAt,
  };
}

/** ¿Este enlace o cookie abre este pedido? (Nadie ve pedidos ajenos adivinando la referencia.) */
export async function canView(ref: string, token: string | null | undefined): Promise<Order | null> {
  if (config.backend === 'supabase') {
    if (!token || !ref) return null;
    // El servidor guarda solo el SHA-256 de cada acceso y compara él mismo.
    const o = await rpc<RemoteOrder | null>('tabaco_web_pedido_ver', { p_ref: ref.trim().toUpperCase(), p_token: token });
    return o ? fromRemote(o) : null;
  }
  return canViewLocal(ref, token);
}

function canViewLocal(ref: string, token: string | null | undefined): Order | null {
  const r = rowByRef(ref);
  if (!r || !token) return null;
  const a = Buffer.from(sha(token), 'hex');
  const b = Buffer.from(r.access_hash, 'hex');
  if (a.length === b.length && timingSafeEqual(a, b)) return toOrder(r);
  const l = lookupToken(r.ref);
  return l && token.length === l.length && timingSafeEqual(Buffer.from(token), Buffer.from(l)) ? toOrder(r) : null;
}

/** Enlace de acceso que se entrega tras comprobar referencia + correo (firmado; no se guarda). */
function lookupToken(ref: string): string | null {
  if (!config.orderLinkSecret) return null;
  return `L${createHmac('sha256', config.orderLinkSecret).update(`order:${ref}`).digest('base64url').slice(0, 40)}`;
}

export type CheckoutError =
  | 'validation' | 'cart_empty' | 'unavailable' | 'price_changed' | 'destination' | 'underage' | 'payment_unavailable' | 'pricing_unavailable';

export type PlaceOrderResult =
  | { ok: true; ref: string; accessToken: string | null; redirectUrl: string; existed: boolean }
  | { ok: false; code: CheckoutError; errors?: FieldErrors; skus?: string[]; totalCents?: number; ref?: string };

/** Quote: precios vigentes (Odoo forzado en producción) de las líneas de la cesta. */
export async function quoteCart(cartId: string | null): Promise<{ lines: OrderLine[]; units: number; subtotalCents: number; unavailable: string[] }> {
  const cart = await readCart(cartId);
  const products = new Map((await allProducts({ forceLive: config.productSource === 'odoo' })).map((p) => [p.sku, p]));
  const lines: OrderLine[] = [];
  const unavailable: string[] = [];
  for (const l of cart.lines) {
    const p = products.get(l.sku);
    if (!p || !p.available) {
      unavailable.push(l.sku);
      continue;
    }
    lines.push({ sku: p.sku, name: p.name, presentation: p.presentation.es, qty: l.qty, unitCents: p.priceCents, lineCents: p.priceCents * l.qty });
  }
  return { lines, units: lines.reduce((a, l) => a + l.qty, 0), subtotalCents: lines.reduce((a, l) => a + l.lineCents, 0), unavailable };
}

export interface CheckoutSettings {
  allowedStates: string[];
  minAge: number;
  shippingCents: number;
  /** ¿Se pueden confirmar pedidos ahora? (medio de pago o pedidos «por confirmar» abiertos, y precios vigentes). */
  paymentAvailable: boolean;
  testMode: boolean;
  /** Pedido «por confirmar»: no se cobra en línea, el equipo confirma entrega y forma de pago. */
  manual: boolean;
}

/** Reglas de la compra vigentes: las del servidor del programa (el equipo las cambia allí) o las locales. */
export async function checkoutSettings(): Promise<CheckoutSettings> {
  if (config.backend === 'supabase') {
    const s = await serverSettings();
    return {
      allowedStates: s?.allowedStates ?? config.checkout.allowedStates,
      minAge: s?.minAge ?? config.checkout.minAge,
      shippingCents: s?.shippingCents ?? config.checkout.shippingCents,
      paymentAvailable: Boolean(s?.ordersOpen) && paymentAvailable(),
      testMode: false,
      manual: true,
    };
  }
  return {
    ...config.checkout,
    paymentAvailable: paymentAvailable() && pricingStatus().live,
    testMode: config.payment.provider === 'sandbox',
    manual: config.payment.provider === 'manual',
  };
}

/** Comprobaciones de entrega y edad (también las usa el paso de dirección, antes de confirmar). */
export function checkEligibility(d: CheckoutData, today = new Date(), s: Pick<CheckoutSettings, 'allowedStates' | 'minAge'> = config.checkout): FieldErrors {
  const errors: FieldErrors = {};
  if (!s.allowedStates.includes(d.state)) errors.state = 'destination';
  const age = ageOn(d.dob, today);
  if (!Number.isFinite(age) || age > 120) errors.dob = 'invalid';
  else if (age < s.minAge) errors.dob = 'underage';
  return errors;
}

type RemotePlaced = { ref?: string; lang?: Lang; existed?: boolean; test?: boolean; error?: string; errors?: FieldErrors; skus?: string[]; totalCents?: number };

/** Con el servidor del programa: el pedido queda «por confirmar» en la app de gestión (con aviso a cada administrador). */
async function placeOrderRemote(input: { cartId: string | null; idempotencyKey: string; lang: Lang; data: CheckoutData; expectedTotalCents?: number }): Promise<PlaceOrderResult> {
  if (!input.cartId) return { ok: false, code: 'cart_empty' };
  const token = randomBytes(24).toString('base64url');
  const d = input.data;
  const r = await rpc<RemotePlaced>('tabaco_web_pedido', {
    p_cesta: input.cartId,
    p_clave: input.idempotencyKey,
    p_idioma: input.lang,
    p_datos: { name: d.name, email: d.email, phone: d.phone, dob: d.dob, line1: d.line1, line2: d.line2 ?? '', city: d.city, state: d.state, zip: d.zip, ageConfirm: true },
    p_total_esperado: input.expectedTotalCents ?? null,
    p_acceso: sha(token),
  });
  if (r.error) {
    const code: CheckoutError =
      r.error === 'busy' || r.error === 'payment_unavailable' ? 'payment_unavailable'
      : r.error === 'bad_request' ? 'validation'
      : (r.error as CheckoutError);
    return { ok: false, code, ...(r.errors ? { errors: r.errors } : {}), ...(r.skus ? { skus: r.skus } : {}), ...(r.totalCents !== undefined ? { totalCents: r.totalCents } : {}) };
  }
  if (!r.ref) throw new Error('Pedido sin referencia del servidor.');
  // Un reintento con la misma clave devuelve el mismo pedido; su acceso ya está en la cookie del primer intento.
  return { ok: true, ref: r.ref, accessToken: r.existed ? null : token, redirectUrl: href(r.lang ?? input.lang, 'order', r.ref), existed: Boolean(r.existed) };
}

export async function placeOrder(input: { cartId: string | null; idempotencyKey: string; lang: Lang; data: unknown; expectedTotalCents?: number }): Promise<PlaceOrderResult> {
  if (config.backend === 'supabase') {
    const v = validate(checkoutSchema, input.data);
    if (!v.ok) return { ok: false, code: 'validation', errors: v.errors };
    const s = await checkoutSettings();
    const elig = checkEligibility(v.data, new Date(), s);
    if (elig.state) return { ok: false, code: 'destination', errors: elig };
    if (elig.dob) return { ok: false, code: elig.dob === 'underage' ? 'underage' : 'validation', errors: elig };
    if (!s.paymentAvailable) return { ok: false, code: 'payment_unavailable' };
    return placeOrderRemote({ ...input, data: v.data });
  }
  // Mismo intento (reintento o doble clic): el mismo pedido.
  const prev = db().prepare('SELECT * FROM orders WHERE idempotency_key = ?').get(input.idempotencyKey) as OrderRow | undefined;
  if (prev) return resumePayment(prev, null, true);

  const v = validate(checkoutSchema, input.data);
  if (!v.ok) return { ok: false, code: 'validation', errors: v.errors };
  const elig = checkEligibility(v.data);
  if (elig.state) return { ok: false, code: 'destination', errors: elig };
  if (elig.dob) return { ok: false, code: elig.dob === 'underage' ? 'underage' : 'validation', errors: elig };
  if (!paymentAvailable()) return { ok: false, code: 'payment_unavailable' };

  const q = await quoteCart(input.cartId);
  if (config.productSource === 'odoo' && !pricingStatus().live) return { ok: false, code: 'pricing_unavailable' };
  if (q.unavailable.length) return { ok: false, code: 'unavailable', skus: q.unavailable };
  if (!q.lines.length) return { ok: false, code: 'cart_empty' };
  const shippingCents = config.checkout.shippingCents;
  const totalCents = q.subtotalCents + shippingCents;
  if (input.expectedTotalCents !== undefined && input.expectedTotalCents !== totalCents) return { ok: false, code: 'price_changed', totalCents };

  const provider = config.payment.provider as OrderPaymentProvider;
  const env: Order['env'] = provider === 'sandbox' ? 'test' : 'live';
  const token = randomBytes(24).toString('base64url');
  const ref = newRef(env === 'test' ? 'TEST' : 'TNC');
  const at = nowIso();
  const d = v.data;
  const inserted = tx(() =>
    db()
      .prepare(`INSERT INTO orders (ref, idempotency_key, cart_id, env, status, lang, customer, shipping, lines, units, subtotal_cents, shipping_cents,
        tax_cents, total_cents, currency, payment_provider, access_hash, sync_status, created_at, updated_at)
        VALUES (?, ?, ?, ?, 'pending_payment', ?, ?, ?, ?, ?, ?, ?, 0, ?, 'USD', ?, ?, ?, ?, ?) ON CONFLICT(idempotency_key) DO NOTHING`)
      .run(
        ref, input.idempotencyKey, input.cartId, env, input.lang,
        JSON.stringify({ name: d.name, email: d.email, phone: d.phone }),
        JSON.stringify({ line1: d.line1, line2: d.line2, city: d.city, state: d.state, zip: d.zip, country: 'US' }),
        JSON.stringify(q.lines), q.units, q.subtotalCents, shippingCents, totalCents, provider, sha(token),
        provider === 'odoo' ? 'pending' : 'not_required', at, at,
      ).changes,
  );
  const row = db().prepare('SELECT * FROM orders WHERE idempotency_key = ?').get(input.idempotencyKey) as unknown as OrderRow;
  if (!inserted) return resumePayment(row, null, true);
  logSync('payment', 'order/create', ref, true, `${formatUSD(totalCents)} · ${env}`);
  return resumePayment(row, token, false);
}

/** Abre (o reabre) el pago del pedido con el proveedor configurado. */
async function resumePayment(r: OrderRow, token: string | null, existed: boolean): Promise<PlaceOrderResult> {
  const orderUrl = href(r.lang, 'order', r.ref);
  if (r.status === 'paid' || r.status === 'cancelled') return { ok: true, ref: r.ref, accessToken: token, redirectUrl: orderUrl, existed };
  if (r.payment_provider === 'manual') {
    if (!existed) notifyManualOrder(r);
    return { ok: true, ref: r.ref, accessToken: token, redirectUrl: orderUrl, existed };
  }
  if (existed && r.payment_session && r.status === 'pending_payment') {
    return { ok: true, ref: r.ref, accessToken: token, redirectUrl: r.payment_provider === 'sandbox' ? href(r.lang, 'sandboxPay', r.payment_session) : orderUrl, existed };
  }
  try {
    const url = await startPayment(r);
    return { ok: true, ref: r.ref, accessToken: token, redirectUrl: url, existed };
  } catch (e) {
    logSync(r.payment_provider === 'odoo' ? 'odoo' : 'payment', 'payment/start', r.ref, false, (e as Error).message);
    db().prepare("UPDATE orders SET sync_status = CASE WHEN payment_provider = 'odoo' THEN 'failed' ELSE sync_status END, updated_at = ? WHERE ref = ?").run(nowIso(), r.ref);
    return { ok: false, code: 'payment_unavailable', ref: r.ref };
  }
}

// Cada intento abre una sesión nueva; un pedido rechazado vuelve a «pendiente de pago» (la sesión anterior
// queda cerrada: su página ya no ofrece pagar y sus eventos de rechazo no cambian el estado).
const REOPEN_PAYMENT =
  "UPDATE orders SET payment_session = ?, payment_attempts = payment_attempts + 1, status = CASE WHEN status = 'payment_failed' THEN 'pending_payment' ELSE status END, updated_at = ? WHERE ref = ? AND status IN ('pending_payment', 'payment_failed')";

async function startPayment(r: OrderRow): Promise<string> {
  if (r.payment_provider === 'sandbox') {
    if (!sandboxEnabled()) throw new Error('Pago de prueba deshabilitado.');
    const session = `ps_${randomBytes(12).toString('base64url')}`;
    db().prepare(REOPEN_PAYMENT).run(session, nowIso(), r.ref);
    return href(r.lang, 'sandboxPay', session);
  }
  // Odoo: el pedido de venta (una sola vez por referencia) y su enlace de pago en el portal.
  const o = toOrder(r);
  let soId = r.odoo_order_id;
  if (!soId) {
    const so = await createSaleOrder({
      ref: r.ref,
      partner: { name: o.customer.name, email: o.customer.email, phone: o.customer.phone, street: o.shipping.line1, street2: o.shipping.line2, city: o.shipping.city, stateCode: o.shipping.state, zip: o.shipping.zip },
      lines: o.lines.map((l) => ({ sku: l.sku, qty: l.qty })),
    });
    soId = so.id;
    db().prepare("UPDATE orders SET odoo_order_id = ?, sync_status = 'synced', updated_at = ? WHERE ref = ?").run(soId, nowIso(), r.ref);
  }
  const url = await portalPaymentUrl(soId);
  db().prepare(REOPEN_PAYMENT).run(`odoo:${soId}`, nowIso(), r.ref);
  return url;
}

/** Pedido «por confirmar» en modo local: aviso al canal comercial (en el servidor lo hace la app). */
function notifyManualOrder(r: OrderRow): void {
  const o = toOrder(r);
  const head = o.env === 'test' ? '[PRUEBA] ' : '';
  const summary = o.lines.map((l) => `${l.qty} × ${l.sku} ${l.name} — ${formatUSD(l.lineCents)}`).join('\n');
  enqueue({
    dedupeKey: `order:${o.ref}:manual:sales`, channel: 'email', orderRef: o.ref, to: config.mail.salesInbox,
    subject: `${head}Pedido por confirmar ${o.ref} · ${formatUSD(o.totalCents)}`,
    body: `${head}Pedido ${o.ref} por confirmar (no se cobró nada en línea).\n\n${summary}\n\nTotal: ${formatUSD(o.totalCents)}\nCliente: ${o.customer.name} <${o.customer.email}> ${o.customer.phone}\nEntrega: ${o.shipping.line1}, ${o.shipping.city}, ${o.shipping.state} ${o.shipping.zip}\n`,
  });
  void deliverPending({ orderRef: o.ref });
}

/** Reintento de pago desde la página del pedido (mismo pedido, nueva sesión de pago). */
export async function retryPayment(ref: string, token: string | null): Promise<PlaceOrderResult> {
  const o = await canView(ref, token);
  if (!o) return { ok: false, code: 'validation' };
  // Pedido «por confirmar»: no hay pago en línea que reabrir.
  if (o.paymentProvider === 'manual') return { ok: true, ref: o.ref, accessToken: null, redirectUrl: href(o.lang, 'order', o.ref), existed: true };
  const r = rowByRef(ref)!;
  if (r.status === 'paid') return { ok: true, ref, accessToken: null, redirectUrl: href(r.lang, 'order', ref), existed: true };
  if (!paymentAvailable()) return { ok: false, code: 'payment_unavailable', ref };
  try {
    return { ok: true, ref, accessToken: null, redirectUrl: await startPayment(r), existed: true };
  } catch (e) {
    logSync('payment', 'payment/retry', ref, false, (e as Error).message);
    return { ok: false, code: 'payment_unavailable', ref };
  }
}

function markPaid(r: OrderRow, providerNote: string): void {
  tx(() => {
    const changed = db().prepare("UPDATE orders SET status = 'paid', paid_at = ?, updated_at = ? WHERE ref = ? AND status != 'paid'").run(nowIso(), nowIso(), r.ref).changes;
    if (!changed) return;
    // Lo comprado sale de la cesta (lo que se añadió después, se queda).
    if (r.cart_id)
      for (const l of JSON.parse(r.lines) as OrderLine[]) {
        db().prepare('DELETE FROM cart_lines WHERE cart_id = ? AND sku = ? AND qty <= ?').run(r.cart_id, l.sku, l.qty);
        db().prepare('UPDATE cart_lines SET qty = qty - ? WHERE cart_id = ? AND sku = ?').run(l.qty, r.cart_id, l.sku);
      }
  });
  const o = toOrder(rowByRef(r.ref)!);
  const summary = o.lines.map((l) => `${l.qty} × ${l.sku} ${l.name} — ${formatUSD(l.lineCents)}`).join('\n');
  const head = o.env === 'test' ? '[PRUEBA] ' : '';
  enqueue({
    dedupeKey: `order:${o.ref}:paid:sales`, channel: 'email', orderRef: o.ref, to: config.mail.salesInbox,
    subject: `${head}Pedido ${o.ref} pagado · ${formatUSD(o.totalCents)}`,
    body: `${head}Pedido ${o.ref} pagado (${providerNote}).\n\n${summary}\n\nTotal: ${formatUSD(o.totalCents)}\nCliente: ${o.customer.name} <${o.customer.email}>\nEntrega: ${o.shipping.line1}, ${o.shipping.city}, ${o.shipping.state} ${o.shipping.zip}\n`,
  });
  enqueue({
    dedupeKey: `order:${o.ref}:paid:customer`, channel: 'email', orderRef: o.ref, to: o.customer.email,
    subject: `${head}${o.lang === 'en' ? 'Order' : 'Pedido'} ${o.ref}`,
    body: `${head}${o.lang === 'en' ? 'We received the payment for your order' : 'Recibimos el pago de tu pedido'} ${o.ref}.\n\n${summary}\n\nTotal: ${formatUSD(o.totalCents)}\n`,
  });
  void deliverPending({ orderRef: o.ref });
}

// ——— Entorno de pago de prueba (sandbox), claramente separado de producción ———

export interface SandboxEvent {
  id: string;
  type: 'payment.succeeded' | 'payment.failed';
  session: string;
  orderRef: string;
  amountCents: number;
  createdAt: string;
}

export function signSandbox(raw: string): string {
  return createHmac('sha256', config.payment.sandboxSecret).update(raw).digest('hex');
}

/** Webhook del entorno de prueba: firma HMAC obligatoria, eventos idempotentes por id. */
export function handleSandboxWebhook(raw: string, signature: string | null): { status: number; body: Record<string, unknown> } {
  if (!sandboxEnabled()) return { status: 404, body: { error: 'disabled' } };
  const expected = Buffer.from(signSandbox(raw), 'hex');
  const got = Buffer.from(signature ?? '', 'hex');
  if (got.length !== expected.length || !timingSafeEqual(got, expected)) return { status: 401, body: { error: 'bad_signature' } };
  let ev: SandboxEvent;
  try {
    ev = JSON.parse(raw) as SandboxEvent;
  } catch {
    return { status: 400, body: { error: 'bad_json' } };
  }
  const r = rowByRef(ev.orderRef);
  if (!r || r.payment_provider !== 'sandbox') return { status: 404, body: { error: 'order_not_found' } };
  const ins = db()
    .prepare('INSERT INTO payment_events (provider, event_id, order_ref, type, payload, received_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(provider, event_id) DO NOTHING')
    .run('sandbox', ev.id, ev.orderRef, ev.type, raw, nowIso()).changes;
  if (!ins) return { status: 200, body: { duplicate: true, status: r.status } };
  if (ev.type === 'payment.succeeded') {
    if (ev.amountCents !== r.total_cents) {
      logSync('payment', 'sandbox/amount_mismatch', r.ref, false, `${ev.amountCents} != ${r.total_cents}`);
      return { status: 200, body: { error: 'amount_mismatch', status: r.status } };
    }
    markPaid(r, 'pago de prueba');
  } else if (ev.type === 'payment.failed' && r.status === 'pending_payment' && ev.session === r.payment_session) {
    db().prepare("UPDATE orders SET status = 'payment_failed', updated_at = ? WHERE ref = ? AND status = 'pending_payment'").run(nowIso(), r.ref);
  }
  return { status: 200, body: { status: rowByRef(r.ref)!.status } };
}

export function sandboxSession(session: string): Order | null {
  const r = db().prepare("SELECT * FROM orders WHERE payment_session = ? AND payment_provider = 'sandbox'").get(session) as OrderRow | undefined;
  return r ? toOrder(r) : null;
}

/** Lo que haría la pasarela de prueba al aprobar o rechazar: emite el evento firmado al webhook. */
export function simulateSandboxPayment(session: string, outcome: 'approve' | 'decline'): { ok: boolean; ref?: string; lang?: Lang } {
  const r = db().prepare("SELECT * FROM orders WHERE payment_session = ? AND payment_provider = 'sandbox'").get(session) as OrderRow | undefined;
  if (!r || !sandboxEnabled()) return { ok: false };
  // Sesión ya cerrada (pagada, rechazada o reemplazada por un reintento): no emite nada, vuelve al pedido.
  if (r.status !== 'pending_payment') return { ok: true, ref: r.ref, lang: r.lang };
  const ev: SandboxEvent = {
    id: `evt_${randomBytes(10).toString('hex')}`,
    type: outcome === 'approve' ? 'payment.succeeded' : 'payment.failed',
    session,
    orderRef: r.ref,
    amountCents: r.total_cents,
    createdAt: nowIso(),
  };
  const raw = JSON.stringify(ev);
  const res = handleSandboxWebhook(raw, signSandbox(raw));
  return { ok: res.status === 200, ref: r.ref, lang: r.lang };
}

/** Con Odoo: consulta en el ERP si el pago se confirmó (o falló). Nunca por el solo hecho de volver. */
export async function refreshOdooPayment(ref: string): Promise<void> {
  const r = rowByRef(ref);
  if (!r || r.payment_provider !== 'odoo' || !r.odoo_order_id || r.status === 'paid') return;
  try {
    const p = await saleOrderPayment(r.odoo_order_id);
    if (p.paid) markPaid(r, 'transacción confirmada en Odoo');
    else if (p.failed) db().prepare("UPDATE orders SET status = 'payment_failed', updated_at = ? WHERE ref = ? AND status = 'pending_payment'").run(nowIso(), ref);
    logSync('odoo', 'sale.order/payment', ref, true, p.state);
  } catch (e) {
    logSync('odoo', 'sale.order/payment', ref, false, (e as Error).message);
  }
}

/** «Mis pedidos» sin cuenta: referencia + correo del pedido. Devuelve un enlace de acceso nuevo. */
export async function lookupOrder(ref: string, email: string): Promise<{ ref: string; token: string; lang: Lang } | null> {
  if (config.backend === 'supabase') {
    const cleanRef = ref.trim().toUpperCase();
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[A-Z]{3,5}-[A-Z0-9]{4,12}$/.test(cleanRef) || !cleanEmail.includes('@')) return null;
    const token = randomBytes(24).toString('base64url');
    const r = await rpc<{ ref: string; lang: Lang } | null>('tabaco_web_pedido_buscar', { p_ref: cleanRef, p_correo: cleanEmail, p_acceso: sha(token) });
    return r ? { ref: r.ref, token, lang: r.lang } : null;
  }
  const r = rowByRef(ref.trim().toUpperCase());
  if (!r) return null;
  const c = JSON.parse(r.customer) as { email: string };
  if (c.email.trim().toLowerCase() !== email.trim().toLowerCase()) return null;
  const token = lookupToken(r.ref);
  return token ? { ref: r.ref, token, lang: r.lang } : null;
}

export function getOrderForTests(ref: string): Order | null {
  const r = rowByRef(ref);
  return r ? toOrder(r) : null;
}
