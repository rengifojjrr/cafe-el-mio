// Las 64 referencias: la semilla verificada en local; en producción (PRODUCT_SOURCE=odoo), con el
// precio y la disponibilidad vivos de Odoo. Si Odoo no responde, el catálogo se sigue viendo con el
// último precio conocido, pero la compra queda en pausa (ver pricingStatus) y se ofrece la consulta.
import type { Product } from '@/lib/products';
import seed from '../../db/seed-products.json';
import { config } from './config';
import { serverSettings } from './remote';
import { db, logSync, nowIso } from './db';
import { fetchLiveProducts } from './odoo';

interface Row {
  sku: string;
  price_cents: number;
  active: number;
  data: string;
}

export interface PricingStatus {
  source: 'seed' | 'odoo';
  /** true si los precios son confiables para cobrar ahora (semilla en local, u Odoo recién consultado). */
  live: boolean;
  checkedAt: string | null;
  error: string | null;
}

const g = globalThis as unknown as { __tncPricing?: PricingStatus & { at: number } };

export function pricingStatus(): PricingStatus {
  if (config.productSource === 'seed') return { source: 'seed', live: true, checkedAt: null, error: null };
  const s = g.__tncPricing;
  return s ? { source: 'odoo', live: s.live, checkedAt: s.checkedAt, error: s.error } : { source: 'odoo', live: false, checkedAt: null, error: 'Sin consultar' };
}

/** Trae de Odoo precio y disponibilidad de las 64 referencias y los guarda en la base local. */
export async function refreshFromOdoo(): Promise<PricingStatus> {
  const skus = (db().prepare('SELECT sku FROM products').all() as { sku: string }[]).map((r) => r.sku);
  try {
    const live = await fetchLiveProducts(skus);
    const bySku = new Map(live.map((p) => [p.default_code, p]));
    const up = db().prepare("UPDATE products SET price_cents = ?, active = ?, source = 'odoo', updated_at = ? WHERE sku = ?");
    const at = nowIso();
    for (const sku of skus) {
      const p = bySku.get(sku);
      // Una referencia que Odoo no devuelve no se puede vender (no se inventa su precio).
      if (!p) up.run((db().prepare('SELECT price_cents FROM products WHERE sku = ?').get(sku) as { price_cents: number }).price_cents, 0, at, sku);
      else up.run(Math.round(p.lst_price * 100), p.active && p.sale_ok ? 1 : 0, at, sku);
    }
    g.__tncPricing = { source: 'odoo', live: true, checkedAt: at, error: null, at: Date.now() };
  } catch (e) {
    logSync('odoo', 'product.product/search_read', null, false, (e as Error).message);
    g.__tncPricing = { source: 'odoo', live: false, checkedAt: g.__tncPricing?.checkedAt ?? null, error: (e as Error).message, at: Date.now() };
  }
  return pricingStatus();
}

async function ensureFresh(force = false): Promise<void> {
  if (config.productSource !== 'odoo') return;
  const s = g.__tncPricing;
  if (force || !s || Date.now() - s.at > config.priceTtlMs) await refreshFromOdoo();
}

function toProduct(r: Row): Product {
  const p = JSON.parse(r.data) as Product;
  return { ...p, priceCents: r.price_cents, available: r.active === 1 };
}

// Con el servidor del programa la ficha (nombre, fotos, textos) sale de la semilla empaquetada con el
// sitio, sin base local; precio y disponibilidad salen del servidor (tabaco_web.productos), que es con lo
// que se calcula el pedido. Si el servidor no responde se muestra la semilla y el pedido lo corrige.
const SEED: Product[] = (seed as unknown as Product[]).map((p) => ({ ...p, available: true }));

async function remoteProducts(): Promise<Product[]> {
  const s = await serverSettings();
  if (!s?.prices) return SEED;
  return SEED.map((p) => (p.sku in s.prices ? { ...p, priceCents: s.prices[p.sku]! } : { ...p, available: false }));
}

export async function allProducts(opts: { forceLive?: boolean } = {}): Promise<Product[]> {
  if (config.backend === 'supabase') return remoteProducts();
  await ensureFresh(opts.forceLive);
  return (db().prepare('SELECT sku, price_cents, active, data FROM products ORDER BY sort_index').all() as unknown as Row[]).map(toProduct);
}

/** Una referencia por su SKU (sin distinguir mayúsculas). */
export async function getProduct(sku: string): Promise<Product | null> {
  if (config.backend === 'supabase') return (await remoteProducts()).find((p) => p.sku.toUpperCase() === sku.toUpperCase()) ?? null;
  await ensureFresh();
  const r = db().prepare('SELECT sku, price_cents, active, data FROM products WHERE sku = ? COLLATE NOCASE').get(sku) as Row | undefined;
  return r ? toProduct(r) : null;
}

/** Relacionados: los de la misma marca o colección y luego la misma medida, sin repetir. */
export function relatedProducts(all: readonly Product[], p: Product, n = 3, prefer: string[] = []): Product[] {
  const picked: Product[] = [];
  const add = (x: Product | undefined) => {
    if (x && x.sku !== p.sku && !picked.includes(x) && picked.length < n) picked.push(x);
  };
  for (const s of prefer) add(all.find((x) => x.sku === s));
  for (const x of all) if (x.brands.some((b) => p.brands.includes(b))) add(x);
  for (const x of all) if (p.measure && x.measure === p.measure) add(x);
  for (const x of all) if (x.category === p.category) add(x);
  return picked;
}
