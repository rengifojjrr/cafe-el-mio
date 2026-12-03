// Rutas públicas por idioma. Las carpetas de src/app/[lang] usan el segmento en inglés; el middleware
// reescribe los segmentos en español (/es/catalogo → /es/catalog) y redirige al canónico de cada idioma.
import type { Lang } from './i18n';

export type RouteKey =
  | 'home' | 'catalog' | 'product' | 'brands' | 'brand' | 'wholesale' | 'company' | 'cart' | 'checkout'
  | 'order' | 'account' | 'access' | 'privacy' | 'terms' | 'cookies' | 'sandboxPay';

/** Segmento interno (carpeta) → segmento público por idioma. */
export const SEGMENTS: Record<string, { es: string; en: string }> = {
  catalog: { es: 'catalogo', en: 'catalog' },
  brands: { es: 'marcas', en: 'brands' },
  wholesale: { es: 'mayoristas', en: 'wholesale' },
  company: { es: 'empresa', en: 'company' },
  cart: { es: 'cesta', en: 'cart' },
  checkout: { es: 'compra', en: 'checkout' },
  order: { es: 'pedido', en: 'order' },
  account: { es: 'cuenta', en: 'account' },
  access: { es: 'acceso', en: 'access' },
  privacy: { es: 'privacidad', en: 'privacy' },
  terms: { es: 'terminos', en: 'terms' },
  cookies: { es: 'cookies', en: 'cookies' },
  'sandbox-pay': { es: 'pago-de-prueba', en: 'test-payment' },
};

const KEY_SEGMENT: Record<Exclude<RouteKey, 'home'>, string> = {
  catalog: 'catalog', product: 'catalog', brands: 'brands', brand: 'brands', wholesale: 'wholesale', company: 'company',
  cart: 'cart', checkout: 'checkout', order: 'order', account: 'account', access: 'access', privacy: 'privacy',
  terms: 'terms', cookies: 'cookies', sandboxPay: 'sandbox-pay',
};

/** Ancla de la sección de contacto dentro de la página de empresa. */
export const CONTACT_ANCHOR = 'contacto';
/** Ancla del buscador del catálogo (los íconos de búsqueda de las cabeceras llevan aquí). */
export const SEARCH_ANCHOR = 'buscar';

/** URL pública: href('es','product','CIG-053') → /es/catalogo/CIG-053. */
export function href(lang: Lang, key: RouteKey, param?: string, query?: Record<string, string | undefined>): string {
  let path = `/${lang}`;
  if (key !== 'home') {
    path += `/${SEGMENTS[KEY_SEGMENT[key]]![lang]}`;
    if (param) path += `/${encodeURIComponent(param)}`;
  }
  if (query) {
    const qs = new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== '') as [string, string][]);
    const s = qs.toString();
    if (s) path += `?${s}`;
  }
  return path;
}

export const contactHref = (lang: Lang) => `${href(lang, 'company')}#${CONTACT_ANCHOR}`;
export const searchHref = (lang: Lang) => `${href(lang, 'catalog')}#${SEARCH_ANCHOR}`;

/** El segmento interno de un segmento público («catalogo» o «catalog» → «catalog»); null si no existe. */
export function internalSegment(seg: string): string | null {
  for (const [internal, pub] of Object.entries(SEGMENTS)) if (pub.es === seg || pub.en === seg) return internal;
  return null;
}

/**
 * La misma página en el otro idioma, con su consulta (filtros) y ancla: el producto, los filtros y la
 * cesta (que vive en el servidor) se conservan al cambiar de idioma.
 */
export function switchLangPath(pathWithQuery: string, to: Lang): string {
  const m = /^([^?#]*)(\?[^#]*)?(#.*)?$/.exec(pathWithQuery)!;
  const parts = (m[1] || '/').split('/').filter(Boolean);
  if (parts[0] === 'es' || parts[0] === 'en') parts.shift();
  if (parts[0]) {
    const internal = internalSegment(parts[0]);
    if (internal) parts[0] = SEGMENTS[internal]![to];
  }
  return `/${[to, ...parts].join('/')}${m[2] ?? ''}${m[3] ?? ''}`;
}

/** Destino interno seguro para volver tras el acceso 21+ («/es/catalogo?q=6x52»); si no, el inicio. */
export function safeNext(next: string | null | undefined, lang: Lang): string {
  if (!next || !/^\/(es|en)(\/|$|\?|#)/.test(next) || next.startsWith('//') || /[\r\n\\]/.test(next)) return `/${lang}`;
  const seg = next.split(/[/?#]/)[2];
  if (seg && (seg === SEGMENTS.access!.es || seg === SEGMENTS.access!.en)) return `/${lang}`;
  return next;
}
