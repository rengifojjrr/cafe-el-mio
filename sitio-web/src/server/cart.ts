// La cesta vive en el servidor (SQLite), ligada a una cookie de sesión del navegador: el contador y
// los importes son los mismos en cabecera, catálogo, ficha, móvil y escritorio, y sobreviven a una
// recarga. Un visitante nuevo empieza con la cesta vacía; añadir el mismo SKU acumula cantidad.
import { randomBytes } from 'node:crypto';
import type { Product } from '@/lib/products';
import { config } from './config';
import { db, nowIso, tx } from './db';
import { allProducts } from './products';
import { rpc } from './remote';

export const CART_COOKIE = 'tnc_cart';
export const MAX_QTY = 999;

export interface CartLine {
  sku: string;
  qty: number;
  unitCents: number;
  lineCents: number;
  product: Pick<Product, 'sku' | 'name' | 'storeName' | 'category' | 'presentation' | 'measure' | 'image' | 'imageSource' | 'typo' | 'badge' | 'available' | 'subtitle'>;
}

export interface Cart {
  lines: CartLine[];
  units: number;
  subtotalCents: number;
}

export const EMPTY_CART: Cart = { lines: [], units: 0, subtotalCents: 0 };

export function newCartId(): string {
  return randomBytes(18).toString('base64url');
}

export function isCartId(id: string | undefined | null): id is string {
  return Boolean(id && /^[A-Za-z0-9_-]{20,40}$/.test(id));
}

export async function readCart(cartId: string | null | undefined): Promise<Cart> {
  if (!isCartId(cartId)) return EMPTY_CART;
  const rows =
    config.backend === 'supabase'
      ? await rpc<{ sku: string; qty: number }[]>('tabaco_web_cesta', { p_cesta: cartId })
      : (db().prepare('SELECT sku, qty FROM cart_lines WHERE cart_id = ? ORDER BY added_at, sku').all(cartId) as { sku: string; qty: number }[]);
  return buildCart(rows);
}

async function buildCart(rows: { sku: string; qty: number }[]): Promise<Cart> {
  if (!rows.length) return EMPTY_CART;
  const products = new Map((await allProducts()).map((p) => [p.sku, p]));
  const lines: CartLine[] = [];
  for (const r of rows) {
    const p = products.get(r.sku);
    if (!p) continue;
    lines.push({
      sku: p.sku,
      qty: r.qty,
      unitCents: p.priceCents,
      lineCents: p.priceCents * r.qty,
      product: {
        sku: p.sku, name: p.name, storeName: p.storeName, category: p.category, presentation: p.presentation, measure: p.measure,
        image: p.image, imageSource: p.imageSource, typo: p.typo, badge: p.badge, available: p.available, subtitle: p.subtitle,
      },
    });
  }
  return { lines, units: lines.reduce((a, l) => a + l.qty, 0), subtotalCents: lines.reduce((a, l) => a + l.lineCents, 0) };
}

export type CartAction =
  | { action: 'add'; sku: string; qty: number }
  | { action: 'set'; sku: string; qty: number }
  | { action: 'remove'; sku: string }
  | { action: 'clear' };

export class CartError extends Error {
  constructor(readonly code: 'unknown_sku' | 'unavailable' | 'bad_qty') {
    super(code);
  }
}

/** Aplica un cambio a la cesta (la crea si hace falta). */
export async function mutateCart(cartId: string, a: CartAction): Promise<Cart> {
  if (config.backend === 'supabase') {
    const r = await rpc<{ lines?: { sku: string; qty: number }[]; error?: string }>('tabaco_web_cesta_cambiar', {
      p_cesta: cartId,
      p_accion: a.action,
      p_sku: 'sku' in a ? a.sku : null,
      p_cantidad: 'qty' in a ? a.qty : null,
    });
    if (r.error) throw new CartError(r.error === 'unknown_sku' || r.error === 'unavailable' ? r.error : 'bad_qty');
    return buildCart(r.lines ?? []);
  }
  if ('sku' in a) {
    const p = db().prepare('SELECT sku, active FROM products WHERE sku = ? COLLATE NOCASE').get(a.sku) as { sku: string; active: number } | undefined;
    if (!p) throw new CartError('unknown_sku');
    if (a.action === 'add' && !p.active) throw new CartError('unavailable');
    a = { ...a, sku: p.sku };
  }
  if ((a.action === 'add' || a.action === 'set') && (!Number.isInteger(a.qty) || a.qty < (a.action === 'add' ? 1 : 0) || a.qty > MAX_QTY)) throw new CartError('bad_qty');
  const at = nowIso();
  tx(() => {
    const d = db();
    d.prepare('INSERT INTO carts (id, created_at, updated_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET updated_at = excluded.updated_at').run(cartId, at, at);
    switch (a.action) {
      case 'add':
        d.prepare(`INSERT INTO cart_lines (cart_id, sku, qty, added_at) VALUES (?, ?, ?, ?)
          ON CONFLICT(cart_id, sku) DO UPDATE SET qty = MIN(?, cart_lines.qty + excluded.qty)`).run(cartId, a.sku, a.qty, at, MAX_QTY);
        break;
      case 'set':
        if (a.qty === 0) d.prepare('DELETE FROM cart_lines WHERE cart_id = ? AND sku = ?').run(cartId, a.sku);
        else
          d.prepare('INSERT INTO cart_lines (cart_id, sku, qty, added_at) VALUES (?, ?, ?, ?) ON CONFLICT(cart_id, sku) DO UPDATE SET qty = excluded.qty').run(cartId, a.sku, a.qty, at);
        break;
      case 'remove':
        d.prepare('DELETE FROM cart_lines WHERE cart_id = ? AND sku = ?').run(cartId, a.sku);
        break;
      case 'clear':
        d.prepare('DELETE FROM cart_lines WHERE cart_id = ?').run(cartId);
        break;
    }
  });
  return readCart(cartId);
}
