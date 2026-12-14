// robots.txt y sitemap.xml. Mientras ALLOW_INDEXING no sea «true», robots.txt cierra todo (igual que la etiqueta noindex
// del layout) y el sitemap sale vacío. Con el sitio abierto a buscadores: todo lo público en los dos idiomas, cada página
// con su par del otro idioma (hreflang); fuera la cesta, la compra, los pedidos, la cuenta, el pago de prueba y la API.
import type { MetadataRoute } from 'next';
import { LANGS } from './i18n';
import { href, type RouteKey } from './paths';

export const PRIVATE_ROUTES: RouteKey[] = ['cart', 'checkout', 'order', 'account', 'sandboxPay'];
export const PUBLIC_ROUTES: RouteKey[] = ['home', 'catalog', 'brands', 'wholesale', 'company', 'privacy', 'terms', 'cookies'];

export function robotsFor(allow: boolean, siteUrl: string): MetadataRoute.Robots {
  if (!allow) return { rules: { userAgent: '*', disallow: '/' } };
  const disallow = ['/api/', ...LANGS.flatMap((l) => PRIVATE_ROUTES.map((k) => href(l, k)))];
  return { rules: { userAgent: '*', allow: '/', disallow }, sitemap: `${siteUrl}/sitemap.xml` };
}

export function sitemapFor(allow: boolean, siteUrl: string, skus: readonly string[], brandSlugs: readonly string[]): MetadataRoute.Sitemap {
  if (!allow) return [];
  const pages: [RouteKey, string | undefined][] = [
    ...PUBLIC_ROUTES.map((k): [RouteKey, undefined] => [k, undefined]),
    ...brandSlugs.map((s): [RouteKey, string] => ['brand', s]),
    ...skus.map((s): [RouteKey, string] => ['product', s]),
  ];
  return pages.flatMap(([k, p]) =>
    LANGS.map((l) => ({
      url: siteUrl + href(l, k, p),
      alternates: { languages: Object.fromEntries(LANGS.map((o) => [o, siteUrl + href(o, k, p)])) },
      changeFrequency: k === 'product' || k === 'catalog' ? ('weekly' as const) : ('monthly' as const),
      priority: k === 'home' ? 1 : k === 'catalog' || k === 'brands' || k === 'brand' ? 0.8 : k === 'product' ? 0.6 : 0.3,
    })),
  );
}
