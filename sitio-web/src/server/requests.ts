// Solicitudes del sitio (mayoristas, consulta de producto, contacto): se validan, se guardan con una
// referencia y luego se avisa al canal comercial configurado. La respuesta distingue «registrada» de
// «notificada»: si el aviso queda en cola, la solicitud ya está guardada y se reintenta sola.
import { randomBytes } from 'node:crypto';
import { type FieldErrors, REQUEST_SCHEMAS, type RequestKind, validate } from '@/lib/forms';
import type { Lang } from '@/lib/i18n';
import { config } from './config';
import { db, nowIso } from './db';
import { deliverPending, enqueue } from './outbox';
import { getProduct } from './products';
import { rpc } from './remote';

export interface RequestResult {
  ref: string;
  status: 'registered' | 'notified';
  /** false si la misma solicitud ya se había recibido (reintento o doble clic). */
  created: boolean;
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newRef(prefix: string): string {
  const b = randomBytes(6);
  let s = '';
  for (const x of b) s += ALPHABET[x % ALPHABET.length];
  return `${prefix}-${s}`;
}

const KIND_LABEL: Record<RequestKind, string> = { wholesale: 'Solicitud mayorista', product: 'Consulta de producto', contact: 'Contacto' };

function describe(kind: RequestKind, ref: string, lang: Lang, data: Record<string, string>): { subject: string; text: string; lead: Record<string, string> } {
  const lines = Object.entries(data)
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}: ${v}`);
  const who = data.company || data.name || data.email || '';
  const subject = `[${ref}] ${KIND_LABEL[kind]}${data.sku ? ` · ${data.sku}` : ''} · ${who}`.slice(0, 200);
  const text = `${KIND_LABEL[kind]} recibida en el sitio (${lang.toUpperCase()}).\nReferencia: ${ref}\n\n${lines.join('\n')}\n`;
  return {
    subject,
    text,
    lead: {
      name: `${KIND_LABEL[kind]}${data.sku ? ` ${data.sku}` : ''} · ${who}`,
      ...(data.name ? { contact_name: data.name } : {}),
      ...(data.company ? { partner_name: data.company } : {}),
      email_from: data.email ?? '',
      ...(data.phone ? { phone: data.phone } : {}),
      description: text,
    },
  };
}

export type CreateRequestResult = { ok: true; result: RequestResult } | { ok: false; errors: FieldErrors; busy?: true };

/** Con el servidor del programa la solicitud entra a la app de gestión («Web») con un aviso a cada administrador. */
async function createRemote(input: { kind: RequestKind; idempotencyKey: string; lang: Lang }, data: Record<string, string>): Promise<CreateRequestResult> {
  const r = await rpc<{ ref?: string; status?: 'notified'; created?: boolean; error?: string; errors?: FieldErrors }>('tabaco_web_solicitud', {
    p_clave: input.idempotencyKey,
    p_tipo: input.kind,
    p_idioma: input.lang,
    p_datos: data,
  });
  if (r.error === 'validation') return { ok: false, errors: r.errors ?? {} };
  if (r.error === 'busy') return { ok: false, errors: {}, busy: true };
  if (r.error || !r.ref) throw new Error(`Solicitud rechazada por el servidor: ${r.error ?? 'sin referencia'}`);
  return { ok: true, result: { ref: r.ref, status: 'notified', created: Boolean(r.created) } };
}

export async function createRequest(input: { kind: RequestKind; idempotencyKey: string; lang: Lang; data: unknown }): Promise<CreateRequestResult> {
  const v = validate(REQUEST_SCHEMAS[input.kind], input.data);
  if (!v.ok) return { ok: false, errors: v.errors };
  const data = v.data as Record<string, string>;
  if (config.backend === 'supabase') {
    if (input.kind === 'product') {
      const p = await getProduct(data.sku!);
      if (!p) return { ok: false, errors: { sku: 'invalid' } };
      data.sku = p.sku;
    }
    return createRemote(input, data);
  }
  if (input.kind === 'product') {
    const p = db().prepare('SELECT sku FROM products WHERE sku = ? COLLATE NOCASE').get(data.sku!) as { sku: string } | undefined;
    if (!p) return { ok: false, errors: { sku: 'invalid' } };
    data.sku = p.sku;
  }
  const prev = db().prepare('SELECT ref, status FROM requests WHERE idempotency_key = ?').get(input.idempotencyKey) as { ref: string; status: RequestResult['status'] } | undefined;
  if (prev) return { ok: true, result: { ...prev, created: false } };

  const ref = newRef('SOL');
  const { subject, text, lead } = describe(input.kind, ref, input.lang, data);
  db()
    .prepare(`INSERT INTO requests (ref, idempotency_key, kind, lang, sku, payload, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'registered', ?)
      ON CONFLICT(idempotency_key) DO NOTHING`)
    .run(ref, input.idempotencyKey, input.kind, input.lang, data.sku || null, JSON.stringify(data), nowIso());
  const saved = db().prepare('SELECT ref, status FROM requests WHERE idempotency_key = ?').get(input.idempotencyKey) as { ref: string; status: RequestResult['status'] };
  if (saved.ref !== ref) return { ok: true, result: { ...saved, created: false } };

  for (const ch of config.salesChannels) {
    enqueue({ dedupeKey: `req:${ref}:${ch}`, channel: ch, requestRef: ref, to: config.mail.salesInbox, subject, body: text, ...(ch === 'odoo_lead' ? { lead } : {}) });
  }
  await deliverPending({ requestRef: ref });
  const after = db().prepare('SELECT status FROM requests WHERE ref = ?').get(ref) as { status: RequestResult['status'] };
  return { ok: true, result: { ref, status: after.status, created: true } };
}

export function getRequest(ref: string): { ref: string; kind: RequestKind; sku: string | null; status: string; payload: Record<string, string> } | null {
  const r = db().prepare('SELECT ref, kind, sku, status, payload FROM requests WHERE ref = ?').get(ref) as { ref: string; kind: RequestKind; sku: string | null; status: string; payload: string } | undefined;
  return r ? { ...r, payload: JSON.parse(r.payload) } : null;
}
