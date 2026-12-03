// C. 2 × CIG-053 (US$40) + 1 × CIG-067 (US$50) → 3 unidades, US$130 → recarga → 053 a 1 → 2 u., US$90 →
// eliminar ambas → cesta vacía y contador 0. Todo desde la interfaz.
import { expect, test, type Locator } from '@playwright/test';
import { isMobile, passGate, view } from './helpers';

test.beforeEach(async ({ context }) => passGate(context));

async function headerCount(v: Locator): Promise<number> {
  const c = v.getByTestId('cart-count').first();
  if ((await c.count()) === 0) return 0;
  return Number((await c.textContent())?.trim() || '0');
}

test('C · cantidades, importes, recarga, reducir y vaciar', async ({ page }, info) => {
  const v = view(page, info);
  const p = isMobile(info) ? 'm' : 'd';
  await page.goto('/es/cesta');
  await expect(v.getByTestId('cart-empty')).toBeVisible(); // visitante nuevo: cesta vacía
  expect(await headerCount(v)).toBe(0);

  await page.goto('/es/catalogo/CIG-053');
  await v.locator(`#${p}-qty-plus`).click(); // 2
  await v.locator(`#${p}-add-to-cart-btn`).click();
  await expect.poll(() => headerCount(v)).toBe(2);
  await page.goto('/es/catalogo/CIG-067');
  await v.locator(`#${p}-add-to-cart-btn`).click();
  await expect.poll(() => headerCount(v)).toBe(3);

  await page.goto('/es/cesta');
  await expect(v.getByTestId('cart-title-count')).toContainText('3');
  await expect(v.getByTestId('cart-subtotal')).toHaveText(/^(US\$)?130$/);
  await page.reload();
  await expect(v.getByTestId('cart-title-count')).toContainText('3');
  await expect(v.getByTestId('cart-subtotal')).toHaveText(/^(US\$)?130$/);
  // El contador de la cabecera coincide en otra página (la cesta móvil no lleva contador en su cabecera).
  await page.goto('/es/catalogo');
  expect(await headerCount(v)).toBe(3);
  await page.goto('/es/cesta');

  await v.getByRole('button', { name: 'Disminuir cantidad de CIG-053' }).click();
  await expect(v.getByTestId('cart-title-count')).toContainText('2');
  await expect(v.getByTestId('cart-subtotal')).toHaveText(/^(US\$)?90$/);
  await expect(v.getByRole('button', { name: 'Disminuir cantidad de CIG-053' })).toBeDisabled(); // no baja de 1

  // El mismo total en el catálogo (otra página) y tras recargar.
  await page.goto('/es/catalogo');
  expect(await headerCount(v)).toBe(2);
  await page.goto('/es/cesta');
  await v.getByRole('button', { name: 'Eliminar CIG-053' }).click();
  await v.getByRole('button', { name: 'Eliminar CIG-067' }).click();
  await expect(v.getByTestId('cart-empty')).toBeVisible();
  await page.reload();
  await expect(v.getByTestId('cart-empty')).toBeVisible();
  await page.goto('/es/catalogo');
  expect(await headerCount(v)).toBe(0);
});

test('C · añadir el mismo SKU acumula y la cesta es del servidor (otra pestaña la ve)', async ({ page, context }, info) => {
  const v = view(page, info);
  const p = isMobile(info) ? 'm' : 'd';
  await page.goto('/es/catalogo/CIG-072');
  await v.locator(`#${p}-add-to-cart-btn`).click();
  await expect.poll(() => headerCount(v)).toBe(1);
  await v.locator(`#${p}-add-to-cart-btn`).click();
  await expect.poll(() => headerCount(v)).toBe(2);
  const other = await context.newPage();
  await other.goto('/en/cart');
  const ov = view(other, info);
  await expect(ov.getByTestId('cart-subtotal')).toHaveText(/^(US\$)?50$/);
  await other.close();
});
