// Cola de avisos (outbox): cada aviso se guarda antes de intentar enviarlo, con una clave que impide
// duplicarlo. Si el canal está caído o sin configurar, queda pendiente y se reintenta (con espera
// creciente) desde `npm run outbox:retry`, /api/outbox/retry o la siguiente solicitud. Nunca se marca
// como enviado lo que no se envió.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { config } from './config';
import { db, getSetting, logSync, nowIso } from './db';
import { createLead } from './odoo';

export type Channel = 'email' | 'odoo_lead';

export interface OutboxRow {
  id: number;
  dedupe_key: string;
  channel: Channel;
  request_ref: string | null;
  order_ref: string | null;
  to_addr: string | null;
  subject: string;
  body: string;
  status: 'pending' | 'sent' | 'failed';
  attempts: number;
  last_error: string | null;
  next_attempt_at: string;
  created_at: string;
  sent_at: string | null;
  provider_id: string | null;
}

export interface Enqueue {
  dedupeKey: string;
  channel: Channel;
  requestRef?: string;
  orderRef?: string;
  to?: string;
  subject: string;
  body: string;
  /** Datos estructurados para Odoo CRM (canal odoo_lead). */
  lead?: Record<string, string>;
}

/** Encola (idempotente: la misma clave no crea un segundo aviso). */
export function enqueue(e: Enqueue): void {
  const at = nowIso();
  db()
    .prepare(`INSERT INTO outbox (dedupe_key, channel, request_ref, order_ref, to_addr, subject, body, status, attempts, next_attempt_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?) ON CONFLICT(dedupe_key) DO NOTHING`)
    .run(e.dedupeKey, e.channel, e.requestRef ?? null, e.orderRef ?? null, e.to ?? null, e.subject, e.lead ? JSON.stringify({ text: e.body, lead: e.lead }) : e.body, at, at);
}

/** Interruptor de desarrollo para la prueba D: simula que el correo no está disponible. */
export const MAIL_DOWN_SETTING = 'dev.mail_down';

async function sendEmail(row: OutboxRow): Promise<string> {
  if (config.devTools && getSetting(MAIL_DOWN_SETTING) === '1') throw new Error('Correo no disponible (simulado en desarrollo).');
  switch (config.mail.transport) {
    case 'local-inbox': {
      const dir = resolve(process.cwd(), config.mail.localInboxDir);
      mkdirSync(dir, { recursive: true });
      const file = `${row.id.toString().padStart(6, '0')}-${row.dedupe_key.replace(/[^\w.-]+/g, '_')}.json`;
      writeFileSync(join(dir, file), JSON.stringify({ to: row.to_addr, from: config.mail.from, subject: row.subject, text: row.body, dedupeKey: row.dedupe_key, at: nowIso() }, null, 2));
      return `local:${file}`;
    }
    case 'smtp': {
      if (!config.mail.smtpUrl) throw new Error('SMTP_URL sin configurar.');
      const nodemailer = await import('nodemailer');
      const t = nodemailer.createTransport(config.mail.smtpUrl);
      const info = await t.sendMail({ from: config.mail.from, to: row.to_addr ?? config.mail.salesInbox, subject: row.subject, text: row.body, headers: { 'X-TNC-Dedupe': row.dedupe_key } });
      return info.messageId;
    }
    default:
      throw new Error('Correo sin configurar (MAIL_TRANSPORT).');
  }
}

async function sendLead(row: OutboxRow): Promise<string> {
  const { lead } = JSON.parse(row.body) as { lead: { name: string; contact_name?: string; partner_name?: string; email_from: string; phone?: string; description: string } };
  const id = await createLead(row.request_ref ?? row.dedupe_key, lead);
  return `crm.lead:${id}`;
}

function backoffMs(attempts: number): number {
  return Math.min(30_000 * 2 ** Math.max(0, attempts - 1), 6 * 3600_000);
}

/** Intenta un aviso si está pendiente y le toca (toma un turno para que dos procesos no lo envíen a la vez). */
async function attempt(row: OutboxRow, force: boolean): Promise<boolean> {
  const now = nowIso();
  const lease = new Date(Date.now() + 120_000).toISOString();
  const claimed = db()
    .prepare(`UPDATE outbox SET next_attempt_at = ? WHERE id = ? AND status IN ('pending','failed') AND (? OR next_attempt_at <= ?)`)
    .run(lease, row.id, force ? 1 : 0, now).changes;
  if (claimed !== 1) return false;
  try {
    const providerId = row.channel === 'email' ? await sendEmail(row) : await sendLead(row);
    db().prepare("UPDATE outbox SET status = 'sent', attempts = attempts + 1, sent_at = ?, provider_id = ?, last_error = NULL WHERE id = ?").run(nowIso(), providerId, row.id);
    logSync(row.channel === 'email' ? 'mail' : 'odoo', `outbox/${row.channel}`, row.request_ref ?? row.order_ref, true, providerId);
    return true;
  } catch (e) {
    const attempts = row.attempts + 1;
    const status = attempts >= config.mail.maxAttempts ? 'failed' : 'pending';
    db()
      .prepare('UPDATE outbox SET status = ?, attempts = ?, last_error = ?, next_attempt_at = ? WHERE id = ?')
      .run(status, attempts, (e as Error).message.slice(0, 500), new Date(Date.now() + backoffMs(attempts)).toISOString(), row.id);
    logSync(row.channel === 'email' ? 'mail' : 'odoo', `outbox/${row.channel}`, row.request_ref ?? row.order_ref, false, (e as Error).message);
    return false;
  }
}

/** Marca como «notificadas» las solicitudes cuyos avisos ya salieron todos. */
function settleRequests(refs: string[]): void {
  for (const ref of new Set(refs)) {
    const pending = db().prepare("SELECT COUNT(*) AS n FROM outbox WHERE request_ref = ? AND status != 'sent'").get(ref) as { n: number };
    if (pending.n === 0) db().prepare("UPDATE requests SET status = 'notified', notified_at = COALESCE(notified_at, ?) WHERE ref = ?").run(nowIso(), ref);
  }
}

export interface DeliveryReport {
  attempted: number;
  sent: number;
  pending: number;
}

/**
 * Envía lo pendiente. Con `force`, también lo que espera su próximo intento o agotó intentos (lo usa
 * el reintento manual). Con `requestRef`/`orderRef`, solo lo de esa solicitud o ese pedido.
 */
export async function deliverPending(opts: { force?: boolean; requestRef?: string; orderRef?: string } = {}): Promise<DeliveryReport> {
  const where: string[] = ["status IN ('pending','failed')"];
  const args: string[] = [];
  if (!opts.force) where.push("status = 'pending'");
  if (opts.requestRef) {
    where.push('request_ref = ?');
    args.push(opts.requestRef);
  }
  if (opts.orderRef) {
    where.push('order_ref = ?');
    args.push(opts.orderRef);
  }
  const rows = db().prepare(`SELECT * FROM outbox WHERE ${where.join(' AND ')} ORDER BY id LIMIT 200`).all(...args) as unknown as OutboxRow[];
  let sent = 0;
  for (const r of rows) if (await attempt(r, Boolean(opts.force || opts.requestRef || opts.orderRef))) sent++;
  settleRequests(rows.map((r) => r.request_ref).filter((x): x is string => Boolean(x)));
  const pending = (db().prepare("SELECT COUNT(*) AS n FROM outbox WHERE status != 'sent'").get() as { n: number }).n;
  return { attempted: rows.length, sent, pending };
}

/** La bandeja local (desarrollo): los avisos «enviados» a data/inbox, del más nuevo al más viejo. */
export function readLocalInbox(): { file: string; to: string; subject: string; text: string; dedupeKey: string; at: string }[] {
  const dir = resolve(process.cwd(), config.mail.localInboxDir);
  let files: string[] = [];
  try {
    files = readdirSync(dir).filter((f) => f.endsWith('.json'));
  } catch {
    return [];
  }
  return files
    .sort()
    .reverse()
    .map((f) => ({ file: f, ...(JSON.parse(readFileSync(join(dir, f), 'utf8')) as { to: string; subject: string; text: string; dedupeKey: string; at: string }) }));
}

export function outboxSummary(): { pending: number; sent: number; failed: number } {
  const rows = db().prepare('SELECT status, COUNT(*) AS n FROM outbox GROUP BY status').all() as { status: string; n: number }[];
  const by = Object.fromEntries(rows.map((r) => [r.status, r.n]));
  return { pending: by.pending ?? 0, sent: by.sent ?? 0, failed: by.failed ?? 0 };
}
