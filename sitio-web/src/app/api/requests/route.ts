// Solicitudes: mayoristas, consulta de producto (con su SKU) y contacto.
// POST {kind, idempotencyKey, lang, data} → {ref, status: 'registered'|'notified', created}.
import type { RequestKind } from '@/lib/forms';
import { idempotencyKey, isLangParam, json, readJson, sameOrigin } from '@/server/http';
import { createRequest } from '@/server/requests';

const KINDS: RequestKind[] = ['wholesale', 'product', 'contact'];

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: 'forbidden' }, 403);
  const b = await readJson(req);
  if (!b) return json({ error: 'bad_request' }, 400);
  const kind = b.kind as RequestKind;
  const key = idempotencyKey(b.idempotencyKey);
  if (!KINDS.includes(kind) || !key) return json({ error: 'bad_request' }, 400);
  const r = await createRequest({ kind, idempotencyKey: key, lang: isLangParam(b.lang) ? b.lang : 'es', data: b.data });
  if (!r.ok && r.busy) return json({ ok: false, error: 'busy' }, 503);
  if (!r.ok) return json({ ok: false, errors: r.errors }, 422);
  return json({ ok: true, ...r.result }, r.result.created ? 201 : 200);
}
