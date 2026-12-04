// Ronda 9: tiendas de otras ciudades y estados. Alta en West Palm Beach, FL y en Newark, NJ desde el
// formulario (estado con buscador, ciudad en minúsculas y con espacios, código postal, punto en el mapa,
// «Sin zona asignada»), un duplicado con otra mayúscula, los filtros de Locales y editar una tienda de
// Doral sin tocar su ciudad. En el teléfono, nada más ancho que la pantalla.
import { expect, type Page, type TestInfo, test } from '@playwright/test';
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

/** Toca el centro del mapa del formulario (el buscador de direcciones es de afuera: no se usa aquí). */
async function tocarMapa(page: Page) {
  const map = page.getByRole('region', { name: /Mapa para ubicar la tienda/ });
  await expect(async () => {
    await map.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(300);
    const box = (await map.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.getByText(/Punto elegido:/)).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
}

/** Registra una tienda sin zona, con el vendedor elegido por Administración. */
async function registrar(page: Page, info: TestInfo, t: { nombre: string; ciudad: string; zip: string; estado?: { buscar: string; elegir: string }; aviso?: string }) {
  await go(page, '/tabaco/locales/nuevo');
  // El aviso de la tienda anterior, si sigue, se cierra (en el teléfono queda encima de la hoja de estados).
  const aviso = page.getByRole('status').getByRole('button', { name: 'Cerrar aviso' });
  while ((await aviso.count()) > 0) await aviso.first().click({ timeout: 2_000 }).catch(() => undefined);
  await page.getByLabel('Nombre de la tienda').fill(t.nombre);
  await page.getByLabel('Dirección').fill('100 Calle Prueba (dirección de ejemplo)');
  const estado = page.getByTestId('elegir-estado');
  // Florida es la que viene puesta.
  await expect(estado).toContainText('Florida (FL)');
  if (t.estado) {
    await estado.click();
    const hoja = page.getByRole('dialog', { name: 'Elegir estado' });
    await expect(hoja).toBeVisible();
    await hoja.getByLabel('Buscar estado').fill(t.estado.buscar);
    await expect(hoja.getByRole('list', { name: 'Estados' }).getByRole('button').first()).toHaveText(t.estado.elegir);
    await sinDesbordes(page);
    await capture(page, info, 'R9-elegir-estado');
    await hoja.getByRole('button', { name: t.estado.elegir }).click();
    await expect(hoja).toBeHidden();
    await expect(estado).toContainText(t.estado.elegir);
  }
  await page.getByRole('textbox', { name: 'Ciudad' }).fill(t.ciudad);
  if (t.aviso) await expect(page.getByText(t.aviso)).toBeVisible();
  await page.getByLabel('Código postal').fill(t.zip);
  await tocarMapa(page);
  // Una ciudad nueva entra sin zona (si tocar el mapa puso una de Miami, se quita).
  await page.getByLabel('Zona').selectOption({ label: 'Sin zona asignada' });
  await expect(page.getByTestId('sin-zona')).toBeVisible();
  await page.getByLabel('Vendedor responsable').selectOption({ index: 1 });
  await sinDesbordes(page);
}

test('tiendas en West Palm Beach, FL y Newark, NJ: alta, duplicado, filtros y editar una de Doral', async ({ page }, info) => {
  const sufijo = info.project.name;
  await enterAs(page, 'tabaco:admin');

  // 1) West Palm Beach, FL: escrita en minúsculas y con espacios de más.
  const wpb = `PRB Puros West Palm ${sufijo}`;
  await registrar(page, info, { nombre: wpb, ciudad: '  west   palm beach ', zip: '33401', aviso: 'Se guarda como «West Palm Beach».' });
  await capture(page, info, 'R9-alta-west-palm');
  await page.getByRole('button', { name: 'Registrar tienda' }).last().click();
  await toast(page, /prospecto/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(wpb);
  await expect(page.getByText(/West Palm Beach, FL 33401/).first()).toBeVisible();

  // 2) Newark, NJ: el estado se busca por «NJ»; el mapa se va a Nueva Jersey; el permiso no inventa emisor.
  const newark = `PRB Smoke Shop Newark ${sufijo}`;
  await registrar(page, info, { nombre: newark, ciudad: 'newark', zip: '07102', estado: { buscar: 'nj', elegir: 'New Jersey (NJ)' }, aviso: 'Se guarda como «Newark».' });
  await expect(page.getByTestId('sin-zona')).toContainText('New Jersey (NJ) no tiene zonas todavía');
  await expect(page.getByText('En New Jersey (NJ), escribe quién lo emite (la app no lo sabe).')).toBeVisible();
  await capture(page, info, 'R9-alta-newark');
  await page.getByRole('button', { name: 'Registrar tienda' }).last().click();
  await toast(page, /prospecto/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(newark);
  await expect(page.getByText(/Newark, NJ 07102/).first()).toBeVisible();

  // 3) Duplicado con otra mayúscula: se sugiere la que ya existe y se guarda igual.
  const dup = `PRB Licorería West Palm ${sufijo}`;
  await registrar(page, info, { nombre: dup, ciudad: 'WEST PALM beach', zip: '33405', aviso: 'Ya existe: se guarda como «West Palm Beach».' });
  // Mientras se escribe, la que ya existe aparece debajo; tocarla la pone tal cual.
  const ciudad = page.getByRole('textbox', { name: 'Ciudad' });
  await ciudad.fill('west p');
  const sugeridas = page.getByRole('group', { name: 'Ya se usan en Florida (FL)' });
  await sugeridas.getByRole('button', { name: 'West Palm Beach' }).click();
  await expect(ciudad).toHaveValue('West Palm Beach');
  await expect(sugeridas).toHaveCount(0);
  await sinDesbordes(page);
  await page.getByRole('button', { name: 'Registrar tienda' }).last().click();
  await toast(page, /prospecto/);
  await expect(page.getByText(/West Palm Beach, FL 33405/).first()).toBeVisible();

  // 4) Locales: filtrar por estado y por ciudad (una sola «West Palm Beach»).
  await go(page, '/tabaco/locales');
  const porEstado = page.getByLabel('Filtrar por estado');
  const porCiudad = page.getByLabel('Filtrar por ciudad');
  await expect(porEstado.locator('option', { hasText: 'New Jersey (NJ)' })).toHaveCount(1);
  await expect(porCiudad.locator('option', { hasText: /^West Palm Beach$/ })).toHaveCount(1);
  await porEstado.selectOption('NJ');
  // Cada fila de la lista es un enlace con su línea de lugar (data-lugar).
  const filas = page.locator('a:has([data-lugar])');
  await expect(filas.filter({ hasText: newark })).toHaveCount(1);
  await expect(filas.filter({ hasText: wpb })).toHaveCount(0);
  await expect(filas.filter({ hasText: newark }).getByText('Sin zona asignada')).toBeVisible();
  await expect(filas.filter({ hasText: newark }).locator('[data-lugar]')).toHaveAttribute('data-lugar', 'Newark, NJ');
  await porEstado.selectOption('');
  await porCiudad.selectOption({ label: 'West Palm Beach' });
  await expect(filas).toHaveCount(2);
  await expect(filas.filter({ hasText: wpb })).toHaveCount(1);
  await expect(filas.filter({ hasText: dup })).toHaveCount(1);
  await sinDesbordes(page);
  await capture(page, info, 'R9-locales-filtro');

  // 5) Editar una tienda de Doral sin tocar su ciudad: se queda igual.
  await porCiudad.selectOption('');
  await page.getByPlaceholder('Buscar por nombre, ciudad o encargado').fill('Licorería Brisa Doral');
  await page.getByRole('link', { name: /Licorería Brisa Doral/ }).first().click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Licorería Brisa Doral');
  await page.getByRole('link', { name: 'Editar' }).click();
  await expect(page.getByRole('textbox', { name: 'Ciudad' })).toHaveValue('Doral, FL');
  await expect(page.getByTestId('elegir-estado')).toContainText('Florida (FL)');
  await expect(page.getByTestId('sin-zona')).toHaveCount(0);
  await page.getByLabel('Teléfono').fill('(305) 555-0188');
  await sinDesbordes(page);
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Licorería Brisa Doral');
  await expect(page.getByText(/Avenida Ejemplo \(dirección de ejemplo\), Doral, FL$/).first()).toBeVisible();
  await page.getByRole('link', { name: 'Editar' }).click();
  await expect(page.getByRole('textbox', { name: 'Ciudad' })).toHaveValue('Doral, FL');
  await expect(page.getByLabel('Teléfono')).toHaveValue('(305) 555-0188');
});

test('una tienda nueva de Houston arranca en Texas (el estado sigue al mercado hasta que se elige otro)', async ({ page }) => {
  await enterAs(page, 'tabaco:admin');
  await go(page, '/tabaco/locales/nuevo');
  const estado = page.getByTestId('elegir-estado');
  await expect(estado).toContainText('Florida (FL)');
  await page.getByLabel('Mercado').selectOption({ label: 'Houston' });
  await expect(estado).toContainText('Texas (TX)');
  await expect(page.getByLabel('Quién lo emite')).toHaveValue('Texas Comptroller');
  await expect(page.getByRole('group', { name: 'Ya se usan en Texas (TX)' }).getByRole('button', { name: 'Houston' })).toBeVisible();
  // Elegido a mano, ya no cambia con el mercado.
  await estado.click();
  await page.getByRole('dialog', { name: 'Elegir estado' }).getByLabel('Buscar estado').fill('new jersey');
  await page.getByRole('dialog', { name: 'Elegir estado' }).getByRole('button', { name: 'New Jersey (NJ)' }).click();
  await page.getByLabel('Mercado').selectOption({ label: 'Miami' });
  await expect(estado).toContainText('New Jersey (NJ)');
  await sinDesbordes(page);
});
