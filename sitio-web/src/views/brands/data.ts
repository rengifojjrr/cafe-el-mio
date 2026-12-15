// Datos de la página de marcas (05) y de sus fichas por marca (/marcas/<slug>): cada marca o colección con
// sus referencias reales (productsOfBrand). En el índice, Hernandez y Moreno no repiten la referencia de la
// colección Dual Edition (CIG-067): la enlazan, como en el diseño; la ficha de cada marca las lista todas.
import type { Brand } from '@/lib/brands';
import type { Lang, T } from '@/lib/i18n';
import { href } from '@/lib/paths';
import type { Product } from '@/lib/products';

export interface BrandSection {
  brand: Brand;
  /** Número de la colección en el diseño («Colección 01»). */
  index: number;
  /** Todas las referencias de la marca o colección. */
  products: Product[];
}

export type BrandsMode = { kind: 'index' } | { kind: 'detail'; slug: string };

/** Las referencias que se dibujan en la sección: en el índice, sin las de una colección (salvo en la propia colección). */
export function shownProducts(s: BrandSection, mode: BrandsMode): Product[] {
  if (mode.kind === 'detail' || s.brand.kind === 'collection') return s.products;
  return s.products.filter((p) => !p.collection);
}

/** Referencias de una colección que también pertenecen a la marca (para el enlace «Ver colaboración»). */
export function collectionProducts(s: BrandSection): Product[] {
  return s.products.filter((p) => p.collection);
}

/** id de la sección de una marca (el del diseño, con el prefijo de la versión: d-hernandez, m-moreno…). */
export const sectionId = (b: Brand, prefix: 'd' | 'm') => `${prefix}-${b.key}`;

/** Índice de marcas: el ancla si la sección está en esta página, si no la página de la marca. */
export function indexLink(lang: Lang, mode: BrandsMode, b: Brand, prefix: 'd' | 'm'): string {
  return mode.kind === 'index' ? `#${sectionId(b, prefix)}` : href(lang, 'brand', b.slug);
}

/** «Consulta comercial» de cada sección: en el índice, la página de la marca; en ella, el catálogo filtrado. */
export function brandCta(lang: Lang, mode: BrandsMode, b: Brand): string {
  return mode.kind === 'index' ? href(lang, 'brand', b.slug) : href(lang, 'catalog', undefined, { brand: b.key });
}

export const pad2 = (n: number) => String(n).padStart(2, '0');

export interface BrandPhoto {
  src: string;
  alt: string;
  /** contain: lata o empaque entero sobre blanco; cover: la foto llena su recuadro. */
  fit: 'cover' | 'contain';
}

/**
 * Fotos de la marca que mandó Miguel (14/12/2026), solo en la ficha de cada marca; la primera es la portada.
 * Las latas Moreno de 10 Toro 6 × 50 y la Churchill Connecticut 7 × 50 no son referencias del catálogo: se
 * muestran como fotos de la marca y no se venden desde aquí.
 */
export function brandPhotos(key: string, t: T): BrandPhoto[] {
  if (key === 'hernandez') {
    return [
      { src: '/img/marcas/hernandez-puro-en-mano-1.webp', alt: t("Puro Hernandez Family Cigars en la mano, con su anillo a la vista"), fit: 'cover' },
      { src: '/img/marcas/hernandez-puro-en-mano-2.webp', alt: t("Puro Hernandez Family Cigars sostenido entre los dedos"), fit: 'cover' },
      { src: '/img/marcas/hernandez-puro-en-mano-3.webp', alt: t("Anillo Hernandez Family Cigars de cerca, en un puro sostenido en la mano"), fit: 'cover' },
      { src: '/img/marcas/hernandez-puro-en-mano-4.webp', alt: t("Puro Hernandez Family Cigars en la mano sobre fondo oscuro"), fit: 'cover' },
    ];
  }
  if (key === 'moreno') {
    return [
      { src: '/img/marcas/moreno-lata-negra.webp', alt: t("Lata negra Moreno Limited Edition"), fit: 'cover' },
      { src: '/img/marcas/moreno-lata-roja.webp', alt: t("Lata roja Moreno Limited Edition"), fit: 'cover' },
      { src: '/img/marcas/moreno-tres-latas.webp', alt: t("Tres latas Moreno: blanca, roja y negra"), fit: 'contain' },
      { src: '/img/marcas/moreno-lata-blanca-churchill-connecticut.webp', alt: t("Lata blanca Moreno Churchill Connecticut 7 × 50"), fit: 'cover' },
      { src: '/img/marcas/moreno-lata-roja-10-toro.webp', alt: t("Lata roja Moreno de 10 Toro 6 × 50 con un puro"), fit: 'contain' },
    ];
  }
  return [];
}
