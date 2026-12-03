// Pruebas de contrato del conector Odoo (API JSON-2 de Odoo 19) contra un servidor simulado: rutas,
// cabeceras, cuerpos, errores e idempotencia. No usa la instancia real ni credenciales.
import { beforeAll, describe, expect, it } from 'vitest';

process.env.ODOO_URL = 'https://odoo.test';
process.env.ODOO_API_KEY = 'clave-de-prueba';
process.env.ODOO_DB = 'tnc';

type Call = { url: string; headers: Record<string, string>; body: Record<string, unknown> };
const calls: Call[] = [];
const orders = new Map<string, number>();
let failNext: number | null = null;

async function fakeOdoo(url: string, init?: RequestInit): Promise<Response> {
  const headers = Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]));
  const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
  calls.push({ url, headers, body });
  if (failNext) {
    const s = failNext;
    failNext = null;
    return new Response(JSON.stringify({ name: 'werkzeug.exceptions.InternalServerError', message: 'boom' }), { status: s });
  }
  if (headers.authorization !== 'bearer clave-de-prueba') return new Response(JSON.stringify({ name: 'AccessDenied', message: 'Invalid apikey' }), { status: 401 });
  const m = /\/json\/2\/([\w.]+)\/(\w+)$/.exec(url);
  const [model, method] = [m?.[1], m?.[2]];
  const ok = (v: unknown) => new Response(JSON.stringify(v), { status: 200, headers: { 'Content-Type': 'application/json' } });
  if (model === 'product.product' && method === 'search_read')
    return ok((body.domain as [string, string, string[]][])[0]![2].map((sku, i) => ({ id: 100 + i, default_code: sku, lst_price: sku === 'CIG-067' ? 52 : 40, active: true, sale_ok: sku !== 'CIG-001' })));
  if (model === 'sale.order' && method === 'search_read') {
    const ref = (body.domain as [string, string, string][])[0]![2];
    return ok(orders.has(ref) ? [{ id: orders.get(ref) }] : []);
  }
  if (model === 'res.partner' && method === 'search_read') return ok([]);
  if (model === 'res.country' && method === 'search_read') return ok([{ id: 233 }]);
  if (model === 'res.country.state' && method === 'search_read') return ok([{ id: 10 }]);
  if (model === 'res.partner' && method === 'create') return ok([7]);
  if (model === 'sale.order' && method === 'create') {
    const vals = (body.vals_list as Record<string, unknown>[])[0]!;
    orders.set(vals.client_order_ref as string, 900 + orders.size);
    return ok([orders.get(vals.client_order_ref as string)]);
  }
  if (model === 'sale.order' && method === 'get_portal_url') return ok('/my/orders/900?access_token=abc');
  if (model === 'sale.order' && method === 'read') return ok([{ id: 900, state: 'sale', amount_total: 80, transaction_ids: [1] }]);
  if (model === 'payment.transaction' && method === 'read') return ok([{ state: 'done', amount: 80 }]);
  if (model === 'crm.lead' && method === 'search_read') return ok([]);
  if (model === 'crm.lead' && method === 'create') return ok([55]);
  return new Response(JSON.stringify({ name: 'NotFound', message: `${model}.${method}` }), { status: 404 });
}

let odoo: typeof import('@/server/odoo');
beforeAll(async () => {
  odoo = await import('@/server/odoo');
  odoo.setOdooFetch(fakeOdoo as typeof fetch);
});

describe('conector Odoo (JSON-2)', () => {
  it('llama a /json/2/<modelo>/<método> con la clave como bearer y la base en X-Odoo-Database', async () => {
    const rows = await odoo.fetchLiveProducts(['CIG-053', 'CIG-067']);
    expect(rows.map((r) => r.default_code)).toEqual(['CIG-053', 'CIG-067']);
    const c = calls.at(-1)!;
    expect(c.url).toBe('https://odoo.test/json/2/product.product/search_read');
    expect(c.headers.authorization).toBe('bearer clave-de-prueba');
    expect(c.headers['x-odoo-database']).toBe('tnc');
    expect(c.body.fields).toEqual(['id', 'default_code', 'lst_price', 'active', 'sale_ok']);
  });

  it('el pedido de venta se crea una sola vez por referencia del sitio', async () => {
    const input = { ref: 'TNC-ABC123', partner: { name: 'C', email: 'c@x.co', stateCode: 'FL' }, lines: [{ sku: 'CIG-053', qty: 2 }] };
    const a = await odoo.createSaleOrder(input);
    const b = await odoo.createSaleOrder(input);
    expect(a.existed).toBe(false);
    expect(b).toEqual({ id: a.id, existed: true });
    const create = calls.find((c) => c.url.endsWith('/sale.order/create'))!;
    const vals = (create.body.vals_list as Record<string, unknown>[])[0]!;
    expect(vals.client_order_ref).toBe('TNC-ABC123');
    expect(vals.order_line).toEqual([[0, 0, { product_id: 100, product_uom_qty: 2 }]]);
    expect(calls.filter((c) => c.url.endsWith('/sale.order/create'))).toHaveLength(1);
  });

  it('no crea pedidos con referencias no vendibles', async () => {
    await expect(odoo.createSaleOrder({ ref: 'TNC-NOPE01', partner: { name: 'C', email: 'c@x.co' }, lines: [{ sku: 'CIG-001', qty: 1 }] })).rejects.toThrow(/No disponibles/);
  });

  it('enlace de pago del portal y estado de pago autentico (transacción done)', async () => {
    process.env.ODOO_PORTAL_URL = '';
    expect(await odoo.portalPaymentUrl(900)).toBe('https://odoo.test/my/orders/900?access_token=abc');
    const p = await odoo.saleOrderPayment(900);
    expect(p.paid).toBe(true);
  });

  it('errores: 5xx es reintentable; clave inválida no', async () => {
    failNext = 503;
    const e = await odoo.fetchLiveProducts(['CIG-053']).catch((x: unknown) => x as InstanceType<typeof odoo.OdooError>);
    expect(e).toBeInstanceOf(odoo.OdooError);
    expect((e as InstanceType<typeof odoo.OdooError>).retriable).toBe(true);
    const { config } = await import('@/server/config');
    const prev = config.odoo.apiKey;
    config.odoo.apiKey = 'otra';
    const e2 = await odoo.fetchLiveProducts(['CIG-053']).catch((x: unknown) => x as InstanceType<typeof odoo.OdooError>);
    config.odoo.apiKey = prev;
    expect((e2 as InstanceType<typeof odoo.OdooError>).status).toBe(401);
    expect((e2 as InstanceType<typeof odoo.OdooError>).retriable).toBe(false);
  });

  it('oportunidad en CRM con la referencia de la solicitud', async () => {
    const id = await odoo.createLead('SOL-XYZ', { name: 'Solicitud mayorista · Tienda', email_from: 'a@b.co', description: 'texto' });
    expect(id).toBe(55);
    const c = calls.at(-1)!;
    expect(((c.body.vals_list as Record<string, unknown>[])[0]!.name as string).startsWith('[SOL-XYZ]')).toBe(true);
  });
});
