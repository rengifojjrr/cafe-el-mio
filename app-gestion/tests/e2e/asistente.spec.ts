// El asistente de la app («Ayuda», arriba): contesta el servidor, lleva a la pantalla y, sin señal o sin cupo, contesta
// la guía. A cada rol, lo suyo. Contra el servidor de mentira: nada sale a internet.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { buildLine } from '../../src/seed';
import { aDatos } from '../../src/servidor/registros';
import { ServidorFalso } from '../servidor-falso';
import { alDia, conServidorFalso, entrarConCorreo } from './servidor-helpers';

const CLAVE = 'clave-segura-1';
const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:4173/cafe-el-mio/gestion/';

function servidorConDatos(): ServidorFalso {
  const t = buildLine('tabaco', new Date());
  (t.settings as Record<string, unknown>[])[0]!.dataMode = 'real';
  const s = new ServidorFalso();
  s.capacidades = { pagosDeVendedor: true, mapaCompartido: true, envioFabrica: true, cuentaFabrica: true };
  s.sembrar(
    Object.entries(t).flatMap(([tabla, filas]) =>
      tabla === 'photos' || tabla === 'templates' ? [] : (filas as Record<string, unknown>[]).map((f) => ({ tabla, id: String(f.id), datos: aDatos(tabla, f) })),
    ),
  );
  const vendedor = (t.users as { id: string; role: string }[]).find((u) => u.role === 'seller')!;
  s.agregarUsuario('admin@example.com', CLAVE, { rol: 'admin', usuario_app: 't-usr_admin', tienda: null, nombre: 'PRB Admin' });
  s.agregarUsuario('direccion@example.com', CLAVE, { rol: 'direccion', usuario_app: null, tienda: null, nombre: 'PRB Dirección' });
  s.agregarUsuario('vendedor@example.com', CLAVE, { rol: 'seller', usuario_app: vendedor.id, tienda: null, nombre: 'PRB Vendedor' });
  s.agregarUsuario('fabrica@example.com', CLAVE, { rol: 'fabrica', usuario_app: null, tienda: null, nombre: 'PRB Fábrica' });
  return s;
}

async function entrar(browser: Browser, s: ServidorFalso, correo: string, vista: { width: number; height: number }): Promise<Page> {
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] }, viewport: vista, locale: 'es-US', serviceWorkers: 'block' });
  await conServidorFalso(ctx, s);
  const page = await ctx.newPage();
  await page.goto(BASE);
  await entrarConCorreo(page, correo, CLAVE);
  return page;
}
const sinDesborde = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const foto = async (page: Page, n: string) => {
  if (process.env.FOTOS_AYUDA) await page.screenshot({ path: `${process.env.FOTOS_AYUDA}/${n}-${page.viewportSize()!.width}.png` });
};

test('Administración pregunta, sigue la conversación y va a la pantalla', async ({ browser, viewport }) => {
  const s = servidorConDatos();
  s.asistente = { ok: true, texto: '1. Abre Cobros.\n2. Toca «Registrar pago».', ir: 'cobros', restantes: 30 };
  const page = await entrar(browser, s, 'admin@example.com', viewport!);
  await alDia(page);
  await foto(page, 'inicio');
  await page.getByTestId('ayuda').click();
  const hoja = page.getByRole('dialog', { name: '¿En qué te ayudo?' });
  await expect(hoja.getByRole('button', { name: '¿Qué tengo que hacer cada día?' })).toBeVisible();
  await foto(page, 'ayuda');
  await hoja.getByLabel('Tu pregunta').fill('¿Cómo anoto que un local me pagó?');
  await hoja.getByRole('button', { name: 'Preguntar' }).click();
  await expect(hoja.getByTestId('respuesta')).toContainText('Toca «Registrar pago».');
  await foto(page, 'respuesta');
  expect(s.preguntas[0]).toMatchObject({ pantalla: '', turnos: [{ rol: 'yo', texto: '¿Cómo anoto que un local me pagó?' }] });
  expect(s.preguntas[0]!.fichas).toContain('cobros');
  await hoja.getByRole('button', { name: 'Ir a Cobros' }).click();
  await expect(page).toHaveURL(/#\/tabaco\/cobros$/);
  await expect(page.getByRole('heading', { name: 'Cobros', level: 1 })).toBeVisible();
  // La conversación sigue ahí en la otra pantalla, y la pantalla va con la pregunta.
  await page.getByTestId('ayuda').click();
  await expect(hoja.getByTestId('respuesta')).toHaveCount(1);
  await hoja.getByLabel('Tu pregunta').fill('¿y si pagó de menos?');
  await hoja.getByLabel('Tu pregunta').press('Enter');
  await expect(hoja.getByTestId('respuesta')).toHaveCount(2);
  expect(s.preguntas[1]).toMatchObject({ pantalla: 'cobros' });
  expect(s.preguntas[1]!.turnos).toHaveLength(3);
  expect(await sinDesborde(page)).toBe(true);
  await page.context().close();
});

test('sin señal o sin cupo contesta la guía de la app', async ({ browser, viewport }) => {
  const s = servidorConDatos();
  const page = await entrar(browser, s, 'admin@example.com', viewport!);
  await alDia(page);
  s.asistente = { ok: false, motivo: 'tope' };
  await page.getByTestId('ayuda').click();
  const hoja = page.getByRole('dialog', { name: '¿En qué te ayudo?' });
  await hoja.getByRole('button', { name: '¿Cómo registro una venta en el almacén?' }).click();
  await expect(hoja.getByTestId('respuesta')).toContainText('¿Quién compra?');
  await expect(hoja.getByTestId('respuesta')).toContainText('muchas preguntas por hoy');
  await expect(hoja.getByRole('button', { name: 'Ir a Venta rápida' })).toBeVisible();
  s.sinSenal = true;
  await hoja.getByLabel('Tu pregunta').fill('¿cómo cuento el almacén?');
  await hoja.getByRole('button', { name: 'Preguntar' }).click();
  await expect(hoja.getByTestId('respuesta').nth(1)).toContainText('Estás sin señal');
  await expect(hoja.getByTestId('respuesta').nth(1)).toContainText('Revisar y guardar');
  await foto(page, 'guia');
  await page.context().close();
});

test('vendedor, Dirección y fábrica tienen su ayuda', async ({ browser, viewport }) => {
  const s = servidorConDatos();
  for (const [correo, ejemplo, dice] of [
    ['vendedor@example.com', '¿Cuánto gano y cuándo cobro?', 'por encima del precio base'],
    ['direccion@example.com', '¿Qué ve Dirección?', 'solo mira'],
    ['fabrica@example.com', '¿Puedo subir mi Excel?', 'Subir el Excel'],
  ] as const) {
    const page = await entrar(browser, s, correo, viewport!);
    await page.getByTestId('ayuda').click();
    const hoja = page.getByRole('dialog', { name: '¿En qué te ayudo?' });
    await hoja.getByRole('button', { name: ejemplo }).click();
    await expect(hoja.getByTestId('respuesta'), correo).toContainText(dice);
    expect(await sinDesborde(page), correo).toBe(true);
    await foto(page, correo.split('@')[0]!);
    await page.context().close();
  }
});

test('en un teléfono chico la cabecera cabe aunque haya cambios por subir', async ({ browser }) => {
  const s = servidorConDatos();
  const page = await entrar(browser, s, 'admin@example.com', { width: 360, height: 640 });
  await alDia(page);
  await foto(page, 'chico');
  expect(await sinDesborde(page)).toBe(true);
  const [ayuda, salir] = await Promise.all([page.getByTestId('ayuda').boundingBox(), page.getByRole('button', { name: 'Salir a la portada' }).boundingBox()]);
  expect(ayuda!.width).toBeGreaterThanOrEqual(40);
  expect(salir!.x + salir!.width).toBeLessThanOrEqual(360);
  const estado = await page.getByTestId('estado-servidor').first().boundingBox();
  expect(estado!.width, 'el aviso del servidor se ve').toBeGreaterThanOrEqual(36);
  await page.getByRole('button', { name: 'Más' }).click();
  await page.getByRole('button', { name: 'Modo claro' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.context().close();
});
