// Compra. GET: presupuesto vigente de la cesta (precios del servidor) y lo que está habilitado.
// POST {step:'validate', data} comprueba datos, edad y destino sin crear nada.
// POST {step:'confirm', idempotencyKey, data, expectedTotalCents} crea el pedido (una sola vez por
// clave) y devuelve a dónde ir a pagar.
import { cookies } from 'next/headers';
import { checkoutSchema, validate } from '@/lib/forms';
import { currentCartId, idempotencyKey, isLangParam, json, readJson, sameOrigin, cookieBase } from '@/server/http';
import { checkEligibility, checkoutSettings, orderCookie, placeOrder, quoteCart } from '@/server/orders';

export async function GET() {
  const [q, s] = await Promise.all([quoteCart(await currentCartId()), checkoutSettings()]);
  return json({ ...q, ...s, totalCents: q.subtotalCents + s.shippingCents });
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: 'forbidden' }, 403);
  if ((await cookies()).get('tnc_age')?.value !== 'yes') return json({ error: 'age_required' }, 403);
  const b = await readJson(req);
  if (!b) return json({ error: 'bad_request' }, 400);
  const lang = isLangParam(b.lang) ? b.lang : 'es';

  if (b.step === 'validate') {
    const v = validate(checkoutSchema, b.data);
    if (!v.ok) return json({ ok: false, code: 'validation', errors: v.errors }, 422);
    const errors = checkEligibility(v.data, new Date(), await checkoutSettings());
    if (Object.keys(errors).length) return json({ ok: false, code: errors.state ? 'destination' : errors.dob === 'underage' ? 'underage' : 'validation', errors }, 422);
    return json({ ok: true });
  }

  const key = idempotencyKey(b.idempotencyKey);
  if (!key) return json({ error: 'idempotency_key_required' }, 400);
  const expected = typeof b.expectedTotalCents === 'number' ? b.expectedTotalCents : undefined;
  const r = await placeOrder({ cartId: await currentCartId(), idempotencyKey: key, lang, data: b.data, expectedTotalCents: expected });
  if (!r.ok) return json(r, r.code === 'payment_unavailable' || r.code === 'pricing_unavailable' ? 503 : 422);
  const res = json({ ok: true, ref: r.ref, redirectUrl: r.redirectUrl, existed: r.existed });
  if (r.accessToken) res.cookies.set(orderCookie(r.ref), r.accessToken, { ...cookieBase, maxAge: 60 * 60 * 24 * 90 });
  return res;
}
