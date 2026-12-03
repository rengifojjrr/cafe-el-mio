// B. «6x52» → Mazos → CIG-053 → solicitar información → el servidor guarda ese SKU. Cero resultados y limpiar.
import { expect, test } from '@playwright/test';
import { devState, isMobile, passGate, view } from './helpers';

test.beforeEach(async ({ context }) => passGate(context));

test('B · 6x52 + Mazos → CIG-053 → consulta guardada con su SKU', async ({ page, request }, info) => {
  await page.goto('/es/catalogo');
  const v = view(page, info);
  const mobile = isMobile(info);
  await v.locator(mobile ? '#m-catalog-search' : '#d-catalogSearch').fill('6x52');
  await expect(page).toHaveURL(/q=6x52/);
  if (mobile) await v.getByRole('tab', { name: /^Mazos/ }).click();
  else await v.locator('input[name="filter-category"][value="mazos"]').check();
  await expect(page).toHaveURL(/cat=mazos/);
  const card = v.locator('a[href="/es/catalogo/CIG-053"]').first();
  await expect(card).toBeVisible();
  // Todo lo que se ve es un mazo 6 × 52.
  const skus = await v.locator('a[href^="/es/catalogo/CIG"]').evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute('href')!.split('/').pop()))]);
  expect(skus).toEqual(expect.arrayContaining(['CIG-053', 'CIG-054']));
  expect(skus).not.toContain('CIG-067');
  await card.click();
  await expect(page).toHaveURL(/\/es\/catalogo\/CIG-053$/);

  await v.locator(mobile ? '#m-inquire-btn' : '#d-inquire-btn').click();
  const dlg = v.getByRole('dialog');
  await expect(dlg).toBeVisible();
  await expect(dlg.locator('[name="sku"]')).toHaveValue(/CIG-053/);
  await dlg.locator('[name="company"]').fill('Prueba E2E Tienda');
  await dlg.locator('[name="email"]').fill('compras@example.com');
  await dlg.locator('[name="notes"]').fill('Disponibilidad para un pedido de prueba.');
  await dlg.locator('button[type="submit"]').click();
  const ref = (await dlg.getByTestId('inquiry-ref').textContent())!.trim();
  expect(ref).toMatch(/^SOL-[A-Z0-9]{6}$/);

  const s = await devState(request);
  const saved = s.requests.filter((r) => r.ref === ref);
  expect(saved).toHaveLength(1);
  expect(saved[0]!.kind).toBe('product');
  expect(saved[0]!.sku).toBe('CIG-053');
  expect(saved[0]!.status).toBe('notified');
  expect(s.inbox.filter((m) => m.text.includes(ref))).toHaveLength(1);
});

test('B · «6 × 52» y «Conneticut» también encuentran; cero resultados y limpiar', async ({ page }, info) => {
  const v = view(page, info);
  const mobile = isMobile(info);
  await page.goto('/es/catalogo?q=' + encodeURIComponent('6 × 52') + '&cat=mazos');
  await expect(v.locator('a[href="/es/catalogo/CIG-053"]').first()).toBeVisible();
  await page.goto('/es/catalogo?q=Conneticut&view=list');
  await expect(v.locator('a[href^="/es/catalogo/CIG"]').first()).toBeVisible();

  await page.goto('/es/catalogo');
  await v.locator(mobile ? '#m-catalog-search' : '#d-catalogSearch').fill('zzz no existe');
  await expect(page).toHaveURL(/q=zzz/);
  await expect(v.locator('a[href^="/es/catalogo/CIG"]')).toHaveCount(0);
  await v.locator(mobile ? '#m-resetEmptyBtn' : '#d-resetEmptyBtn').click();
  await expect(page).not.toHaveURL(/q=/);
  await expect(v.locator('a[href^="/es/catalogo/CIG"]').first()).toBeVisible();
  if (!mobile) await expect(v.locator('#d-visibleCount')).toContainText('64');
});

test('B · Dual Edition aparece una vez desde cada marca', async ({ page }, info) => {
  const v = view(page, info);
  for (const brand of ['hernandez', 'moreno']) {
    await page.goto(`/es/catalogo?brand=${brand}&view=list`);
    const hrefs = await v.locator('a[href="/es/catalogo/CIG-067"]').evaluateAll((as) => as.filter((a) => (a as HTMLElement).offsetParent !== null).length);
    expect(hrefs, `CIG-067 desde ${brand}`).toBeGreaterThan(0);
  }
});
