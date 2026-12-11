// Punto 11 de docs/SEGURIDAD.md (XSS guardado): la app compilada trae una política de contenido (CSP) que
// no deja correr scripts metidos en la página, y un texto con código guardado como nombre de un local se ve
// como texto en la ficha, la lista y el mapa, sin ejecutarse y sin que el navegador tenga que bloquear nada.
import { expect, test, type Page } from '@playwright/test';
import { enterAs, go, toast } from './helpers';

const ATAQUE = `<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>`;

/** Anota cada bloqueo de la política (si la app misma choca con ella, algo quedó mal). */
async function vigilarBloqueos(page: Page): Promise<void> {
  await page.addInitScript(() => {
    (window as unknown as { __bloqueos: string[] }).__bloqueos = [];
    document.addEventListener('securitypolicyviolation', (e) => (window as unknown as { __bloqueos: string[] }).__bloqueos.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
}
const bloqueos = (page: Page) => page.evaluate(() => (window as unknown as { __bloqueos: string[] }).__bloqueos);
const xss = (page: Page) => page.evaluate(() => (window as unknown as { __xss?: number }).__xss ?? null);

test('la app compilada trae su política de contenido, sin scripts en línea', async ({ page }) => {
  await vigilarBloqueos(page);
  await page.goto('./#/');
  const meta = page.locator('meta[http-equiv="Content-Security-Policy"]');
  await expect(meta).toHaveCount(1, { timeout: 5_000 });
  const csp = await meta.getAttribute('content');
  expect(csp).toBeTruthy();
  const directivas = new Map(csp!.split(';').map((d) => d.trim().split(/\s+/)).filter((d) => d[0]).map(([k, ...v]) => [k!, v]));
  expect(directivas.get('script-src')).toEqual(["'self'"]);
  expect(directivas.get('object-src')).toEqual(["'none'"]);
  expect(directivas.get('base-uri')).toEqual(["'self'"]);
  expect(directivas.get('default-src')).toEqual(["'self'"]);
  // Un script metido en la página (lo que haría un XSS) no corre.
  const corrio = await page.evaluate(async () => {
    const s = document.createElement('script');
    s.textContent = 'window.__inyectado = 1';
    document.body.append(s);
    const img = document.createElement('img');
    img.setAttribute('src', 'x');
    img.setAttribute('onerror', 'window.__inyectado = 2');
    document.body.append(img);
    await new Promise((r) => setTimeout(r, 300));
    return (window as unknown as { __inyectado?: number }).__inyectado ?? null;
  });
  expect(corrio).toBeNull();
  expect((await bloqueos(page)).some((b) => b.startsWith('script-src'))).toBe(true);
});

test('un nombre de local con código se ve como texto en la ficha, la lista y el mapa', async ({ page }, info) => {
  await vigilarBloqueos(page);
  const name = `${ATAQUE} ${info.project.name}`;
  await enterAs(page, 'tabaco:seller');
  await go(page, '/tabaco/locales/nuevo');
  await page.getByLabel('Nombre de la tienda').fill(name);
  await page.getByLabel('Dirección').fill('123 Calle Prueba');
  await page.getByLabel('Ciudad').fill('Hialeah, FL');
  const map = page.getByRole('region', { name: /Mapa para ubicar la tienda/ });
  await map.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(300);
  const box = (await map.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByText(/Punto elegido:/)).toBeVisible();
  await page.getByLabel('Nombre del encargado').fill('Encargado de Prueba');
  await page.getByLabel('Teléfono').fill('(305) 555-0177');
  await page.getByRole('button', { name: 'Lun–Sáb 9–8 · Dom cerrado' }).click();
  await page.getByLabel('Número del permiso').fill('TP-E2E-1234');
  await page.getByRole('button', { name: 'Registrar tienda' }).last().click();
  await toast(page, /prospecto/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
  expect(await xss(page)).toBeNull();

  await enterAs(page, 'tabaco:admin');
  await go(page, '/tabaco/locales');
  await expect(page.getByText(name).first()).toBeVisible();
  await go(page, '/tabaco/mapa');
  await expect(page.locator('.leaflet-marker-icon').first()).toBeVisible();
  await page.waitForTimeout(500);
  // El nombre va en el título del marcador, escapado: ni imagen nueva ni script.
  const conEseTitulo = await page.evaluate((n) => Array.from(document.querySelectorAll('.leaflet-marker-icon [title]')).filter((el) => el.getAttribute('title')?.startsWith(n)).length, name);
  expect(conEseTitulo).toBeGreaterThan(0);
  expect(await page.locator('.leaflet-marker-icon img[src="x"], .leaflet-marker-icon script').count()).toBe(0);
  expect(await xss(page)).toBeNull();
  expect(await bloqueos(page)).toEqual([]);
});
