// Simular que el correo de avisos no está disponible (prueba D). Solo desarrollo y pruebas.
// POST {down: true|false}
import { config } from '@/server/config';
import { setSetting } from '@/server/db';
import { json, readJson } from '@/server/http';
import { MAIL_DOWN_SETTING } from '@/server/outbox';

export async function POST(req: Request) {
  if (!config.devTools) return json({ error: 'not_found' }, 404);
  const b = await readJson(req);
  setSetting(MAIL_DOWN_SETTING, b?.down ? '1' : null);
  return json({ down: Boolean(b?.down) });
}
