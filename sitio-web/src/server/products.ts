// Las 64 referencias. En local, la semilla verificada en la base SQLite; con el servidor del programa,
// la ficha de la semilla con el precio y la disponibilidad de tabaco_web.productos.
import type { Product } from '@/lib/products';
import seed from '../../db/seed-products.json';
import { config } from './config';
import { serverSettings } from './remote';
import { db } from './db';

interface Row {
  sku: string;
  price_cents: number;
  active: number;
  data: string;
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

export async function allProducts(): Promise<Product[]> {
  if (config.backend === 'supabase') return remoteProducts();
  return (db().prepare('SELECT sku, price_cents, active, data FROM products ORDER BY sort_index').all() as unknown as Row[]).map(toProduct);
}

/** Una referencia por su SKU (sin distinguir mayúsculas). */
export async function getProduct(sku: string): Promise<Product | null> {
  if (config.backend === 'supabase') return (await remoteProducts()).find((p) => p.sku.toUpperCase() === sku.toUpperCase()) ?? null;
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
