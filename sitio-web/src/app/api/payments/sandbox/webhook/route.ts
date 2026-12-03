// Webhook del pago de prueba (firma HMAC en «X-Sandbox-Signature»). Solo existe con el entorno de
// prueba habilitado; en producción responde 404.
import { json } from '@/server/http';
import { handleSandboxWebhook } from '@/server/orders';

export async function POST(req: Request) {
  const raw = await req.text();
  const r = handleSandboxWebhook(raw, req.headers.get('x-sandbox-signature'));
  return json(r.body, r.status);
}
