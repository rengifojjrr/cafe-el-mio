// Ronda 7: la colita del Behike como en el dibujo del mayorista (un pellizco corto y un penacho
// abierto en el centro de la punta, sin gancho) y el registro de las ventas del almacén.
import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import { enterAs, go, toast } from './helpers';

/** La tarjeta de una familia en la lista del catálogo. */
function tarjeta(page: Page, familia: RegExp) {
  return page.locator('div.glass', { has: page.getByRole('link', { name: familia }) }).first();
}

async function crearBehike(page: Page) {
  await go(page, '/tabaco/catalogo/nuevo');
  await page.getByRole('button', { name: /De mazo/ }).click();
  await page.getByLabel('Vitola', { exact: true }).fill('Toro');
  await page.getByLabel('Largo (pulgadas)').fill('6');
  await page.getByLabel('Cepo (/64″)').fill('52');
  await page.getByLabel('Familia (vitola y medida)').fill('Behike');
  await page.getByLabel('Capa', { exact: true }).selectOption('habano');
  await page.getByLabel('Fortaleza').selectOption('media');
  await expect(page.getByRole('img', { name: /con colita$/ })).toBeVisible();
  await page.getByLabel('Precio base por mazo').fill('22');
  await page.getByLabel('PVP sugerido por mazo').fill('38');
  await page.getByLabel('Costo por mazo (USD)').fill('9');
  await page.getByRole('button', { name: 'Crear producto' }).click();
  await toast(page, /Producto creado/);
  await expect(page.getByRole('heading', { level: 1, name: /^Behike/ })).toBeVisible();
}

test.describe('captura de la colita (antes y después)', () => {
  test.use({ deviceScaleFactor: 3 });

  test('la tarjeta y la ficha del Behike, en el teléfono', async ({ page }, info) => {
    const fase = process.env.COLITA_FASE;
    test.skip(!process.env.CAPTURAS || !fase || info.project.name !== 'telefono', 'Solo con CAPTURAS=1 y COLITA_FASE=antes|despues, en el teléfono.');
    await enterAs(page, 'tabaco:admin');
    await crearBehike(page);
    // La ficha: la silueta grande.
    await page.addStyleTag({ content: 'nav[aria-label="Menú"], [data-testid="cambiar-rol"], [role="status"] { visibility: hidden !important; }' });
    const ficha = page.getByRole('img', { name: /con colita$/ }).first();
    await ficha.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await ficha.screenshot({ path: `../docs/capturas/ronda7-colita-ficha-${fase}.png` });
    // El 3D (solo el de después: el de antes no se guardó).
    if (fase === 'despues') {
      await page.getByRole('button', { name: 'Ver en 3D' }).click();
      const canvas = page.getByRole('img', { name: /en 3D: .*con colita/ });
      await expect(canvas).toBeVisible();
      await page.waitForTimeout(600);
      await canvas.screenshot({ path: '../docs/capturas/ronda7-colita-3d.png' });
      await page.keyboard.press('Escape');
    }
    // Comparar (de pie), solo para revisarla: no va a docs/.
    const id = /catalogo\/([^/?#]+)/.exec(page.url())?.[1];
    await go(page, `/tabaco/catalogo/comparar?ids=${id}`);
    await page.getByRole('region', { name: 'Tabacos lado a lado' }).screenshot({ path: `test-results/ronda7-comparar-${fase}.png` });
    // La tarjeta de la lista (la miniatura chica).
    await go(page, '/tabaco/catalogo');
    await page.addStyleTag({ content: 'nav[aria-label="Menú"], [data-testid="cambiar-rol"], [role="status"] { visibility: hidden !important; }' });
    const card = tarjeta(page, /^Ver Behike/);
    await card.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await card.screenshot({ path: `../docs/capturas/ronda7-colita-${fase}.png` });
  });
});

/** Abre «Ventas del almacén» desde el menú: en el teléfono, «Más»; en la computadora, la barra del lado. */
async function abrirRegistro(page: Page, movil: boolean) {
  if (movil) {
    await page.getByRole('navigation', { name: 'Menú' }).getByRole('button', { name: 'Más' }).click();
    await page.getByRole('dialog', { name: 'Más' }).getByRole('link', { name: 'Ventas del almacén' }).click();
  } else {
    await page.getByRole('link', { name: 'Ventas del almacén' }).first().click();
  }
  await expect(page.getByRole('heading', { level: 1, name: 'Ventas del almacén' })).toBeVisible();
}

test('ventas del almacén: la venta de hoy sale con su detalle; se filtra, se exporta y se anula con su motivo', async ({ page }, info) => {
  await enterAs(page, 'tabaco:admin');
  // Una venta de mostrador, hoy.
  await go(page, '/tabaco/venta-rapida');
  await page.getByRole('tablist', { name: 'Tipo de cliente' }).getByRole('tab', { name: 'Almacén' }).click();
  await page.locator('[data-product]:not([disabled])').first().click();
  await page.getByRole('checkbox', { name: /tiene 21 años o más/ }).check();
  await page.getByRole('button', { name: /^Cobrar \$/ }).click();
  const aviso = page.getByRole('status').getByText(/Venta F-\d{4} cobrada/).first();
  await expect(aviso).toBeVisible();
  const code = /F-\d{4}/.exec((await aviso.textContent()) ?? '')![0];

  // Desde el menú.
  await go(page, '/tabaco');
  await abrirRegistro(page, info.project.name === 'telefono');
  await page.getByRole('tablist', { name: 'Periodo' }).getByRole('tab', { name: 'Hoy' }).click();
  const venta = page.locator(`[data-venta="${code}"]`);
  await expect(venta).toContainText('Almacén (mostrador)');
  await expect(venta).toContainText('Efectivo');
  await expect(venta).toContainText(/Vendió /);
  await expect(venta).toContainText(/ × \$/);
  await expect(page.getByTestId('totales-ventas').getByLabel(/^Ventas: \d+$/)).toBeVisible();
  await expect(page.getByTestId('totales-ventas').getByLabel(/^Ticket promedio: \$/)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Resumen por producto' }).getByRole('table')).toBeVisible();

  // Filtros (plegados): con tarjeta no sale; con efectivo, sí.
  await page.getByRole('button', { name: /^Más filtros/ }).click();
  await page.getByLabel('Forma de pago').selectOption('tarjeta');
  await expect(venta).toHaveCount(0);
  await page.getByLabel('Forma de pago').selectOption('efectivo');
  await expect(venta).toBeVisible();
  await page.getByRole('button', { name: 'Quitar filtros' }).click();

  // Exportar a CSV y a PDF lo filtrado.
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar CSV' }).click()]);
  expect(csv.suggestedFilename()).toMatch(/^tabaco-ventas-almacen-\d{4}-\d{2}-\d{2}\.csv$/);
  const texto = await readFile((await csv.path())!, 'utf8');
  expect(texto).toContain('Ventas del almacén');
  expect(texto).toContain(code);
  expect(texto).toContain('Almacén (mostrador)');
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar PDF' }).click()]);
  expect(pdf.suggestedFilename()).toMatch(/^tabaco-ventas-almacen-\d{4}-\d{2}-\d{2}\.pdf$/);
  expect((await readFile((await pdf.path())!)).subarray(0, 5).toString()).toBe('%PDF-');

  // El detalle (con su recibo) y anular: pide el motivo y deja rastro.
  await venta.click();
  const hoja = page.getByRole('dialog', { name: `Factura ${code}` });
  await expect(hoja.getByRole('button', { name: 'Factura en PDF' })).toBeVisible();
  await hoja.getByRole('button', { name: 'Anular venta' }).click();
  const anular = page.getByRole('dialog', { name: `Anular la venta ${code}` });
  await expect(anular.getByRole('button', { name: 'Anular venta' })).toBeDisabled();
  await anular.getByLabel('¿Por qué se anula?').fill('Se registró dos veces');
  await anular.getByRole('button', { name: 'Anular venta' }).click();
  await toast(page, `Venta ${code} anulada.`);
  // Ya no cuenta: sale de la lista, salvo que se pidan las anuladas, y ahí dice quién y por qué.
  await expect(venta).toHaveCount(0);
  // Los filtros siguen abiertos (se quitaron, no se plegaron).
  await page.getByRole('checkbox', { name: 'Mostrar también las anuladas' }).check();
  await expect(venta).toContainText('Anulada');
  await expect(venta).toContainText('Se registró dos veces');
  await venta.click();
  await expect(page.getByTestId('anulacion')).toContainText('Motivo: Se registró dos veces');
  await expect(page.getByRole('dialog', { name: `Factura ${code}` }).getByRole('button', { name: 'Anular venta' })).toHaveCount(0);
});

test('un vendedor ve las ventas del almacén de sus locales, sin anular', async ({ page }) => {
  await enterAs(page, 'tabaco:seller');
  await go(page, '/tabaco/ventas-almacen');
  await expect(page.getByRole('heading', { level: 1, name: 'Ventas del almacén' })).toBeVisible();
  await expect(page.getByText('Lo que tus locales compraron en el almacén')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Venta rápida' })).toHaveCount(0);
  await page.getByRole('tablist', { name: 'Periodo' }).getByRole('tab', { name: 'Fechas' }).click();
  // Las de sus locales (Gasolinera Doral 41, en los datos de ejemplo), y ninguna de otro vendedor.
  await expect(page.locator('[data-venta]').filter({ hasText: 'Gasolinera Doral 41' }).first()).toBeVisible();
  await expect(page.locator('[data-venta]').filter({ hasText: 'Mini Market Flagler 57' })).toHaveCount(0);
  await page.locator('[data-venta]').first().click();
  await expect(page.getByRole('dialog', { name: /^Factura F-/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Anular venta' })).toHaveCount(0);
});

test.describe('captura del registro', () => {
  test.use({ deviceScaleFactor: 2 });
  test('ventas del almacén en el teléfono (390 px)', async ({ page }, info) => {
    test.skip(!process.env.CAPTURAS || info.project.name !== 'telefono', 'Solo con CAPTURAS=1, en el teléfono.');
    await enterAs(page, 'tabaco:admin');
    await go(page, '/tabaco/ventas-almacen');
    await page.getByRole('tablist', { name: 'Periodo' }).getByRole('tab', { name: 'Fechas' }).click();
    await expect(page.locator('[data-venta]').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await page.addStyleTag({ content: 'nav[aria-label="Menú"], [data-testid="cambiar-rol"], [role="status"] { visibility: hidden !important; }' });
    await page.waitForTimeout(500);
    await page.screenshot({ path: '../docs/capturas/ronda7-ventas-almacen.png', fullPage: true });
  });
});
