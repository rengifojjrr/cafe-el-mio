// A. Enlace directo a CIG-067 → acceso 21+ → confirmar → misma ficha. Denegación y teclado.
import { expect, test } from '@playwright/test';
import { view } from './helpers';

test('A · enlace profundo → acceso → confirmar con teclado → la misma ficha', async ({ page }, info) => {
  await page.goto('/es/catalogo/CIG-067');
  await expect(page).toHaveURL(/\/es\/acceso\?next=/);
  const v = view(page, info);
  const confirm = v.locator('button[name="answer"][value="yes"]');
  await expect(confirm).toBeVisible();
  // Solo teclado: tabular hasta «Sí» y pulsar Enter.
  let reached = false;
  for (let i = 0; i < 25 && !reached; i++) {
    await page.keyboard.press('Tab');
    reached = await confirm.evaluate((el) => el === document.activeElement);
  }
  expect(reached, '«Sí» alcanzable con Tab').toBe(true);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/es\/catalogo\/CIG-067$/);
  await expect(v.getByTestId('product-sku').first()).toContainText('CIG-067');
  // La confirmación dura la sesión: otra ruta ya no pide acceso.
  await page.goto('/es/catalogo?cat=mazos&q=6x52');
  await expect(page).toHaveURL(/\/es\/catalogo\?/);
});

test('A · el acceso conserva filtros válidos del catálogo', async ({ page }, info) => {
  await page.goto('/es/catalogo?q=6x52&cat=mazos');
  await expect(page).toHaveURL(/\/es\/acceso\?next=/);
  await view(page, info).locator('button[name="answer"][value="yes"]').click();
  await expect(page).toHaveURL(/\/es\/catalogo\?/);
  const url = new URL(page.url());
  expect(url.searchParams.get('q')).toBe('6x52');
  expect(url.searchParams.get('cat')).toBe('mazos');
});

test('A · «No» muestra el estado neutro sin catálogo, y una sesión nueva vuelve a preguntar', async ({ browser, page }, info) => {
  await page.goto('/es/catalogo/CIG-067');
  const v = view(page, info);
  const deny = v.locator('button[name="answer"][value="no"]');
  await deny.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/es\/acceso\?denied=1/);
  await expect(v.locator('button[name="answer"]')).toHaveCount(0);
  await expect(v.locator('a[href*="/catalogo"]')).toHaveCount(0);
  // Intentar entrar de nuevo durante esa sesión: sigue denegado.
  await page.goto('/es/catalogo');
  await expect(page).toHaveURL(/\/es\/acceso\?denied=1/);
  // Navegador nuevo (sesión nueva): vuelve a pedir confirmación.
  const ctx = await browser.newContext();
  const p2 = await ctx.newPage();
  await p2.goto('http://localhost:3300/es/catalogo/CIG-067');
  await expect(p2).toHaveURL(/\/es\/acceso\?next=/);
  await ctx.close();
});

test('A · las políticas no exigen acceso; las rutas de compra sí', async ({ page }) => {
  await page.goto('/es/privacidad');
  await expect(page).toHaveURL(/\/es\/privacidad$/);
  await page.goto('/en/cart');
  await expect(page).toHaveURL(/\/en\/access\?next=/);
  const r = await page.request.post('/api/cart', { data: { action: 'add', sku: 'CIG-053', qty: 1 } });
  expect(r.status()).toBe(403);
});
