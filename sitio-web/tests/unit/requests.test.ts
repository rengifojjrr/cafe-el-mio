// Solicitudes: validación, referencia, una sola por clave, y aviso con reintento cuando el correo cae.
import { describe, expect, it } from 'vitest';
import { validate, wholesaleSchema } from '@/lib/forms';
import { db, setSetting } from '@/server/db';
import { deliverPending, MAIL_DOWN_SETTING, readLocalInbox } from '@/server/outbox';
import { createRequest } from '@/server/requests';

const wholesale = { name: 'Ana Pérez', company: 'Tabaquería Ejemplo', businessType: 'tabaqueria', email: 'compras@ejemplo.com', region: 'Florida', phone: '', interest: 'mazos', message: '' };

describe('validación compartida', () => {
  it('correo incompleto → error de correo; teléfono opcional; línea de interés obligatoria', () => {
    const bad = validate(wholesaleSchema, { ...wholesale, email: 'compras@negocio' });
    expect(bad.ok ? null : bad.errors.email).toBe('email');
    expect(validate(wholesaleSchema, { ...wholesale, phone: '' }).ok).toBe(true);
    const noInterest = validate(wholesaleSchema, { ...wholesale, interest: undefined });
    expect(noInterest.ok ? null : noInterest.errors.interest).toBe('required');
  });
});

describe('solicitudes y avisos', () => {
  it('flujo D: una sola solicitud por clave; con el correo caído queda «registrada» y se recupera sin duplicar', async () => {
    const r1 = await createRequest({ kind: 'wholesale', idempotencyKey: 'w'.repeat(24), lang: 'es', data: wholesale });
    if (!r1.ok) throw new Error('validación');
    expect(r1.result.ref).toMatch(/^SOL-/);
    expect(r1.result.status).toBe('notified');
    const again = await createRequest({ kind: 'wholesale', idempotencyKey: 'w'.repeat(24), lang: 'es', data: wholesale });
    expect(again.ok && again.result.ref).toBe(r1.result.ref);
    expect(again.ok && again.result.created).toBe(false);

    setSetting(MAIL_DOWN_SETTING, '1');
    const r2 = await createRequest({ kind: 'wholesale', idempotencyKey: 'x'.repeat(24), lang: 'en', data: { ...wholesale, email: 'otra@ejemplo.com' } });
    if (!r2.ok) throw new Error('validación');
    expect(r2.result.status).toBe('registered');
    const ob = db().prepare('SELECT status, attempts, last_error FROM outbox WHERE request_ref = ?').get(r2.result.ref) as { status: string; attempts: number; last_error: string };
    expect(ob.status).toBe('pending');
    expect(ob.attempts).toBe(1);
    // Reintento con el correo aún caído: sigue pendiente, nada se marca como enviado.
    await deliverPending({ force: true });
    expect((db().prepare('SELECT status FROM requests WHERE ref = ?').get(r2.result.ref) as { status: string }).status).toBe('registered');

    setSetting(MAIL_DOWN_SETTING, null);
    const rep = await deliverPending({ force: true });
    expect(rep.sent).toBe(1);
    expect((db().prepare('SELECT status FROM requests WHERE ref = ?').get(r2.result.ref) as { status: string }).status).toBe('notified');
    // Otro reintento no reenvía.
    expect((await deliverPending({ force: true })).attempted).toBe(0);
    const mails = readLocalInbox().filter((m) => m.subject.includes(r2.result.ref));
    expect(mails).toHaveLength(1);
  });

  it('consulta de producto guarda el SKU (canónico) y rechaza uno inexistente', async () => {
    const ok = await createRequest({ kind: 'product', idempotencyKey: 'p'.repeat(24), lang: 'es', data: { sku: 'cig-053', company: 'Tienda', email: 'a@b.co', notes: '' } });
    if (!ok.ok) throw new Error('validación');
    expect((db().prepare('SELECT sku FROM requests WHERE ref = ?').get(ok.result.ref) as { sku: string }).sku).toBe('CIG-053');
    const bad = await createRequest({ kind: 'product', idempotencyKey: 'q'.repeat(24), lang: 'es', data: { sku: 'CIG-999', company: 'T', email: 'a@b.co' } });
    expect(bad.ok ? null : bad.errors.sku).toBe('invalid');
  });
});
