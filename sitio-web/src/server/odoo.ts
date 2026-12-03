// Conector con Odoo (versión verificada: saas~19.4+e). Usa la API externa JSON-2
// (POST /json/2/<modelo>/<método>, clave de API como «Authorization: bearer …»), disponible desde Odoo 19.
// Todo corre en el servidor: la clave nunca llega al navegador. Cada operación que escribe es
// idempotente (busca primero por la referencia del sitio) para que un reintento no duplique nada.
import { config, odooConfigured } from './config';
import { logSync } from './db';

export class OdooError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly name_: string = 'OdooError',
    /** true si tiene sentido reintentar (red caída, 5xx, tiempo agotado). */
    readonly retriable: boolean = false,
  ) {
    super(message);
  }
}

type Fetch = typeof fetch;
let fetchImpl: Fetch = (...a) => fetch(...a);
/** Para las pruebas de contrato (servidor simulado). */
export function setOdooFetch(f: Fetch | null): void {
  fetchImpl = f ?? ((...a) => fetch(...a));
}

export async function odooCall<T>(model: string, method: string, body: Record<string, unknown>): Promise<T> {
  if (!odooConfigured()) throw new OdooError('Odoo no está configurado (ODOO_URL y ODOO_API_KEY).', 0, 'NotConfigured');
  const headers: Record<string, string> = {
    Authorization: `bearer ${config.odoo.apiKey}`,
    'Content-Type': 'application/json; charset=utf-8',
    'User-Agent': 'tnc-web/1.0',
  };
  if (config.odoo.db) headers['X-Odoo-Database'] = config.odoo.db;
  let res: Response;
  try {
    res = await fetchImpl(`${config.odoo.url}/json/2/${model}/${method}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(config.odoo.timeoutMs),
    });
  } catch (e) {
    throw new OdooError(`Sin respuesta de Odoo (${(e as Error).name}).`, 0, 'NetworkError', true);
  }
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* respuesta no JSON (proxy, página de error) */
  }
  if (!res.ok) {
    const err = (data ?? {}) as { name?: string; message?: string };
    throw new OdooError(err.message || `Odoo respondió ${res.status}.`, res.status, err.name || 'HttpError', res.status >= 500 || res.status === 429);
  }
  return data as T;
}

/** Versión del servidor (sin credenciales): GET /web/version. */
export async function odooVersion(): Promise<string> {
  const res = await fetchImpl(`${config.odoo.url}/web/version`, { signal: AbortSignal.timeout(config.odoo.timeoutMs) });
  const v = (await res.json()) as { version?: string };
  return v.version ?? 'desconocida';
}

export interface OdooProduct {
  id: number;
  default_code: string | false;
  lst_price: number;
  active: boolean;
  sale_ok: boolean;
}

/** Precio y disponibilidad vivos de las referencias (product.product por su código interno = SKU). */
export async function fetchLiveProducts(skus: string[]): Promise<OdooProduct[]> {
  const rows = await odooCall<OdooProduct[]>('product.product', 'search_read', {
    domain: [['default_code', 'in', skus]],
    fields: ['id', 'default_code', 'lst_price', 'active', 'sale_ok'],
    context: { active_test: false },
  });
  logSync('odoo', 'product.product/search_read', null, true, `${rows.length} referencias`);
  return rows;
}

export interface PartnerInput {
  name: string;
  email: string;
  phone?: string;
  street?: string;
  street2?: string;
  city?: string;
  stateCode?: string;
  zip?: string;
}

async function stateId(code: string | undefined): Promise<number | false> {
  if (!code) return false;
  const rows = await odooCall<{ id: number }[]>('res.country.state', 'search_read', {
    domain: [['code', '=', code], ['country_id.code', '=', 'US']],
    fields: ['id'],
    limit: 1,
  });
  return rows[0]?.id ?? false;
}

/** El cliente por su correo; si no existe, se crea. */
export async function findOrCreatePartner(p: PartnerInput): Promise<number> {
  const found = await odooCall<{ id: number }[]>('res.partner', 'search_read', {
    domain: [['email', '=ilike', p.email]],
    fields: ['id'],
    limit: 1,
  });
  if (found[0]) return found[0].id;
  const country = await odooCall<{ id: number }[]>('res.country', 'search_read', { domain: [['code', '=', 'US']], fields: ['id'], limit: 1 });
  const ids = await odooCall<number[]>('res.partner', 'create', {
    vals_list: [
      {
        name: p.name, email: p.email, phone: p.phone || false, street: p.street || false, street2: p.street2 || false,
        city: p.city || false, zip: p.zip || false, state_id: await stateId(p.stateCode), country_id: country[0]?.id ?? false,
      },
    ],
  });
  return ids[0]!;
}

export interface SaleOrderInput {
  ref: string;
  partner: PartnerInput;
  lines: { sku: string; qty: number }[];
}

/**
 * Crea el pedido de venta en Odoo, una sola vez por referencia del sitio (client_order_ref): si ya
 * existe, devuelve el existente. Los precios, impuestos y envío los calcula Odoo con su lista de precios.
 */
export async function createSaleOrder(o: SaleOrderInput): Promise<{ id: number; existed: boolean }> {
  const prev = await odooCall<{ id: number }[]>('sale.order', 'search_read', { domain: [['client_order_ref', '=', o.ref]], fields: ['id'], limit: 1 });
  if (prev[0]) return { id: prev[0].id, existed: true };
  const products = await fetchLiveProducts(o.lines.map((l) => l.sku));
  const bySku = new Map(products.map((p) => [p.default_code, p]));
  const missing = o.lines.filter((l) => !bySku.get(l.sku)?.active || !bySku.get(l.sku)?.sale_ok).map((l) => l.sku);
  if (missing.length) throw new OdooError(`No disponibles en Odoo: ${missing.join(', ')}`, 409, 'Unavailable');
  const partnerId = await findOrCreatePartner(o.partner);
  const ids = await odooCall<number[]>('sale.order', 'create', {
    vals_list: [
      {
        partner_id: partnerId,
        client_order_ref: o.ref,
        ...(config.odoo.websiteId ? { website_id: config.odoo.websiteId } : {}),
        order_line: o.lines.map((l) => [0, 0, { product_id: bySku.get(l.sku)!.id, product_uom_qty: l.qty }]),
      },
    ],
  });
  logSync('odoo', 'sale.order/create', o.ref, true, `id ${ids[0]}`);
  return { id: ids[0]!, existed: false };
}

/** Enlace al pedido en el portal de Odoo, donde se paga con el proveedor que la tienda tenga activo. */
export async function portalPaymentUrl(saleOrderId: number): Promise<string> {
  const url = await odooCall<string | string[]>('sale.order', 'get_portal_url', { ids: [saleOrderId] });
  const path = Array.isArray(url) ? url[0]! : url;
  return path.startsWith('http') ? path : `${config.odoo.portalUrl || config.odoo.url}${path}`;
}

/**
 * ¿Pagado? Solo con una transacción de pago confirmada («done») por el proveedor en Odoo y por el
 * importe del pedido. Volver a una URL no cambia nada: esto consulta el ERP.
 */
export async function saleOrderPayment(saleOrderId: number): Promise<{ paid: boolean; failed: boolean; amountTotal: number; state: string }> {
  const [so] = await odooCall<{ id: number; state: string; amount_total: number; transaction_ids: number[] }[]>('sale.order', 'read', {
    ids: [saleOrderId],
    fields: ['state', 'amount_total', 'transaction_ids'],
  });
  if (!so) throw new OdooError('Pedido no encontrado en Odoo.', 404, 'NotFound');
  let paid = false;
  let failed = false;
  if (so.transaction_ids.length) {
    const txs = await odooCall<{ state: string; amount: number }[]>('payment.transaction', 'read', { ids: so.transaction_ids, fields: ['state', 'amount'] });
    const done = txs.filter((t) => t.state === 'done').reduce((a, t) => a + t.amount, 0);
    paid = done + 0.005 >= so.amount_total;
    failed = !paid && txs.length > 0 && txs.every((t) => t.state === 'error' || t.state === 'cancel');
  }
  return { paid, failed, amountTotal: so.amount_total, state: so.state };
}

/** Oportunidad en el CRM para una solicitud del sitio (una sola por referencia). */
export async function createLead(ref: string, vals: { name: string; contact_name?: string; partner_name?: string; email_from: string; phone?: string; description: string }): Promise<number> {
  const prev = await odooCall<{ id: number }[]>('crm.lead', 'search_read', { domain: [['name', 'ilike', `[${ref}]`]], fields: ['id'], limit: 1 });
  if (prev[0]) return prev[0].id;
  const ids = await odooCall<number[]>('crm.lead', 'create', {
    vals_list: [{ ...vals, name: `[${ref}] ${vals.name}`, phone: vals.phone || false, type: 'opportunity' }],
  });
  return ids[0]!;
}
