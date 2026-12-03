// Marcas y colecciones con productos reales en el anexo. Dual Edition es la colección conjunta de
// Hernandez y Moreno: una sola referencia (CIG-067) que aparece desde las dos marcas, sin duplicarse.
import type { Product } from './products';

export interface Brand {
  slug: string;
  /** Clave en Product.brands (marcas) o Product.collection (colecciones). */
  key: string;
  kind: 'brand' | 'collection';
  name: string;
}

export const BRANDS: Brand[] = [
  { slug: 'hernandez-family-cigars', key: 'hernandez', kind: 'brand', name: 'Hernandez Family Cigars' },
  { slug: 'moreno', key: 'moreno', kind: 'brand', name: 'Moreno' },
  { slug: 'dual-edition', key: 'dual-edition', kind: 'collection', name: 'Dual Edition' },
];

export function brandBySlug(slug: string): Brand | undefined {
  return BRANDS.find((b) => b.slug === slug.toLowerCase());
}

export function brandByKey(key: string): Brand | undefined {
  return BRANDS.find((b) => b.key === key);
}

export function productsOfBrand(products: readonly Product[], b: Brand): Product[] {
  return products.filter((p) => (b.kind === 'brand' ? p.brands.includes(b.key) : p.collection === b.key));
}

/** Los nombres de marca de un producto («Hernandez Family Cigars», «Moreno»). */
export function brandNames(p: Product): string[] {
  return p.brands.map((k) => brandByKey(k)?.name ?? k);
}
