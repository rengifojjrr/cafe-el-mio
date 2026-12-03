// F. Pedido de prueba completo: registro, rechazo de pago y reintento sin duplicados, destino no habilitado,
// y ninguna compra figura como pagada por volver a una URL. Pago de PRUEBA local (no cobra).
import { expect, test, type Locator, type Page } from '@playwright/test';
import { devState, isMobile, passGate, view } from './helpers';

test.beforeEach(async ({ context }) => passGate(context));

async function addToCart(page: Page, sku: string, qty: number) {
  const r = await page.request.post('/api/cart', { data: { action: 'add', sku, qty }, headers: { origin: 'http://localhost:3300' } });
  expect(r.ok()).toBeTruthy();
}

async function fillDetails(v: Locator, p: string, state: string) {
  await v.locator(`#${p}-co-name`).fill('Carlos Prueba');
  await v.locator(`#${p}-co-email`).fill('carlos.prueba@example.com');
  await v.locator(`#${p}-co-phone`).fill('+1 305 555 0100');
  await v.locator(`#${p}-co-line1`).fill('100 Test Ave');
  await v.locator(`#${p}-co-city`).fill('Doral');
  await v.locator(`#${p}-co-state`).selectOption(state);
  await v.locator(`#${p}-co-zip`).fill('33172');
  await v.locator(`#${p}-co-dob`).fill('1980-05-10');
  await v.locator(`#${p}-co-ageConfirm`).check();
}

test('F · pedido de prueba: rechazo → reintento → pagado, una sola referencia', async ({ page, request }, info) => {
  const v = view(page, info);
  const p = isMobile(info) ? 'm' : 'd';
  await addToCart(page, 'CIG-053', 2);
  await addToCart(page, 'CIG-067', 1);
  await page.goto('/es/compra');
  await expect(v.getByTestId('test-mode-banner').first()).toBeVisible(); // entorno de prueba identificado
  await expect(v.getByTestId('checkout-subtotal')).toContainText('US$130');

  // Validación: enviar vacío marca errores y no avanza.
  await v.locator('form button[type="submit"]').first().click();
  await expect(v.locator(`#${p}-co-email`)).toHaveAttribute('aria-invalid', 'true');
  await fillDetails(v, p, 'FL');
  await v.locator('form button[type="submit"]').first().click();
  await expect(v.getByTestId('review-address')).toContainText('100 Test Ave');

  // Doble clic en confirmar: un solo pedido.
  const before = (await devState(request)).orders.length;
  await v.getByTestId('confirm-order').dblclick();
  await expect(page).toHaveURL(/\/es\/pago-de-prueba\/ps_/);
  const ref = (await v.getByTestId('sandbox-ref').first().textContent())!.trim();
  expect(ref).toMatch(/^TEST-[A-Z0-9]{6}$/);
  let s = await devState(request);
  expect(s.orders.length).toBe(before + 1);
  const o1 = s.orders.find((o) => o.ref === ref)!;
  expect(o1.env).toBe('test');
  expect(o1.status).toBe('pending_payment');
  expect(o1.total_cents).toBe(13000);
  expect(o1.units).toBe(3);

  // Volver a la página del pedido con una URL «de éxito» no lo marca como pagado.
  await page.goto(`/es/pedido/${ref}?status=paid&paid=1`);
  await expect(v.getByTestId('order-status')).not.toHaveAttribute('data-status', 'paid');
  await page.goBack();

  // Rechazo.
  await v.getByTestId('sandbox-decline').first().click();
  await expect(page).toHaveURL(new RegExp(`/es/pedido/${ref}$`));
  await expect(v.getByTestId('order-status')).toHaveAttribute('data-status', 'payment_failed');
  s = await devState(request);
  expect(s.orders.find((o) => o.ref === ref)!.status).toBe('payment_failed');
  // La cesta sigue intacta tras el rechazo.
  const cart = await (await page.request.get('/api/cart')).json();
  expect(cart.cart?.units ?? cart.units).toBe(3);

  // Reintento: mismo pedido, nueva sesión, aprobado.
  await v.getByTestId('order-pay').click();
  await expect(page).toHaveURL(/\/es\/pago-de-prueba\/ps_/);
  await expect(v.getByTestId('sandbox-ref').first()).toHaveText(ref);
  await v.getByTestId('sandbox-approve').first().click();
  await expect(page).toHaveURL(new RegExp(`/es/pedido/${ref}$`));
  await expect(v.getByTestId('order-status')).toHaveAttribute('data-status', 'paid');
  s = await devState(request);
  const mine = s.orders.filter((o) => o.ref === ref);
  expect(mine).toHaveLength(1);
  expect(mine[0]!.status).toBe('paid');
  expect(mine[0]!.payment_attempts).toBe(2);
  expect(s.orders.length).toBe(before + 1);
  expect(s.paymentEvents.filter((e) => e.order_ref === ref).map((e) => e.type).sort()).toEqual(['payment.failed', 'payment.succeeded']);
  // Lo pagado sale de la cesta.
  const after = await (await page.request.get('/api/cart')).json();
  expect(after.cart?.units ?? after.units).toBe(0);
});

test('F · destino no habilitado: no crea pedido y lo explica', async ({ page, request }, info) => {
  const v = view(page, info);
  const p = isMobile(info) ? 'm' : 'd';
  await addToCart(page, 'CIG-072', 1);
  await page.goto('/es/compra');
  await fillDetails(v, p, 'TX');
  const before = (await devState(request)).orders.length;
  await v.locator('form button[type="submit"]').first().click();
  await expect(v.getByText('Por ahora no enviamos a ese estado.').first()).toBeVisible();
  await expect(v.getByTestId('review-address')).toHaveCount(0);
  expect((await devState(request)).orders.length).toBe(before);
});

test('F · el pedido de otra persona no se puede ver', async ({ browser, page, request }, info) => {
  test.skip(isMobile(info), 'Comprobación de servidor: una vez basta.');
  const s = await devState(request);
  const someone = s.orders[0];
  test.skip(!someone, 'Sin pedidos previos en esta ejecución.');
  const ctx = await browser.newContext();
  await ctx.addCookies([{ name: 'tnc_age', value: 'yes', url: 'http://localhost:3300' }]);
  const other = await ctx.newPage();
  const r = await other.goto(`/es/pedido/${someone!.ref}`);
  expect(r!.status()).toBe(404);
  await ctx.close();
  void page;
});
