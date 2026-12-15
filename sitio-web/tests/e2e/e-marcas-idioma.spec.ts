// E. Moreno → Dual Edition → cambiar a EN → conserva SKU y cesta. Las 64 fichas, cabecera, pie, menú
// móvil y ningún recurso roto o externo.
import { readFileSync } from 'node:fs';
import { expect, test, type Locator } from '@playwright/test';
import { isMobile, passGate, view, watchResources } from './helpers';

test.beforeEach(async ({ context }) => passGate(context));

const SKUS: string[] = JSON.parse(readFileSync('db/seed-products.json', 'utf8')).map((p: { sku: string }) => p.sku);

async function headerCount(v: Locator): Promise<number> {
  const c = v.getByTestId('cart-count').first();
  if ((await c.count()) === 0) return 0;
  return Number((await c.textContent())?.trim() || '0');
}

test('E · Moreno → Dual Edition → EN conserva SKU y cesta', async ({ page }, info) => {
  const v = view(page, info);
  const mobile = isMobile(info);
  const res = watchResources(page);
  await page.goto('/es/marcas');
  await v.locator('a[href="/es/marcas/moreno"]').first().click();
  await expect(page).toHaveURL(/\/es\/marcas\/moreno$/);
  const moreno = await v.locator('a[href^="/es/catalogo/CIG"]').evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute('href')!.split('/').pop()))].sort());
  expect(moreno).toEqual(['CIG-067', 'CIG-072']);
  await v.locator('a[href="/es/catalogo/CIG-067"]').first().click();
  await expect(page).toHaveURL(/\/es\/catalogo\/CIG-067$/);
  await v.locator(`#${mobile ? 'm' : 'd'}-add-to-cart-btn`).click();
  await expect.poll(() => headerCount(v)).toBe(1);

  if (mobile) await v.locator('#m-menu-open-btn').click();
  await v.locator('a[data-lang-link="en"]').first().click();
  await expect(page).toHaveURL(/\/en\/catalog\/CIG-067$/);
  await expect(v.getByTestId('product-sku').first()).toContainText('CIG-067');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(await headerCount(v)).toBe(1);
  await page.goto('/en/cart');
  await expect(v.getByTestId('cart-subtotal')).toHaveText(/^(US\$)?50$/);
  expect(res.broken).toEqual([]);
  expect(res.external).toEqual([]);
});

test('E · el cambio de idioma conserva filtros del catálogo', async ({ page }, info) => {
  const v = view(page, info);
  await page.goto('/es/catalogo?q=6x52&cat=mazos');
  if (isMobile(info)) await v.locator('#m-menu-open-btn').click();
  await v.locator('a[data-lang-link="en"]').first().click();
  await expect(page).toHaveURL(/\/en\/catalog\?/);
  const u = new URL(page.url());
  expect(u.searchParams.get('q')).toBe('6x52');
  expect(u.searchParams.get('cat')).toBe('mazos');
});

test('E · las 64 fichas en ES y EN responden con su SKU, sin textos de ejemplo', async ({ request }, info) => {
  test.skip(isMobile(info), 'Comprobación de servidor: una vez basta.');
  expect(SKUS).toHaveLength(64);
  for (const lang of ['es', 'en'] as const) {
    for (const sku of SKUS) {
      const r = await request.get(`/${lang}/${lang === 'es' ? 'catalogo' : 'catalog'}/${sku}`, { headers: { cookie: 'tnc_age=yes' } });
      expect(r.status(), `${lang} ${sku}`).toBe(200);
      const html = await r.text();
      expect(html, sku).toContain(sku);
      for (const banned of ['Mazo Clásico 20', 'Hernandez Family Reserve', 'Caja · 20 uds', 'menos de 24 horas', 'lorem']) expect(html, `${sku}: ${banned}`).not.toContain(banned);
    }
  }
});

test('E · enlaces de cabecera, pie y menú móvil sin rotos ni recursos externos', async ({ page, request }, info) => {
  const v = view(page, info);
  const res = watchResources(page);
  const pages = ['/es', '/es/catalogo', '/es/catalogo/CIG-053', '/es/marcas', '/es/mayoristas', '/es/empresa', '/es/cesta', '/en', '/en/brands/dual-edition', '/es/cuenta', '/es/privacidad', '/es/cookies'];
  const links = new Set<string>();
  for (const p of pages) {
    await page.goto(p);
    await page.waitForLoadState('networkidle');
    const hrefs = await v.locator('a[href^="/"]').evaluateAll((as) => as.map((a) => a.getAttribute('href')!));
    hrefs.forEach((h) => links.add(h.split('#')[0]!));
  }
  if (isMobile(info)) {
    await page.goto('/es');
    await v.locator('#m-menu-open-btn').click();
    // El cajón cerrado queda fuera de pantalla e «inert» (sin foco ni lectura); abierto, no.
    const drawer = v.locator('#m-side-drawer, #m-mobile-drawer').first();
    await expect(drawer).not.toHaveAttribute('inert', /.*/);
    await expect(drawer.locator('a[href="/es/catalogo"]').first()).toBeInViewport();
    await page.keyboard.press('Escape');
    await expect(drawer).toHaveAttribute('inert', /.*/);
    await expect(drawer.locator('a[href="/es/catalogo"]').first()).not.toBeInViewport();
  }
  for (const l of links) {
    if (!l) continue;
    const r = await request.get(l, { headers: { cookie: 'tnc_age=yes' }, maxRedirects: 5 });
    expect(r.status(), l).toBeLessThan(400);
  }
  expect(res.broken).toEqual([]);
  expect(res.external).toEqual([]);
});

test('E · direcciones de la tienda anterior y 404', async ({ request }, info) => {
  test.skip(isMobile(info), 'Comprobación de servidor: una vez basta.');
  const r1 = await request.get('/es/shop', { maxRedirects: 0 });
  expect(r1.status()).toBe(308);
  expect(r1.headers().location).toMatch(/\/es\/catalogo$/);
  const r2 = await request.get('/es/shop/category/bundles-2', { maxRedirects: 0 });
  expect(r2.headers().location).toMatch(/\/es\/catalogo\?cat=mazos$/);
  // Ficha antigua: el ID de Odoo (36) es CIG-001 según el mapa real; nunca se deduce del número.
  const r5 = await request.get('/es/shop/cig-001-4x52-36', { maxRedirects: 0 });
  expect(r5.status()).toBe(308);
  expect(r5.headers().location).toMatch(/\/es\/catalogo\/CIG-001$/);
  const r3 = await request.get('/es/catalogo/NO-EXISTE', { headers: { cookie: 'tnc_age=yes' } });
  expect(r3.status()).toBe(404);
  const r4 = await request.get('/es/no-existe-esta-pagina', { headers: { cookie: 'tnc_age=yes' } });
  expect(r4.status()).toBe(404);
});

test('E · el equipo abre la app de gestión desde el pie y desde Cuenta', async ({ page }, info) => {
  const v = view(page, info);
  const APP = 'https://rengifojjrr.github.io/cafe-el-mio/gestion/';
  // En móvil, catálogo y cesta no tienen pie (así es el diseño): ahí la entrada es Cuenta.
  const conPie = isMobile(info)
    ? ['/es', '/es/marcas', '/es/catalogo/CIG-053', '/es/mayoristas', '/es/empresa', '/es/privacidad']
    : ['/es', '/es/catalogo', '/es/catalogo/CIG-053', '/es/marcas', '/es/mayoristas', '/es/empresa', '/es/cesta', '/es/privacidad'];
  for (const p of conPie) {
    await page.goto(p);
    const pie = v.locator(`a[href="${APP}"]`).last();
    await expect(pie, p).toHaveText('Acceso del equipo');
    await expect(pie, p).toHaveAttribute('rel', /nofollow/);
  }
  await page.goto('/en');
  await expect(v.locator(`a[href="${APP}"]`).last()).toHaveText('Team access');

  await page.goto('/es/cuenta');
  const boton = v.locator(`[data-team-app] a[href="${APP}"]`);
  await expect(boton).toBeVisible();
  await expect(boton).toContainText('Abrir la app de gestión');
  await page.goto('/en/account');
  await expect(v.locator(`[data-team-app] a[href="${APP}"]`)).toContainText('Open the management app');
});

test('E · fotos de Miguel: galería de cada marca, portada, oficio y cajas enteras', async ({ page }, info) => {
  const v = view(page, info);
  const res = watchResources(page);
  const cargadas = async (imgs: Locator) => {
    for (const img of await imgs.all()) {
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => img.evaluate((e) => (e as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    }
  };
  await page.goto('/es/marcas/hernandez-family-cigars');
  await expect(v.locator('[data-brand-gallery="hernandez"] img')).toHaveCount(4);
  await expect(v.locator('[data-brand-gallery="hernandez"] img').first()).toHaveAttribute('alt', /Hernandez Family Cigars/);
  await cargadas(v.locator('[data-brand-gallery] img'));
  await page.goto('/en/brands/moreno');
  await expect(v.locator('[data-brand-gallery="moreno"] img')).toHaveCount(5);
  await expect(v.locator('[data-brand-gallery="moreno"] figcaption')).toContainText('The items you can order are listed below.');
  await cargadas(v.locator('[data-brand-gallery] img'));
  // El índice de marcas no repite las galerías.
  await page.goto('/es/marcas');
  await expect(v.locator('[data-brand-gallery]')).toHaveCount(0);
  // Portada (las dos cajas Sunrise) y «Origen y oficio» (el torcedor).
  await page.goto('/es');
  await expect(v.locator('img[src="/img/fotos/cajas-sunrise-habano-y-negra.webp"]')).toHaveCount(2);
  await expect(v.locator('img[src="/img/fotos/torcedor-manos.webp"]')).toHaveCount(1);
  await cargadas(v.locator('img[src^="/img/fotos/"]'));
  // La caja va entera sobre blanco y su texto describe la caja.
  await page.goto('/es/catalogo/CIG-068');
  const caja = v.locator('img[src="/img/products/CIG-068-sunrise-habano.webp"]').first();
  await expect(caja).toHaveAttribute('alt', 'Caja Hernandez Family Cigars Sunrise Habano, Toro 6 × 52, con un puro encima');
  await expect(caja).toHaveClass(/object-contain/);
  expect(res.broken).toEqual([]);
  expect(res.external).toEqual([]);
});
