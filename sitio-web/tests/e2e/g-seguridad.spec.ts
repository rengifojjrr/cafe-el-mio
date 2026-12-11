// G. Punto 11 de docs/SEGURIDAD.md: la tienda sale con su política de contenido. Los scripts de Next corren
// (la página funciona: se agrega a la cesta), ningún recurso propio choca con la política, y un script
// metido en la página (lo que haría un XSS) no corre.
import { expect, test, type Page } from '@playwright/test';
import { isMobile, passGate, view } from './helpers';

test.beforeEach(async ({ context, page }) => {
  await passGate(context);
  await page.addInitScript(() => {
    (window as unknown as { __bloqueos: string[] }).__bloqueos = [];
    document.addEventListener('securitypolicyviolation', (e) => (window as unknown as { __bloqueos: string[] }).__bloqueos.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
});
const bloqueos = (page: Page) => page.evaluate(() => (window as unknown as { __bloqueos: string[] }).__bloqueos);

test('G · con la política puesta la tienda funciona y no choca con ella', async ({ page }, info) => {
  const v = view(page, info);
  const p = isMobile(info) ? 'm' : 'd';
  for (const path of ['/es', '/es/catalogo', '/en/catalog', '/es/marcas', '/es/empresa']) {
    const res = await page.goto(path);
    const csp = res!.headers()['content-security-policy'];
    expect(csp, path).toMatch(/(^|; )script-src 'self' 'nonce-[^']+'(;|$)/);
    await page.waitForLoadState('networkidle');
    expect(await bloqueos(page), path).toEqual([]);
  }
  // Los scripts de Next corren: la página reacciona.
  await page.goto('/es/catalogo/CIG-053');
  await v.locator(`#${p}-add-to-cart-btn`).click();
  await expect.poll(async () => Number((await v.getByTestId('cart-count').first().textContent())?.trim() || '0')).toBe(1);
  expect(await bloqueos(page)).toEqual([]);
});

test('G · un script metido en la página no corre', async ({ page }) => {
  await page.goto('/es/catalogo');
  const corrio = await page.evaluate(async () => {
    const s = document.createElement('script');
    s.textContent = 'window.__inyectado = 1';
    document.body.append(s);
    const img = document.createElement('img');
    img.setAttribute('src', 'x');
    img.setAttribute('onerror', 'window.__inyectado = 2');
    document.body.append(img);
    // Como llegaría de verdad un XSS guardado: HTML con código dentro de un dato.
    const div = document.createElement('div');
    div.innerHTML = '<img src="y" onerror="window.__inyectado = 3"><svg onload="window.__inyectado = 4"></svg>';
    document.body.append(div);
    await new Promise((r) => setTimeout(r, 300));
    return (window as unknown as { __inyectado?: number }).__inyectado ?? null;
  });
  expect(corrio).toBeNull();
  expect((await bloqueos(page)).some((b) => b.startsWith('script-src'))).toBe(true);
});
