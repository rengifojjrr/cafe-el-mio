// Configuración del servidor (variables de entorno; ver .env.example). Sin credenciales, el sitio
// arranca en modo local: semilla de 64 referencias, pagos de prueba y bandeja local de avisos.
const env = process.env;
const isProd = env.NODE_ENV === 'production';

function list(v: string | undefined, fallback: string[]): string[] {
  const out = (v ?? '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
  return out.length ? out : fallback;
}

/** manual: el pedido se registra «por confirmar» y el equipo confirma entrega y forma de pago (no se cobra en línea). */
export type PaymentProvider = 'sandbox' | 'manual' | 'none';
export type MailTransport = 'local-inbox' | 'smtp' | 'none';

/** Con SUPABASE_URL y la llave pública, cestas, pedidos y solicitudes viven en el servidor del programa. */
const supabaseUrl = (env.SUPABASE_URL || '').replace(/\/$/, '');
const supabaseKey = env.SUPABASE_PUBLISHABLE_KEY || '';
const backend: 'supabase' | 'sqlite' = supabaseUrl && supabaseKey ? 'supabase' : 'sqlite';

export const config = {
  isProd,
  /** sqlite: base local (desarrollo y pruebas). supabase: el servidor del programa (producción, sin llaves secretas). */
  backend,
  supabase: { url: supabaseUrl, key: supabaseKey },
  siteUrl: (env.SITE_URL || 'http://localhost:3000').replace(/\/$/, ''),
  payment: {
    provider: ((): PaymentProvider => {
      const p = env.PAYMENT_PROVIDER;
      // Con el servidor del programa no hay pasarela conectada: los pedidos quedan por confirmar (o apagados con none).
      if (backend === 'supabase') return p === 'none' ? 'none' : 'manual';
      if (p === 'sandbox' || p === 'manual' || p === 'none') return p;
      return isProd ? 'none' : 'sandbox';
    })(),
    /** El pago de prueba nunca corre en producción salvo que se active a propósito (entorno de ensayo). */
    allowSandboxInProd: env.ALLOW_SANDBOX_PAYMENTS === 'true',
    sandboxSecret: env.SANDBOX_WEBHOOK_SECRET || (isProd ? '' : 'solo-local-no-usar-en-produccion'),
  },
  mail: {
    transport: ((): MailTransport => {
      const t = env.MAIL_TRANSPORT;
      if (t === 'smtp' || t === 'local-inbox' || t === 'none') return t;
      return isProd ? 'none' : 'local-inbox';
    })(),
    smtpUrl: env.SMTP_URL || '',
    from: env.MAIL_FROM || 'Tobacco National Company <info@tobacconationalcompany.com>',
    /** A dónde llegan las solicitudes (canal comercial). */
    salesInbox: env.SALES_INBOX_EMAIL || 'info@tobacconationalcompany.com',
    localInboxDir: env.LOCAL_INBOX_DIR || 'data/inbox',
    maxAttempts: Number(env.OUTBOX_MAX_ATTEMPTS || 8),
  },
  checkout: {
    minAge: Number(env.CHECKOUT_MIN_AGE || 21),
    allowedStates: list(env.SHIP_ALLOWED_STATES, ['FL']),
    shippingCents: Number(env.SHIPPING_FLAT_CENTS || 0),
  },
  adminToken: env.ADMIN_TOKEN || '',
  /** Firma los enlaces de «consultar pedido» (referencia + correo). */
  orderLinkSecret: env.ORDER_LINK_SECRET || (isProd ? '' : 'solo-local-no-usar-en-produccion'),
  /** Rutas y controles de desarrollo (bandeja local, simular caída del correo). Nunca en producción. */
  devTools: backend === 'sqlite' && (!isProd || env.ENABLE_DEV_ROUTES === '1'),
};

export function sandboxEnabled(): boolean {
  return config.payment.provider === 'sandbox' && (!config.isProd || config.payment.allowSandboxInProd) && Boolean(config.payment.sandboxSecret);
}

/** ¿Hay un medio de pago habilitado para confirmar pedidos? */
export function paymentAvailable(): boolean {
  if (config.payment.provider === 'sandbox') return sandboxEnabled();
  return config.payment.provider === 'manual';
}
