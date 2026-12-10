// Ronda 12 · la fábrica entra con su cuenta (pedido del 10/12: «un usuario con contraseña y todo para la gente
// de Nicaragua»). Administración la invita en Usuarios como «Fábrica», atada a un proveedor; con su correo y su
// contraseña ve solo las importaciones abiertas de ese proveedor y llena su lista de empaque; Miami la carga
// como la del enlace. Nada más del programa: ni catálogo, ni precios, ni las líneas.
// Datos inventados, contra el servidor de mentira.
import { expect, test, type Browser, type Page } from '@playwright/test';
import type { Arrival } from '../../src/data/types';
import { buildLine } from '../../src/seed';
import { aDatos } from '../../src/servidor/registros';
import { ServidorFalso } from '../servidor-falso';
import { capture, go, toast } from './helpers';
import { alDia, conServidorFalso, entrarConCorreo } from './servidor-helpers';

const VACIO = { cookies: [], origins: [] };
const ADMIN = 'admin-cuenta-fabrica@example.com';
const CLAVE = 'clave-segura-1';
const PROVEEDOR = 'PRB Fábrica Uno';

function servidorConDatos(): { servidor: ServidorFalso; a: Arrival; otra: Arrival } {
  const t = buildLine('tabaco', new Date());
  const arrivals = t.arrivals as Arrival[];
  const a = arrivals.find((x) => x.kind === 'import' && x.status === 'produccion' && !x.bales?.length)!;
  a.supplier = PROVEEDOR;
  // Otra importación abierta, de otro proveedor: la fábrica no la ve.
  const otra: Arrival = { ...a, id: 'prb-imp-otra', code: 'PRB-OTRA-1', supplier: 'PRB Otra Casa', status: 'transito', bales: [], statusHistory: [] };
  arrivals.push(otra);
  const settings = (t.settings as Record<string, unknown>[])[0]!;
  settings.dataMode = 'real';
  const servidor = new ServidorFalso();
  servidor.capacidades = { pagosDeVendedor: true, mapaCompartido: true, envioFabrica: true, cuentaFabrica: true };
  servidor.sembrar(
    Object.entries(t).flatMap(([tabla, filas]) =>
      tabla === 'photos' || tabla === 'templates' ? [] : (filas as Record<string, unknown>[]).map((fila) => ({ tabla, id: String(fila.id), datos: aDatos(tabla, fila) })),
    ),
  );
  servidor.agregarUsuario(ADMIN, CLAVE, { rol: 'admin', usuario_app: 't-usr_admin', tienda: null, nombre: 'PRB Admin' });
  return { servidor, a, otra };
}

async function navegador(browser: Browser, servidor: ServidorFalso, movil: boolean): Promise<Page> {
  const context = await browser.newContext({
    storageState: VACIO,
    viewport: movil ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    locale: 'es-US',
    timezoneId: 'America/Managua',
    serviceWorkers: 'block',
    isMobile: movil,
    hasTouch: movil,
  });
  await conServidorFalso(context, servidor);
  return context.newPage();
}

async function sinDesborde(page: Page): Promise<void> {
  const w = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  expect(w.scroll).toBeLessThanOrEqual(w.client);
}

test.describe('la cuenta de la fábrica', () => {
  test.use({ storageState: VACIO });

  test('Administración la invita, la fábrica entra con su contraseña, llena su lista y Miami la carga', async ({ browser }, info) => {
    test.setTimeout(150_000);
    const movil = info.project.name === 'telefono';
    const { servidor, a, otra } = servidorConDatos();

    // ---- Administración invita a la fábrica, atada a su proveedor ----
    const admin = await navegador(browser, servidor, movil);
    await admin.goto('./#/');
    await entrarConCorreo(admin, ADMIN, CLAVE);
    await admin.waitForURL((url) => url.hash === '#/tabaco');
    await alDia(admin);
    await go(admin, '/tabaco/usuarios');
    const accesos = admin.locator('section', { has: admin.getByRole('heading', { name: 'Acceso con contraseña' }) }).first();
    await expect(accesos).toContainText('la fábrica (solo sus listas de empaque)');
    await accesos.getByRole('button', { name: 'Invitar' }).click();
    const hoja = admin.getByRole('dialog', { name: 'Invitar al programa' });
    await hoja.getByLabel('Entra como').selectOption('fabrica');
    const proveedor = hoja.getByLabel('¿De qué proveedor?');
    await expect(proveedor.locator('option')).toContainText(['De todos los proveedores', PROVEEDOR, 'PRB Otra Casa']);
    await proveedor.selectOption(PROVEEDOR);
    await expect(hoja).toContainText('Nada de precios, productos, clientes ni del resto del programa');
    await hoja.getByLabel('Nombre').fill('PRB Empaque');
    await hoja.getByLabel('Correo').fill('empaque@example.com');
    await capture(admin, info, 'R12-invitar-a-la-fabrica');
    await hoja.getByRole('button', { name: 'Crear invitación' }).click();
    const link = await hoja.getByLabel('Link de la invitación').inputValue();
    expect(link).toMatch(/#\/acceso\/[0-9a-z]+$/);
    await hoja.getByRole('button', { name: 'Listo' }).click();
    await expect(accesos).toContainText('Invitada');

    // ---- La fábrica abre el link, pone su contraseña y entra a sus envíos ----
    const fabrica = await navegador(browser, servidor, movil);
    await fabrica.goto(`./${link.slice(link.indexOf('#'))}`);
    await expect(fabrica.getByRole('heading', { name: 'Hola, PRB Empaque' })).toBeVisible();
    await expect(fabrica.getByText('Fábrica', { exact: true })).toBeVisible();
    await fabrica.getByLabel('Crea tu contraseña').fill('clave-de-la-fabrica');
    await fabrica.getByLabel('Repítela').fill('clave-de-la-fabrica');
    await fabrica.getByRole('button', { name: 'Guardar y entrar' }).click();
    await fabrica.waitForURL((url) => url.hash === '#/fabrica');
    await expect(fabrica.getByRole('heading', { level: 1 })).toHaveText('Envíos a Miami');
    const envios = fabrica.getByRole('list', { name: 'Envíos' });
    await expect(envios.getByRole('listitem')).toHaveCount(1);
    const item = envios.getByRole('listitem', { name: `Envío ${a.code}` });
    await expect(item).toContainText('En producción');
    await expect(item).toContainText('Todavía sin lista.');
    await expect(fabrica.getByText(otra.code)).toHaveCount(0);
    for (const fuera of ['Precio', 'Costo', 'Catálogo', 'Inventario', 'Locales']) await expect(fabrica.getByText(fuera, { exact: true })).toHaveCount(0);
    // Lo que baja el servidor a este teléfono: nada del programa.
    expect(servidor.funciones.filter((l) => l.correo === 'empaque@example.com' && ['tabaco_traer', 'tabaco_aplicar'].includes(l.fn))).toHaveLength(0);
    await capture(fabrica, info, 'R12-fabrica-sus-envios');
    await sinDesborde(fabrica);

    // ---- Llena la lista de ese envío ----
    await item.getByRole('button', { name: 'Llenar la lista' }).click();
    await fabrica.waitForURL((url) => url.hash === `#/fabrica/${a.id}`);
    await expect(fabrica.getByRole('heading', { level: 1 })).toHaveText('Lista de empaque');
    await expect(fabrica.getByText(new RegExp(`Envío ${a.code} · llega el`))).toBeVisible();
    await fabrica.getByLabel('Salió de la fábrica el').fill('2026-12-05');
    await fabrica.getByLabel('Nombre (bulto 1, fila 1)').fill('TORO');
    await fabrica.getByLabel('Medida (bulto 1, fila 1)').fill('6*52');
    await fabrica.getByLabel('Capa (bulto 1, fila 1)').fill('HAB');
    await fabrica.getByLabel('Mazos (bulto 1, fila 1)').fill('10');
    await fabrica.getByLabel('Tabacos en total (bulto 1, fila 1)').fill('250');
    await fabrica.getByLabel('Para quién (bulto 1, fila 1)').fill('PRB Alfa');
    await fabrica.getByRole('button', { name: 'Guardar', exact: true }).click();
    await toast(fabrica, 'Guardada. Puedes seguir más tarde desde tu cuenta.');
    await fabrica.getByRole('button', { name: 'Agregar el bulto 2' }).click();
    await fabrica.getByLabel('Nombre (bulto 2, fila 1)').fill('LANCERO');
    await fabrica.getByLabel('Capa (bulto 2, fila 1)').fill('Natural');
    await fabrica.getByLabel('Mazos (bulto 2, fila 1)').fill('6');
    await fabrica.getByLabel('Para quién (bulto 2, fila 1)').fill('PRB Beta');
    await capture(fabrica, info, 'R12-fabrica-llena-con-su-cuenta');
    await sinDesborde(fabrica);
    await fabrica.getByRole('button', { name: 'Listo: avisar a Miami' }).click();
    await toast(fabrica, 'Listo: Miami ya puede ver la lista.');
    expect(servidor.listasFabrica.get(a.id)?.por).toBe('PRB Empaque');
    expect((servidor.vivos().get(`arrivals/${a.id}`)?.bales as unknown[] | undefined)?.length ?? 0).toBe(0);
    await fabrica.getByRole('button', { name: 'Mis envíos' }).click();
    await expect(item).toContainText('Avisaste a Miami el');
    await expect(item).toContainText('2 bultos · 16 mazos · 250 tabacos');
    await expect(item.getByText('Enviada')).toBeVisible();
    // Las líneas del programa no son para ella: vuelve a sus envíos.
    await fabrica.goto('./#/tabaco/catalogo');
    await fabrica.waitForURL((url) => url.hash === '#/fabrica');
    // Un envío de otro proveedor, ni escribiendo su dirección.
    await fabrica.goto(`./#/fabrica/${otra.id}`);
    await expect(fabrica.getByRole('heading', { name: 'Este envío ya no está' })).toBeVisible();

    // ---- Miami ve quién la llenó y la carga ----
    await go(admin, `/tabaco/almacen/llegadas/${a.id}`);
    const tarjeta = admin.getByRole('region', { name: 'Lista de la fábrica' });
    await expect(tarjeta).toContainText('La fábrica mandó la lista: 2 bultos · 16 mazos · 250 tabacos');
    await expect(tarjeta).toContainText('por PRB Empaque');
    await tarjeta.getByRole('button', { name: 'Usar esta lista' }).click();
    const lista = admin.getByRole('dialog', { name: 'Lista de empaque' });
    await expect(lista.getByText(/La lista de la fábrica/)).toBeVisible();
    await lista.getByRole('button', { name: 'Seguir' }).click();
    await expect(lista.getByLabel('Lo que leí')).toContainText('Leí 2 bultos · 16 mazos · 250 tabacos');
    await capture(admin, info, 'R12-miami-carga-la-lista-de-la-cuenta');

    // ---- En Usuarios: la cuenta de la fábrica, con su proveedor ----
    await admin.keyboard.press('Escape');
    await go(admin, '/tabaco/usuarios');
    await expect(accesos).toContainText(`Fábrica de ${PROVEEDOR} · empaque@example.com`);

    // ---- Cierra la sesión y vuelve a entrar con su correo ----
    await fabrica.goto('./#/fabrica');
    await fabrica.getByRole('button', { name: 'Cerrar sesión' }).click();
    await fabrica.waitForURL((url) => url.hash === '#/');
    await entrarConCorreo(fabrica, 'empaque@example.com', 'clave-de-la-fabrica');
    await fabrica.waitForURL((url) => url.hash === '#/fabrica');
    await expect(fabrica.getByRole('listitem', { name: `Envío ${a.code}` })).toBeVisible();
  });

  test('sin la migración 12, Usuarios no ofrece la cuenta de la fábrica', async ({ browser }, info) => {
    const movil = info.project.name === 'telefono';
    const { servidor } = servidorConDatos();
    servidor.capacidades = { pagosDeVendedor: true, mapaCompartido: true, envioFabrica: true };
    const admin = await navegador(browser, servidor, movil);
    await admin.goto('./#/');
    await entrarConCorreo(admin, ADMIN, CLAVE);
    await admin.waitForURL((url) => url.hash === '#/tabaco');
    await alDia(admin);
    await go(admin, '/tabaco/usuarios');
    const accesos = admin.locator('section', { has: admin.getByRole('heading', { name: 'Acceso con contraseña' }) }).first();
    await accesos.getByRole('button', { name: 'Invitar' }).click();
    const hoja = admin.getByRole('dialog', { name: 'Invitar al programa' });
    await expect(hoja.getByLabel('Entra como').locator('option')).toHaveCount(3);
  });
});
