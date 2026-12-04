// Ronda 8: vender «pendiente de pago» y anotar el pago después. En el teléfono, el botón «Registrar
// pago» se ve arriba del detalle (sin bajar mucho) y nada queda más ancho que la pantalla.
import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import { capture, enterAs, go, toast } from './helpers';

/** Nada más ancho que la pantalla (ni la página ni la hoja abierta). */
async function sinDesbordes(page: Page) {
  const anchos = await page.evaluate(() => {
    const doc = document.documentElement;
    const hojas = Array.from(document.querySelectorAll('[role="dialog"]')).map((d) => ({ scroll: d.scrollWidth, client: d.clientWidth }));
    return { scroll: doc.scrollWidth, client: doc.clientWidth, hojas };
  });
  expect(anchos.scroll).toBeLessThanOrEqual(anchos.client + 1);
  for (const h of anchos.hojas) expect(h.scroll).toBeLessThanOrEqual(h.client + 1);
}

/** Venta rápida a una persona nueva, «Pendiente de pago». Devuelve el código de la venta. */
async function ventaPendiente(page: Page, nombre: string): Promise<string> {
  await go(page, '/tabaco/venta-rapida');
  await page.getByRole('tablist', { name: 'Tipo de cliente' }).getByRole('tab', { name: 'Persona' }).click();
  await page.getByLabel('Nombre de la persona').fill(nombre);
  await page.getByRole('button', { name: `Crear «${nombre}»` }).click();
  await toast(page, `Cliente nuevo: ${nombre}.`);
  await page.locator('[data-product]:not([disabled])').first().click();
  await page.locator('[data-product]:not([disabled])').first().click();
  const como = page.getByTestId('como-paga');
  await como.getByRole('button', { name: 'Pendiente de pago' }).click();
  await expect(como.getByLabel('¿Qué día paga?')).not.toHaveValue('');
  await como.getByLabel('Nota (opcional)').fill('PRB pasa el viernes');
  await page.getByRole('checkbox', { name: /tiene 21 años o más/ }).check();
  await sinDesbordes(page);
  await page.getByRole('button', { name: /^Dejar pendiente \$/ }).click();
  const aviso = page.getByRole('status').getByText(/Venta F-\d{4} pendiente de pago/).first();
  await expect(aviso).toBeVisible();
  return /F-\d{4}/.exec((await aviso.textContent()) ?? '')![0];
}

test('pendiente de pago → abono → pagada → anular un pago, desde «Ventas del almacén»', async ({ page }, info) => {
  await enterAs(page, 'tabaco:admin');
  const code = await ventaPendiente(page, 'PRB Cliente Ocho');

  await go(page, '/tabaco/ventas-almacen');
  await page.getByRole('tablist', { name: 'Periodo' }).getByRole('tab', { name: 'Hoy' }).click();
  const venta = page.locator(`[data-venta="${code}"]`);
  await expect(venta).toContainText('Pendiente de pago');
  await expect(venta).toContainText(/debe \$[\d.,]+ · paga el/);
  // El filtro por estado de pago y lo que hay por cobrar en lo filtrado.
  await page.getByLabel('Estado de pago').selectOption('pagada');
  await expect(venta).toHaveCount(0);
  await page.getByLabel('Estado de pago').selectOption('debe');
  await expect(venta).toBeVisible();
  await expect(page.getByTestId('por-cobrar-filtro')).toBeVisible();

  // El detalle: el estado y «Registrar pago» arriba, a la vista sin bajar.
  await venta.click();
  const hoja = page.getByRole('dialog', { name: `Factura ${code}` });
  const estado = hoja.getByTestId('estado-pago');
  await expect(estado).toContainText('Pendiente de pago');
  await expect(estado).toContainText('Nota del cobro: PRB pasa el viernes');
  const registrar = estado.getByRole('button', { name: 'Registrar pago' });
  await expect(registrar).toBeInViewport();
  await expect(hoja.getByText('Todavía no hay pagos registrados.')).toBeVisible();
  await sinDesbordes(page);
  await capture(page, info, 'ronda8-detalle-pendiente');
  const debe = Number(((await hoja.getByTestId('saldo').textContent()) ?? '').replace(/[^\d.]/g, ''));
  expect(debe).toBeGreaterThan(1);

  // Un abono de $1: Pago parcial.
  await registrar.click();
  const pagar = page.getByRole('dialog', { name: `Registrar pago · ${code}` });
  await expect(pagar.getByLabel('Monto pagado (USD)')).toHaveValue(String(debe));
  await pagar.getByLabel('Monto pagado (USD)').fill('1');
  await expect(pagar.getByText(/Es un abono: queda debiendo/)).toBeVisible();
  await sinDesbordes(page);
  await pagar.getByRole('button', { name: 'Guardar pago' }).click();
  await toast(page, new RegExp(`Pago registrado en ${code} \\(abono de \\$1\\.00\\)`));
  await expect(estado).toContainText('Pago parcial');
  const pagos = hoja.getByRole('region', { name: 'Pagos registrados' });
  await expect(pagos.locator('[data-pago]')).toHaveCount(1);
  await expect(pagos).toContainText('$1.00');
  await expect(pagos).toContainText('Efectivo');

  // El resto: Pagada.
  await registrar.click();
  await pagar.getByRole('button', { name: 'Guardar pago' }).click();
  await toast(page, `Pago registrado en ${code}: quedó pagada.`);
  await expect(estado).toContainText('Pagada');
  await expect(estado.getByRole('button', { name: 'Registrar pago' })).toHaveCount(0);
  await expect(pagos.locator('[data-pago]')).toHaveCount(2);

  // Un pago mal anotado se anula con motivo: queda tachado y la venta vuelve a deber.
  await pagos.getByRole('button', { name: /^Anular el pago de \$1\.00/ }).click();
  const anular = page.getByRole('dialog', { name: 'Anular pago' });
  await expect(anular.getByRole('button', { name: 'Anular pago' })).toBeDisabled();
  await anular.getByLabel('¿Por qué se anula?').fill('PRB se anotó dos veces');
  await anular.getByRole('button', { name: 'Anular pago' }).click();
  await toast(page, `Pago anulado en ${code}.`);
  await expect(pagos.locator('[data-anulado="si"]')).toHaveCount(1);
  await expect(pagos).toContainText('PRB se anotó dos veces');
  await expect(estado).toContainText('Pago parcial');
  await expect(hoja.getByTestId('saldo')).toContainText('$1.00');
});

test('«Por cobrar»: la lista de lo que se debe, con el total, lo de cada cliente y la exportación', async ({ page }) => {
  await enterAs(page, 'tabaco:admin');
  const code = await ventaPendiente(page, 'PRB Cliente Nueve');
  await go(page, '/tabaco/ventas-almacen');
  await page.getByRole('tablist', { name: 'Qué ver' }).getByRole('tab', { name: /Por cobrar/ }).click();
  const fila = page.locator(`[data-cobrar="${code}"]`);
  await expect(fila).toContainText('PRB Cliente Nueve');
  await expect(page.getByTestId('total-por-cobrar')).toBeVisible();
  await expect(page.getByTestId('totales-por-cobrar')).toBeVisible();
  await sinDesbordes(page);
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar CSV' }).click()]);
  expect(csv.suggestedFilename()).toMatch(/por-cobrar/);
  expect(await readFile((await csv.path())!, 'utf8')).toContain(code);
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar PDF' }).click()]);
  expect((await readFile((await pdf.path())!)).subarray(0, 5).toString()).toBe('%PDF-');
  // Tocar la fila abre la venta.
  await fila.click();
  await expect(page.getByRole('dialog', { name: `Factura ${code}` }).getByTestId('estado-pago')).toContainText('Pendiente de pago');
  await page.keyboard.press('Escape');
  // En Clientes: lo que debe.
  await go(page, '/tabaco/clientes');
  await page.getByRole('tab', { name: /^Personas/ }).click();
  await expect(page.getByRole('list', { name: 'Personas' }).getByRole('button', { name: 'Ver PRB Cliente Nueve' })).toContainText(/debe \$/);
});
