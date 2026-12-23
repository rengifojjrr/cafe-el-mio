// Ronda 13 · la vitrina del Inicio, «Por cobrar» completo y los días más fuertes del mes en Rentabilidad.
import { expect, test, type Page } from '@playwright/test';
import { enterAs, go } from './helpers';

const cifra = async (page: Page) => (await page.getByLabel(/^Por cobrar: /).first().getAttribute('aria-label'))!.replace('Por cobrar: ', '');

test('Inicio y Contabilidad dicen el mismo «Por cobrar», con las facturas sin pagar', async ({ page }) => {
  await enterAs(page, 'tabaco:admin');
  await expect.poll(() => cifra(page)).not.toBe('$0');
  const inicio = await cifra(page);
  await go(page, '/tabaco/contabilidad');
  await expect(page.getByRole('heading', { level: 1, name: 'Contabilidad' })).toBeVisible();
  await expect.poll(() => cifra(page)).toBe(inicio);
});

test('la vitrina enseña cuánto queda, lo agotado en silueta, y abre la ficha', async ({ page }) => {
  await enterAs(page, 'tabaco:admin');
  const vitrina = page.locator('section', { has: page.getByRole('heading', { name: 'Lo que más se vende' }) }).last();
  const tabacos = vitrina.locator('a[data-estado]');
  await expect(tabacos.first()).toBeVisible();
  await expect(tabacos.first()).toHaveAttribute('aria-label', /: (se acabó|quedan .+, para .+)$/);
  const agotado = vitrina.locator('a[data-estado="agotado"]').first();
  await expect(agotado).toContainText('Se acabó');
  await expect(agotado.locator('svg[data-vacio]')).toHaveCount(1);
  // Ni la vitrina ni la página se salen del ancho.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await tabacos.first().click();
  await expect(page).toHaveURL(/#\/tabaco\/catalogo\/.+/);
});

test('Reportes: el mes día por día, lo que se vendió cada día y quién compró más', async ({ page }, info) => {
  await enterAs(page, 'tabaco:admin');
  await go(page, '/tabaco/reportes');
  await expect(page.getByRole('heading', { name: 'El mes, día por día' })).toBeVisible();
  const dia = page.getByRole('region', { name: /^Ventas del / });
  await expect(dia.getByRole('heading', { name: 'Qué se vendió' })).toBeVisible();
  await expect(dia.getByRole('heading', { name: 'A quién' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /^Quién compró más en / })).toBeVisible();
  await expect(page.getByText(/% del mes$/).first()).toBeVisible();

  // Otro mes: cambia la frase y arranca en su mejor día.
  const mes = page.getByLabel('Mes', { exact: true });
  const meses = await mes.locator('option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
  expect(meses.length).toBeGreaterThan(1);
  const deAntes = await page.getByRole('heading', { name: /^Quién compró más en / }).innerText();
  await mes.selectOption(meses[1]!);
  // La gráfica se vuelve a armar con el mes nuevo: hay que esperarla antes de tocarla.
  await expect(page.getByRole('heading', { name: /^Quién compró más en / })).not.toHaveText(deAntes);
  const antes = await dia.getAttribute('aria-label');
  // Tocar la columna de un día lo enseña: con el dedo no hay ratón que pase antes por encima.
  const columna = page.locator('.recharts-bar-background-rectangle').nth(2);
  await columna.evaluate((e) => e.closest('svg')!.scrollIntoView({ block: 'center' }));
  const caja = (await columna.boundingBox())!;
  const [x, y] = [caja.x + caja.width / 2, caja.y + 12];
  if (info.project.name === 'telefono') await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  await expect(dia).not.toHaveAttribute('aria-label', antes!);

  // «Repetir la semana» pasa los días solo y se para sola o con «Parar».
  await page.getByRole('button', { name: 'Repetir la semana' }).click();
  const primero = await dia.getAttribute('aria-label');
  await expect(dia).not.toHaveAttribute('aria-label', primero!);
  await page.getByRole('button', { name: 'Parar' }).click();
  await expect(page.getByRole('button', { name: 'Repetir la semana' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('un vendedor no ve la vitrina de Administración ni los reportes', async ({ page }) => {
  await enterAs(page, 'tabaco:seller');
  await expect(page.getByRole('heading', { name: 'Lo que más se vende' })).toHaveCount(0);
  await go(page, '/tabaco/reportes');
  await expect(page.getByRole('heading', { name: 'El mes, día por día' })).toHaveCount(0);
});
