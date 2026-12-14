import { describe, expect, it } from 'vitest';
import { BRANDS } from '@/lib/brands';
import { PUBLIC_ROUTES, robotsFor, sitemapFor } from '@/lib/seo';

const SITE = 'https://www.tobacconationalcompany.com';

describe('robots.txt', () => {
  it('cerrado mientras no se publica: nada se indexa y no anuncia el sitemap', () => {
    const r = robotsFor(false, SITE);
    expect(r.rules).toEqual({ userAgent: '*', disallow: '/' });
    expect(r.sitemap).toBeUndefined();
  });
  it('abierto: todo menos cesta, compra, pedidos, cuenta, pago de prueba y la API, en los dos idiomas', () => {
    const r = robotsFor(true, SITE);
    const rule = r.rules as { allow: string; disallow: string[] };
    expect(rule.allow).toBe('/');
    for (const p of ['/api/', '/es/cesta', '/en/cart', '/es/compra', '/en/checkout', '/es/pedido', '/en/order', '/es/cuenta', '/en/account', '/es/pago-de-prueba', '/en/test-payment'])
      expect(rule.disallow).toContain(p);
    expect(rule.disallow).not.toContain('/es/catalogo');
    expect(r.sitemap).toBe(`${SITE}/sitemap.xml`);
  });
});

describe('sitemap.xml', () => {
  it('vacío mientras no se publica', () => {
    expect(sitemapFor(false, SITE, ['CIG-001'], ['moreno'])).toEqual([]);
  });
  it('cada página en los dos idiomas, con su par del otro idioma, y nada privado', () => {
    const s = sitemapFor(true, SITE, ['CIG-001', 'CIG-067'], BRANDS.map((b) => b.slug));
    expect(s).toHaveLength((PUBLIC_ROUTES.length + BRANDS.length + 2) * 2);
    const ficha = s.find((e) => e.url === `${SITE}/es/catalogo/CIG-001`);
    expect(ficha?.alternates?.languages).toEqual({ es: `${SITE}/es/catalogo/CIG-001`, en: `${SITE}/en/catalog/CIG-001` });
    expect(s.map((e) => e.url)).toContain(`${SITE}/en/brands/moreno`);
    expect(s.map((e) => e.url)).toContain(`${SITE}/es`);
    for (const e of s) expect(e.url).not.toMatch(/cesta|cart|compra|checkout|pedido|order|cuenta|account|prueba|test-payment|\/api\//);
  });
});

describe('verificación de Google Search Console', () => {
  it('el archivo google….html no pasa por el filtro de edad ni por la redirección al idioma', async () => {
    const { config: mw } = await import('@/middleware');
    const re = new RegExp(`^${mw.matcher[0]}$`);
    expect(re.test('/google648aa6e6ab660f72.html')).toBe(false);
    expect(re.test('/robots.txt')).toBe(false);
    expect(re.test('/es/catalogo')).toBe(true);
  });
});
