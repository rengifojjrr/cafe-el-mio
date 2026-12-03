// Estado de las integraciones (sin secretos): para el arranque y la monitorización.
import { config, odooConfigured, paymentAvailable } from '@/server/config';
import { db } from '@/server/db';
import { json } from '@/server/http';
import { outboxSummary } from '@/server/outbox';
import { allProducts, pricingStatus } from '@/server/products';
import { serverSettings } from '@/server/remote';

export async function GET() {
  if (config.backend === 'supabase') {
    const s = await serverSettings();
    const products = (await allProducts()).filter((p) => p.available).length;
    return json(
      {
        ok: Boolean(s),
        backend: 'supabase',
        server: { reachable: Boolean(s), ordersOpen: s?.ordersOpen ?? false, allowedStates: s?.allowedStates ?? [] },
        products,
        payment: { provider: config.payment.provider, available: paymentAvailable() && Boolean(s?.ordersOpen), testMode: false },
      },
      s ? 200 : 503,
    );
  }
  const products = (db().prepare('SELECT COUNT(*) AS n FROM products').get() as { n: number }).n;
  return json({
    ok: true,
    backend: 'sqlite',
    products,
    pricing: pricingStatus(),
    odoo: { configured: odooConfigured() },
    payment: { provider: config.payment.provider, available: paymentAvailable(), testMode: config.payment.provider === 'sandbox' },
    mail: { transport: config.mail.transport, channels: config.salesChannels },
    outbox: outboxSummary(),
  });
}
