// Ronda 14 · el almacén por medida: verlo, exportarlo e imprimirlo (pedido del almacén, 29/12).
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { enterAs, go } from './helpers';

const num = (t: string | null) => Number((t ?? '').replace(/[^\d-]/g, ''));

test('administración ve, exporta e imprime las existencias por medida', async ({ page }, info) => {
  await enterAs(page, 'tabaco:admin');
  await go(page, '/tabaco/almacen');
  await page.getByRole('link', { name: 'Por medida' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Existencias por medida' })).toBeVisible();
  const hoja = page.locator('article.hoja-carta');
  await expect(hoja.getByText('Total general')).toBeVisible();

  // Los totales de cada medida suman el total general, por unidad.
  await page.getByRole('tab', { name: 'Solo totales' }).or(page.getByRole('button', { name: 'Solo totales' })).first().click();
  const filas = await hoja.locator('tbody tr').evaluateAll((trs) => trs.map((tr) => Array.from(tr.children).map((c) => c.textContent ?? '')));
  const corte = filas.findIndex((f) => f[0] === 'Total general');
  const suma = new Map<string, number>();
  for (const f of filas.slice(0, corte)) suma.set(f[1]!, (suma.get(f[1]!) ?? 0) + num(f[2]!));
  for (const f of filas.slice(corte)) expect(suma.get(f[1]!)).toBe(num(f[2]!));

  // El CSV trae lo mismo que la pantalla, con las tildes listas para Excel.
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Excel (CSV)' }).click()]);
  const texto = await readFile(await csv.path(), 'utf8');
  expect(texto.startsWith('\uFEFFExistencias por medida')).toBe(true);
  expect(texto).toContain('Medida,Producto,Código,Unidad,En almacén,Apartado,Disponible');
  expect(texto.split('\n').filter((l) => l.startsWith('Total general'))).toHaveLength(filas.length - corte);

  await page.getByRole('tab', { name: 'Con productos' }).or(page.getByRole('button', { name: 'Con productos' })).first().click();
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'PDF', exact: true }).click()]);
  expect((await readFile(await pdf.path())).subarray(0, 5).toString()).toBe('%PDF-');
  if (process.env.VER) await pdf.saveAs(`${process.env.VER}/reporte-${info.project.name}.pdf`);
  if (process.env.VER) await page.screenshot({ path: `${process.env.VER}/pantalla-${info.project.name}.png`, fullPage: true });

  // En papel solo queda la hoja: sin menús ni botones.
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('button', { name: 'Imprimir' })).toBeHidden();
  await expect(hoja).toBeVisible();
  if (process.env.VER) await page.screenshot({ path: `${process.env.VER}/impresion-${info.project.name}.png`, fullPage: true });
});

test('un vendedor no entra al reporte del almacén', async ({ page }) => {
  await enterAs(page, 'tabaco:seller');
  await go(page, '/tabaco/almacen/medidas');
  await expect(page.getByText('El almacén lo lleva administración')).toBeVisible();
  await expect(page.locator('article.hoja-carta')).toHaveCount(0);
});
