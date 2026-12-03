// La ficha de una referencia, tal como la guarda la semilla verificada (db/seed-products.json) o la
// completa Odoo en producción. No hay existencias, capas, unidades de caja ni notas de cata inventadas:
// lo que no está confirmado vale null.
import type { Lang } from './i18n';

export type Category = 'mazos' | 'premium';
export type ImageSource = 'diseno' | 'tienda' | 'tipografico';

export interface Product {
  sku: string;
  category: Category;
  /** Nombre con el que se muestra en el sitio (la medida para los mazos; el de la tienda para premium). */
  name: string;
  /** Nombre en la tienda Odoo. */
  storeName: string;
  presentation: { es: string; en: string };
  measure: string | null;
  lengthLabel: string | null;
  lengthIn: number | null;
  ring: number | null;
  vitola: string | null;
  wrapper: string | null;
  format: string | null;
  /** Marcas (clave): hernandez, moreno. Dual Edition lleva las dos. */
  brands: string[];
  collection: string | null;
  pieces: number | null;
  priceCents: number;
  odooId: number;
  odooSlug: string;
  /** Ruta local de la foto aprobada o verificada; null = tratamiento tipográfico del diseño. */
  image: string | null;
  imageSource: ImageSource;
  typo: { big: string; small: string };
  featuredDesktop: number | null;
  featuredMobile: number | null;
  /** Etiqueta pequeña junto al SKU en la tarjeta. */
  badge: string;
  subtitle: { es: string; en: string | null };
  /** false si el ERP la marca como no disponible (en local, siempre true). */
  available: boolean;
}

export function presentationOf(p: Product, lang: Lang): string {
  return p.presentation[lang];
}

/** Subtítulo de la tarjeta en el idioma pedido (los mazos usan medidas, iguales en ES y EN). */
export function subtitleOf(p: Product, lang: Lang): string {
  return (lang === 'en' ? p.subtitle.en : null) ?? p.subtitle.es;
}

/** «US$40», «US$130», «US$12.50». */
export function formatUSD(cents: number): string {
  const whole = cents % 100 === 0;
  const n = cents / 100;
  return `US$${n.toLocaleString('en-US', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })}`;
}

/** Solo el número («130», «12.50»), para los diseños que separan «US$» del importe. */
export function formatAmount(cents: number): string {
  return formatUSD(cents).replace('US$', '');
}

/** Etiqueta (en español; pásala por t()) de cada categoría. */
export const CATEGORY_LABEL: Record<Category, string> = { mazos: 'Mazos', premium: 'Puros premium' };
