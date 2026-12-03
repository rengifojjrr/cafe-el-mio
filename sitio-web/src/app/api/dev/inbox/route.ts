// Bandeja local de avisos (solo desarrollo y pruebas): lo que el sitio «envió» con MAIL_TRANSPORT=local-inbox,
// el estado de la cola, las solicitudes y los pedidos guardados.
import { config } from '@/server/config';
import { db } from '@/server/db';
import { json } from '@/server/http';
import { outboxSummary, readLocalInbox } from '@/server/outbox';

export async function GET() {
  if (!config.devTools) return json({ error: 'not_found' }, 404);
  return json({
    inbox: readLocalInbox(),
    outbox: db().prepare('SELECT id, dedupe_key, channel, request_ref, order_ref, status, attempts, last_error, sent_at FROM outbox ORDER BY id DESC LIMIT 200').all(),
    requests: db().prepare('SELECT ref, kind, sku, status, payload, created_at, notified_at FROM requests ORDER BY id DESC LIMIT 200').all(),
    orders: db()
      .prepare('SELECT ref, idempotency_key, env, status, units, subtotal_cents, total_cents, payment_provider, payment_attempts, lines, created_at, paid_at FROM orders ORDER BY id DESC LIMIT 200')
      .all(),
    paymentEvents: db().prepare('SELECT provider, event_id, order_ref, type, received_at FROM payment_events ORDER BY id DESC LIMIT 200').all(),
    summary: outboxSummary(),
  });
}
