// La cesta: GET la lee; POST la cambia ({action:'add'|'set'|'remove'|'clear', sku, qty}).
import { cookies } from 'next/headers';
import { type CartAction, CartError, mutateCart, readCart } from '@/server/cart';
import { currentCartId, ensureCartId, json, readJson, sameOrigin } from '@/server/http';

export async function GET() {
  return json(await readCart(await currentCartId()));
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: 'forbidden' }, 403);
  if ((await cookies()).get('tnc_age')?.value !== 'yes') return json({ error: 'age_required' }, 403);
  const b = await readJson(req);
  if (!b) return json({ error: 'bad_request' }, 400);
  const sku = typeof b.sku === 'string' ? b.sku.trim() : '';
  const qty = typeof b.qty === 'number' ? b.qty : Number(b.qty);
  let action: CartAction;
  switch (b.action) {
    case 'add':
      action = { action: 'add', sku, qty: Number.isFinite(qty) ? qty : 1 };
      break;
    case 'set':
      action = { action: 'set', sku, qty };
      break;
    case 'remove':
      action = { action: 'remove', sku };
      break;
    case 'clear':
      action = { action: 'clear' };
      break;
    default:
      return json({ error: 'bad_action' }, 400);
  }
  try {
    return json(await mutateCart(await ensureCartId(), action));
  } catch (e) {
    if (e instanceof CartError) return json({ error: e.code }, e.code === 'unknown_sku' ? 404 : 422);
    throw e;
  }
}
