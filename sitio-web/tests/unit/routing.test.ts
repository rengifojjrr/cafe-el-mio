import { describe, expect, it } from 'vitest';
import { legacyTarget } from '@/middleware';
import { href, safeNext, switchLangPath } from '@/lib/paths';

describe('rutas por idioma', () => {
  it('URLs públicas', () => {
    expect(href('es', 'product', 'CIG-053')).toBe('/es/catalogo/CIG-053');
    expect(href('en', 'product', 'CIG0-070')).toBe('/en/catalog/CIG0-070');
    expect(href('es', 'catalog', undefined, { q: '6x52', cat: 'mazos' })).toBe('/es/catalogo?q=6x52&cat=mazos');
    expect(href('es', 'cart')).toBe('/es/cesta');
  });
  it('cambiar de idioma conserva producto, filtros y ancla', () => {
    expect(switchLangPath('/es/catalogo/CIG-067', 'en')).toBe('/en/catalog/CIG-067');
    expect(switchLangPath('/en/catalog?q=6x52&cat=mazos', 'es')).toBe('/es/catalogo?q=6x52&cat=mazos');
    expect(switchLangPath('/es/empresa#contacto', 'en')).toBe('/en/company#contacto');
    expect(switchLangPath('/es', 'en')).toBe('/en');
  });
  it('volver tras el acceso 21+: solo rutas internas', () => {
    expect(safeNext('/es/catalogo/CIG-067', 'es')).toBe('/es/catalogo/CIG-067');
    expect(safeNext('/es/catalogo?q=6x52&cat=mazos', 'es')).toBe('/es/catalogo?q=6x52&cat=mazos');
    expect(safeNext('https://evil.example/', 'es')).toBe('/es');
    expect(safeNext('//evil.example/es', 'es')).toBe('/es');
    expect(safeNext('/es/acceso?next=/es', 'es')).toBe('/es');
    expect(safeNext(null, 'en')).toBe('/en');
  });
});

describe('Direcciones de la tienda anterior (Odoo), sin llamar a Odoo', () => {
  const t = (p: string, s = '') => legacyTarget(p, new URLSearchParams(s), 'es');
  it('páginas', () => {
    expect(t('/es/shop')).toBe('/es/catalogo');
    expect(t('/es/inventary')).toBe('/es/catalogo');
    expect(t('/es/premium-brands')).toBe('/es/marcas');
    expect(t('/es/contactus')).toBe('/es/empresa#contacto');
    expect(t('/es/shop/category/bundles-2')).toBe('/es/catalogo?cat=mazos');
    expect(t('/es/shop/category/cigarros-premium-1')).toBe('/es/catalogo?cat=premium');
    expect(t('/es/shop', 'search=toro')).toBe('/es/catalogo?q=toro');
    expect(t('/es')).toBeNull();
    expect(t('/es/catalogo')).toBeNull();
  });
  it('fichas: el ID de Odoo con el mapa real (no se deduce del SKU)', () => {
    expect(t('/es/shop/cig-053-6x52-toro-5')).toBe('/es/catalogo/CIG-053');
    expect(t('/es/shop/cig-001-4x52-36')).toBe('/es/catalogo/CIG-001');
    expect(t('/shop/cig-001-4x52-36')).toBe('/es/catalogo/CIG-001');
    expect(t('/en/shop/anything-46')).toBe('/en/catalog/CIG-067');
    expect(t('/es/shop/desconocido-99999')).toBe('/es/catalogo');
  });
});

describe('acceso 21+: aviso encima o redirección', async () => {
  const { ageGate } = await import('@/lib/age');
  it('las páginas para ver llevan el aviso encima (Google ve el contenido); las de compra redirigen', () => {
    expect(ageGate(null, undefined)).toBe('overlay');
    expect(ageGate('catalog', undefined)).toBe('overlay');
    expect(ageGate('brands', undefined)).toBe('overlay');
    for (const k of ['cart', 'checkout', 'order', 'account', 'sandbox-pay']) expect(ageGate(k, undefined)).toBe('redirect');
  });
  it('«No» deja el estado neutro encima; las políticas y el acceso no lo llevan; «Sí» lo quita', () => {
    expect(ageGate('catalog', 'no')).toBe('denied');
    expect(ageGate('cart', 'no')).toBe('redirect');
    for (const k of ['access', 'privacy', 'terms', 'cookies']) expect(ageGate(k, undefined)).toBe(null);
    expect(ageGate('catalog', 'yes')).toBe(null);
    expect(ageGate('cart', 'yes')).toBe(null);
  });
});

describe('dominios de marca → la tienda', async () => {
  const { hostRedirect, MAIN_ORIGIN } = await import('@/lib/hosts');
  it('hfcigars.com abre la ficha de su marca, en el idioma del visitante', () => {
    expect(hostRedirect('hfcigars.com', '/', '', 'es')).toBe(`${MAIN_ORIGIN}/es/marcas/hernandez-family-cigars`);
    expect(hostRedirect('www.hfcigars.com', '/', '', 'en')).toBe(`${MAIN_ORIGIN}/en/brands/hernandez-family-cigars`);
    expect(hostRedirect('HFCigars.com:443', '/', '', 'es')).toBe(`${MAIN_ORIGIN}/es/marcas/hernandez-family-cigars`);
  });
  it('cualquier otra ruta pasa igual a la tienda', () => {
    expect(hostRedirect('hfcigars.com', '/en/catalog', '?q=6x52', 'es')).toBe(`${MAIN_ORIGIN}/en/catalog?q=6x52`);
  });
  it('la tienda y sus pruebas se sirven aquí', () => {
    expect(hostRedirect('www.tobacconationalcompany.com', '/', '', 'es')).toBeNull();
    expect(hostRedirect('localhost:3000', '/', '', 'es')).toBeNull();
    expect(hostRedirect('tobacco-national-company.vercel.app', '/es', '', 'es')).toBeNull();
    expect(hostRedirect(null, '/', '', 'es')).toBeNull();
    expect(hostRedirect('hfcigars.com.evil.example', '/', '', 'es')).toBeNull();
  });
});
