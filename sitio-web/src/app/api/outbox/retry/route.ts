// Reintento de los avisos pendientes. En producción exige ADMIN_TOKEN (cabecera Authorization: Bearer);
// sirve también para un cron externo. En local se puede llamar sin token.
import { config } from '@/server/config';
import { json } from '@/server/http';
import { deliverPending, outboxSummary } from '@/server/outbox';

export async function POST(req: Request) {
  // Con el servidor del programa no hay bandeja de avisos en el sitio: los avisos los da la app.
  if (config.backend === 'supabase') return json({ error: 'not_found' }, 404);
  const auth = req.headers.get('authorization') ?? '';
  const ok = config.adminToken ? auth === `Bearer ${config.adminToken}` : config.devTools;
  if (!ok) return json({ error: 'unauthorized' }, 401);
  const report = await deliverPending({ force: true });
  return json({ ...report, summary: outboxSummary() });
}
