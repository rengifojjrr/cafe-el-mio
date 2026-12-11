// Ronda 10 · contar el almacén (pedido del mayorista, 09/12): la búsqueda no se corta en 6 resultados (saca todo lo
// que contiene lo buscado, palabra por palabra) y se pueden marcar varios productos y agregarlos al conteo de una vez.
import { expect, test } from '@playwright/test';
import type { Product } from '../../src/data/types';
import { matchesSearch } from '../../src/domain/products';
import { buildLine } from '../../src/seed';
import { capture, enterAs, go } from './helpers';

/** La semilla es determinista: los mismos productos que arma la app al abrirla hoy. */
function deMazo(): Product[] {
  const t = buildLine('tabaco', new Date());
  return (t.products as Product[]).filter((p) => 'cost' in p && matchesSearch(p, 'mazo'));
}

test('contar el almacén: todos los resultados, marcar varios y agregarlos juntos', async ({ page }, info) => {
  const esperados = deMazo();
  // Si la semilla tuviera 6 o menos, la prueba no probaría el tope viejo.
  expect(esperados.length).toBeGreaterThan(6);

  await enterAs(page, 'tabaco:admin');
  await go(page, '/tabaco/almacen/contar');
  await expect(page.getByRole('heading', { name: 'Contar el almacén', level: 1 })).toBeVisible();

  const buscar = page.getByLabel('Buscar un producto para contarlo');
  await buscar.fill('mazo');
  const lista = page.getByRole('list', { name: 'Productos encontrados' });
  await expect(lista.getByRole('checkbox')).toHaveCount(esperados.length);
  await expect(page.getByTestId('resultados-conteo')).toHaveText(`${esperados.length} resultados`);
  await capture(page, info, 'R10-busqueda-todos');

  // Palabra por palabra: «robusto maduro» saca los que tienen las dos palabras, en cualquier orden.
  await buscar.fill('robusto maduro');
  const t = buildLine('tabaco', new Date()).products as Product[];
  await expect(lista.getByRole('checkbox')).toHaveCount(t.filter((p) => 'cost' in p && matchesSearch(p, 'robusto maduro')).length);

  // Se marcan dos aquí, se busca otra cosa y se marca uno más: el botón los junta.
  await buscar.fill('mazo');
  const [a, b, c] = esperados;
  await lista.getByRole('checkbox', { name: a!.name, exact: true }).check();
  await lista.getByRole('checkbox', { name: b!.name, exact: true }).check();
  await buscar.fill(c!.name.split(' ')[0]!);
  await lista.getByRole('checkbox', { name: c!.name, exact: true }).check();
  await expect(page.getByRole('button', { name: 'Agregar 3 al conteo' })).toBeVisible();
  await capture(page, info, 'R10-marcados');
  await page.getByRole('button', { name: 'Agregar 3 al conteo' }).click();

  // Los tres quedan en el conteo, la búsqueda se limpia y no queda nada marcado.
  for (const p of [a!, b!, c!]) await expect(page.getByRole('spinbutton', { name: `Cantidad de Contados de ${p.name}` })).toBeVisible();
  await expect(buscar).toHaveValue('');
  await expect(page.getByRole('button', { name: /Agregar .* al conteo/ })).toHaveCount(0);

  // «Elegir todos» marca todo lo que salió; lo que ya está en el conteo se ve.
  await buscar.fill('mazo');
  await expect(lista.getByText('ya en el conteo')).toHaveCount(3);
  await page.getByRole('button', { name: 'Elegir todos' }).click();
  await expect(page.getByRole('button', { name: `Agregar ${esperados.length} al conteo` })).toBeVisible();
  await page.getByRole('button', { name: 'Quitar todos' }).click();
  await expect(page.getByRole('button', { name: /Agregar .* al conteo/ })).toHaveCount(0);

  // Nada más ancho que la pantalla.
  const anchos = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }));
  expect(anchos.s).toBeLessThanOrEqual(anchos.c + 1);
});
