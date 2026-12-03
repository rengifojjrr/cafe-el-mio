// Recuentos del catálogo que muestra el inicio («Mazos (58)», «64 SKUs»…), calculados con los datos reales.
import type { Product } from '@/lib/products';

export interface HomeCounts {
  total: number;
  mazos: number;
  premium: number;
}

export function homeCounts(products: readonly Product[]): HomeCounts {
  return {
    total: products.length,
    mazos: products.filter((p) => p.category === 'mazos').length,
    premium: products.filter((p) => p.category === 'premium').length,
  };
}
