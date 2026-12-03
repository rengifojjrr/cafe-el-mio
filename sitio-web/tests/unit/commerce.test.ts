// Cesta, pedidos y pago de prueba contra una base SQLite temporal (sin red, sin dinero).
import { describe, expect, it } from 'vitest';
import { mutateCart, newCartId, readCart } from '@/server/cart';
import { checkoutSchema, validate } from '@/lib/forms';
import { db } from '@/server/db';
import { canView, checkEligibility, getOrderForTests, handleSandboxWebhook, placeOrder, retryPayment, sandboxSession, signSandbox, simulateSandboxPayment } from '@/server/orders';

const adult = { name: 'Cliente Prueba', email: 'cliente@example.com', phone: '', line1: '2705 NW 108th Ave', line2: '', city: 'Doral', state: 'FL', zip: '33172', ageConfirm: true };

describe('cesta (centavos, acumulación, persistencia)', () => {
  it('flujo C: 2 × CIG-053 + 1 × CIG-067 = 3 unidades y US$130; luego 2 y US$90; luego vacía', async () => {
    const id = newCartId();
    expect((await readCart(id)).units).toBe(0);
    await mutateCart(id, { action: 'add', sku: 'CIG-053', qty: 1 });
    await mutateCart(id, { action: 'add', sku: 'cig-053', qty: 1 }); // mismo SKU: acumula
    let c = await mutateCart(id, { action: 'add', sku: 'CIG-067', qty: 1 });
    expect(c.units).toBe(3);
    expect(c.subtotalCents).toBe(13000);
    expect(c.lines.find((l) => l.sku === 'CIG-053')!.qty).toBe(2);
    // «Recarga»: se vuelve a leer de la base.
    expect((await readCart(id)).subtotalCents).toBe(13000);
    c = await mutateCart(id, { action: 'set', sku: 'CIG-053', qty: 1 });
    expect([c.units, c.subtotalCents]).toEqual([2, 9000]);
    await mutateCart(id, { action: 'remove', sku: 'CIG-053' });
    c = await mutateCart(id, { action: 'remove', sku: 'CIG-067' });
    expect([c.units, c.subtotalCents, c.lines.length]).toEqual([0, 0, 0]);
  });
  it('rechaza SKU desconocido y cantidades inválidas', async () => {
    const id = newCartId();
    await expect(mutateCart(id, { action: 'add', sku: 'CIG-999', qty: 1 })).rejects.toThrow('unknown_sku');
    await expect(mutateCart(id, { action: 'add', sku: 'CIG-053', qty: 0 })).rejects.toThrow('bad_qty');
    await expect(mutateCart(id, { action: 'set', sku: 'CIG-053', qty: 1.5 })).rejects.toThrow('bad_qty');
  });
});

async function cartWith(lines: [string, number][]) {
  const id = newCartId();
  for (const [sku, qty] of lines) await mutateCart(id, { action: 'add', sku, qty });
  return id;
}

describe('pedido de prueba (flujo F)', () => {
  it('crea el pedido una sola vez por clave, con importes del servidor', async () => {
    const cartId = await cartWith([['CIG-053', 2], ['CIG-067', 1]]);
    const key = 'k'.repeat(20) + 'a';
    const [a, b] = await Promise.all([
      placeOrder({ cartId, idempotencyKey: key, lang: 'es', data: adult, expectedTotalCents: 13000 }),
      placeOrder({ cartId, idempotencyKey: key, lang: 'es', data: adult, expectedTotalCents: 13000 }),
    ]);
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(a.ref).toBe(b.ref);
    expect(a.ref).toMatch(/^TEST-/);
    expect((db().prepare('SELECT COUNT(*) AS n FROM orders WHERE idempotency_key = ?').get(key) as { n: number }).n).toBe(1);
    const o = getOrderForTests(a.ref)!;
    expect([o.status, o.totalCents, o.units, o.env]).toEqual(['pending_payment', 13000, 3, 'test']);
  });

  it('rechazo de pago → reintento → pagado; sin duplicar; la cesta se vacía al pagar', async () => {
    const cartId = await cartWith([['CIG-053', 1]]);
    const r = await placeOrder({ cartId, idempotencyKey: 'b'.repeat(24), lang: 'es', data: adult });
    if (!r.ok) throw new Error(r.code);
    const session1 = r.redirectUrl.split('/').pop()!;
    expect(simulateSandboxPayment(session1, 'decline').ok).toBe(true);
    expect(getOrderForTests(r.ref)!.status).toBe('payment_failed');
    // La sesión rechazada queda cerrada: volver a «aprobarla» no emite nada.
    simulateSandboxPayment(session1, 'approve');
    expect(getOrderForTests(r.ref)!.status).toBe('payment_failed');
    // Visitar la página del pedido no cambia nada (solo lee); reintentar abre otra sesión del mismo pedido.
    const retry = await retryPayment(r.ref, r.accessToken);
    if (!retry.ok) throw new Error(retry.code);
    expect(retry.ref).toBe(r.ref);
    const session2 = retry.redirectUrl.split('/').pop()!;
    expect(session2).not.toBe(session1);
    expect(getOrderForTests(r.ref)!.status).toBe('pending_payment');
    expect(sandboxSession(session1)).toBeNull();
    expect(simulateSandboxPayment(session2, 'approve').ok).toBe(true);
    const o = getOrderForTests(r.ref)!;
    expect(o.status).toBe('paid');
    expect(o.paymentAttempts).toBe(2);
    expect((await readCart(cartId)).units).toBe(0);
    expect((db().prepare('SELECT COUNT(*) AS n FROM orders WHERE ref = ?').get(r.ref) as { n: number }).n).toBe(1);
  });

  it('el webhook exige firma y no repite eventos', async () => {
    const cartId = await cartWith([['CIG-072', 1]]);
    const r = await placeOrder({ cartId, idempotencyKey: 'c'.repeat(24), lang: 'en', data: adult });
    if (!r.ok) throw new Error(r.code);
    const session = r.redirectUrl.split('/').pop()!;
    const ev = JSON.stringify({ id: 'evt_1', type: 'payment.succeeded', session, orderRef: r.ref, amountCents: 2500, createdAt: new Date().toISOString() });
    expect(handleSandboxWebhook(ev, 'deadbeef').status).toBe(401);
    expect(handleSandboxWebhook(ev, null).status).toBe(401);
    expect(getOrderForTests(r.ref)!.status).toBe('pending_payment');
    const wrongAmount = JSON.stringify({ ...JSON.parse(ev), id: 'evt_0', amountCents: 1 });
    expect(handleSandboxWebhook(wrongAmount, signSandbox(wrongAmount)).body.error).toBe('amount_mismatch');
    expect(getOrderForTests(r.ref)!.status).toBe('pending_payment');
    expect(handleSandboxWebhook(ev, signSandbox(ev)).body.status).toBe('paid');
    expect(handleSandboxWebhook(ev, signSandbox(ev)).body.duplicate).toBe(true);
  });

  it('destino no habilitado, sin confirmar 21+, cesta vacía, precio cambiado', async () => {
    const cartId = await cartWith([['CIG-053', 1]]);
    const tx = await placeOrder({ cartId, idempotencyKey: 'd'.repeat(24), lang: 'es', data: { ...adult, state: 'TX' } });
    expect(tx.ok ? 'ok' : tx.code).toBe('destination');
    // Sin marcar «tengo 21 años o más» no hay pedido (es lo único que se pide sobre la edad).
    const u = await placeOrder({ cartId, idempotencyKey: 'e'.repeat(24), lang: 'es', data: { ...adult, ageConfirm: false } });
    expect(u.ok ? 'ok' : u.code).toBe('validation');
    expect(u.ok ? null : u.errors).toEqual({ ageConfirm: 'required' });
    // Ya no se pide fecha de nacimiento: un borrador viejo que la traiga se acepta igual (se ignora).
    const old = validate(checkoutSchema, { ...adult, dob: '2015-01-01' });
    expect(old.ok && checkEligibility(old.data)).toEqual({});
    expect(old.ok && 'dob' in old.data).toBe(false);
    const empty = await placeOrder({ cartId: newCartId(), idempotencyKey: 'f'.repeat(24), lang: 'es', data: adult });
    expect(empty.ok ? 'ok' : empty.code).toBe('cart_empty');
    const changed = await placeOrder({ cartId, idempotencyKey: 'g'.repeat(24), lang: 'es', data: adult, expectedTotalCents: 3900 });
    expect(changed.ok ? 'ok' : changed.code).toBe('price_changed');
    expect((db().prepare("SELECT COUNT(*) AS n FROM orders WHERE idempotency_key IN ('dddddddddddddddddddddddd','eeeeeeeeeeeeeeeeeeeeeeee','gggggggggggggggggggggggg')").get() as { n: number }).n).toBe(0);
  });

  it('nadie abre un pedido ajeno sin su enlace', async () => {
    const cartId = await cartWith([['CIG-053', 1]]);
    const r = await placeOrder({ cartId, idempotencyKey: 'h'.repeat(24), lang: 'es', data: adult });
    if (!r.ok) throw new Error(r.code);
    expect(await canView(r.ref, r.accessToken)).not.toBeNull();
    expect(await canView(r.ref, 'otro-token')).toBeNull();
    expect(await canView(r.ref, null)).toBeNull();
  });
});
