// A. Acceso 21+. Las páginas para ver se sirven con el aviso ENCIMA (el contenido está en la página y Google lo
// indexa) y al confirmar se queda en la misma ruta; las de compra siguen llevando al acceso. Denegación y teclado.
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { isMobile, view } from './helpers';

/** El aviso 21+ que está encima de la página (su diseño móvil o de escritorio). */
const gate = (page: Page, info: TestInfo) => page.locator(`#age-overlay [data-layout="${isMobile(info) ? 'mobile' : 'desktop'}"]`);

test('A · enlace profundo → la ficha con el aviso encima → confirmar con teclado → la misma ficha', async ({ page }, info) => {
  await page.goto('/es/catalogo/CIG-067');
  await expect(page).toHaveURL(/\/es\/catalogo\/CIG-067$/);
  const confirm = gate(page, info).locator('button[name="answer"][value="yes"]');
  await expect(confirm).toBeVisible();
  // La ficha ya está en la página, debajo del aviso, pero inerte (ni foco ni clics).
  await expect(page.getByTestId('product-sku').first()).toContainText('CIG-067');
  // Solo teclado: tabular hasta «Sí» y pulsar Enter (el foco no se escapa a la página de debajo).
  let reached = false;
  for (let i = 0; i < 25 && !reached; i++) {
    await page.keyboard.press('Tab');
    reached = await confirm.evaluate((el) => el === document.activeElement);
    expect(await page.evaluate(() => !!document.activeElement?.closest('[inert]'))).toBe(false);
  }
  expect(reached, '«Sí» alcanzable con Tab').toBe(true);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/es\/catalogo\/CIG-067$/);
  await expect(page.locator('#age-overlay')).toHaveCount(0);
  await expect(view(page, info).getByTestId('product-sku').first()).toContainText('CIG-067');
  // La confirmación dura la sesión: otra ruta ya no lleva el aviso.
  await page.goto('/es/catalogo?cat=mazos&q=6x52');
  await expect(page).toHaveURL(/\/es\/catalogo\?/);
  await expect(page.locator('#age-overlay')).toHaveCount(0);
});

test('A · Google ve la ficha: 200 con el contenido, sin redirección', async ({ request }) => {
  const r = await request.get('/es/catalogo/CIG-067', { maxRedirects: 0 });
  expect(r.status()).toBe(200);
  const html = await r.text();
  expect(html).toContain('CIG-067');
  expect(html).toContain('id="age-overlay"');
});

test('A · el aviso conserva los filtros del catálogo', async ({ page }, info) => {
  await page.goto('/es/catalogo?q=6x52&cat=mazos');
  await gate(page, info).locator('button[name="answer"][value="yes"]').click();
  await expect(page.locator('#age-overlay')).toHaveCount(0);
  const url = new URL(page.url());
  expect(url.pathname).toBe('/es/catalogo');
  expect(url.searchParams.get('q')).toBe('6x52');
  expect(url.searchParams.get('cat')).toBe('mazos');
});

test('A · «No» deja el estado neutro sin catálogo, y una sesión nueva vuelve a preguntar', async ({ browser, page }, info) => {
  await page.goto('/es/catalogo/CIG-067');
  const deny = gate(page, info).locator('button[name="answer"][value="no"]');
  await deny.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/es\/acceso\?denied=1/);
  await expect(view(page, info).locator('button[name="answer"]')).toHaveCount(0);
  await expect(view(page, info).locator('a[href*="/catalogo"]')).toHaveCount(0);
  // Volver al catálogo en esa sesión: el aviso encima sigue en estado neutro, sin responder ni enlaces al catálogo.
  await page.goto('/es/catalogo');
  await expect(page.locator('#age-overlay')).toHaveCount(1);
  await expect(gate(page, info).locator('button[name="answer"]')).toHaveCount(0);
  // (el selector ES/EN del aviso lleva a esta misma página en el otro idioma, con el aviso: no cuenta como entrada)
  await expect(gate(page, info).locator('a[href*="/catalogo"]:not([data-lang-link])')).toHaveCount(0);
  // Navegador nuevo (sesión nueva): vuelve a preguntar.
  const ctx = await browser.newContext();
  const p2 = await ctx.newPage();
  await p2.goto('http://localhost:3300/es/catalogo/CIG-067');
  await expect(p2.locator('#age-overlay button[name="answer"][value="yes"]').first()).toBeAttached();
  await ctx.close();
});

test('A · las políticas no llevan aviso; las rutas de compra siguen yendo al acceso y la API lo exige', async ({ page }) => {
  await page.goto('/es/privacidad');
  await expect(page).toHaveURL(/\/es\/privacidad$/);
  await expect(page.locator('#age-overlay')).toHaveCount(0);
  await page.goto('/en/cart');
  await expect(page).toHaveURL(/\/en\/access\?next=/);
  const r = await page.request.post('/api/cart', { data: { action: 'add', sku: 'CIG-053', qty: 1 } });
  expect(r.status()).toBe(403);
});
