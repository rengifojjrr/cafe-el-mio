// Ronda 11 · el envío de la fábrica (pedido del 10/12). Tres cosas:
//   1. La «CONTROL DE EMPAQUE» se carga tal como la manda la fábrica: clientes, fecha, resumen que cuadra, capas
//      mezcladas que hay que elegir, y cada bulto con para quién.
//   2. Al recibir, un bulto puede traer un mazo que la lista ponía en otro («vino otro»), o no llegar; las
//      diferencias dicen que esos mazos «llegaron en otro bulto» y no cuentan como falta.
//   3. La fábrica llena la lista por un enlace, sin cuenta (migración tabaco_11), y Miami la carga de un toque.
// Datos inventados; contra el servidor de mentira cuando hace falta.
import { expect, test, type Browser, type Page } from '@playwright/test';
import type { Arrival, Product } from '../../src/data/types';
import { buildLine } from '../../src/seed';
import { aDatos } from '../../src/servidor/registros';
import { ServidorFalso } from '../servidor-falso';
import { capture, enterAs, go, toast } from './helpers';
import { alDia, conServidorFalso, entrarConCorreo } from './servidor-helpers';

const VACIO = { cookies: [], origins: [] };
const ADMIN = 'admin-fabrica@example.com';
const CLAVE = 'clave-segura-1';

function seed() {
  const t = buildLine('tabaco', new Date());
  return { t, arrivals: t.arrivals as Arrival[], products: t.products as Product[] };
}

async function sinDesborde(page: Page): Promise<void> {
  const w = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  expect(w.scroll).toBeLessThanOrEqual(w.client);
}

test('la lista de la fábrica tal cual: clientes, fecha, resumen que cuadra y la capa mezclada', async ({ page }, info) => {
  const { arrivals } = seed();
  const a = arrivals.find((x) => x.status === 'produccion' && !x.bales?.length)!;
  await enterAs(page, 'tabaco:admin');
  await go(page, `/tabaco/almacen/llegadas/${a.id}`);
  await page.getByRole('button', { name: 'Cargar lista de empaque' }).click();
  const hoja = page.getByRole('dialog', { name: 'Lista de empaque' });
  const csv = [
    'CONTROL DE EMPAQUE,,,,,',
    'FECHA DE ENVIO: 5/12/2026,,,,,',
    'CLIENTES,TOTAL DE MAZOS,TOTAL DE TABACOS,,,',
    'PRB ALFA,60,"1,500",,,',
    'PRB BETA,40,"1,000",,,',
    'CANTIDAD TOTAL DE BULTOS,TOTAL DE MAZOS,TOTAL DE TABACOS,,,',
    '2,100,"2,500",,,',
    'CONTROL DE EMPAQUE,,,,,',
    'CLIENTE: PRB ALFA,,,,,',
    'NOMBRE,MEDIDA,CAPA,CAN/MZ,TOTAL/UNID,#BULTO',
    'TORO,6*52,HAB,50,"1,250",1',
    'TORPEDO,52,MAD,10,250,',
    'TOTAL,,,60,"1,500",',
    'CONTROL DE EMPAQUE,,,,,',
    'CLIENTE: PRB BETA,,,,,',
    'NOMBRE,MEDIDA,CAPA,CAN/MZ,TOTAL/UNID,#BULTO',
    'LANCERO,,"HAB, MAD",40,"1,000",2',
    'TOTAL PRB BETA,,,40,"1,000",',
  ].join('\n');
  await hoja.getByTestId('lista-empaque-archivo').setInputFiles({ name: 'control-de-empaque.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await expect(hoja.getByText(/la ordené/)).toBeVisible();
  await expect(hoja.getByText(/Salió de la fábrica el/)).toBeVisible();
  await expect(hoja.getByText('La lista trae bultos de 2 clientes: ¿cuáles entran en esta importación?')).toBeVisible();
  await expect(hoja.getByRole('checkbox', { name: 'Prb alfa' })).toBeChecked();
  await expect(hoja.getByRole('checkbox', { name: 'Prb beta' })).toBeChecked();
  await expect(hoja.getByLabel('Tabacos en total de la fila')).toHaveValue('4');
  await capture(page, info, 'R11-control-de-empaque-columnas');
  await hoja.getByRole('button', { name: 'Seguir' }).click();

  const leido = hoja.getByLabel('Lo que leí');
  await expect(leido).toContainText('Leí 2 bultos · 100 mazos · 2,500 tabacos');
  await expect(leido).toContainText('La hoja dice 2 bultos · 100 mazos · 2,500 tabacos: cuadra.');
  await expect(leido).toContainText('Prb alfa: 60 mazos ✓');
  await expect(leido).toContainText('Prb beta: 40 mazos ✓');
  await expect(hoja.getByText('Varias capas: elige')).toBeVisible();
  await hoja.getByLabel('Producto para «HAB, MAD LANCERO»').selectOption({ label: 'Churchill 7 × 48 · Habano' });
  await capture(page, info, 'R11-control-de-empaque-productos');
  await hoja.getByRole('button', { name: 'Seguir' }).click();

  await expect(hoja.getByLabel('Fecha de envío')).toHaveValue('2026-12-05');
  await expect(hoja.getByLabel('Para quién es el bulto 1')).toHaveValue('Prb alfa');
  await expect(hoja.getByLabel('Para quién es el bulto 2')).toHaveValue('Prb beta');
  await hoja.getByRole('button', { name: 'Guardar lista de empaque' }).click();
  await toast(page, 'Lista de empaque guardada: 2 bultos.');
  await expect(page.getByText('2 bultos · 100 en total · 1 mixto')).toBeVisible();
  await sinDesborde(page);
});

test('recibir: un bulto trae el mazo de otro y otro no llega; las diferencias lo dicen', async ({ page }, info) => {
  test.setTimeout(90_000);
  const { arrivals, products } = seed();
  const a = arrivals.find((x) => x.status === 'aduana' && x.bales?.length)!;
  const b1 = a.bales!.find((b) => b.number === '1')!;
  const b2 = a.bales!.find((b) => b.number === '2')!;
  const y = b2.items.find((i) => !b1.items.some((j) => j.productId === i.productId) && i.qty > 5)!;
  const Y = products.find((p) => p.id === y.productId)!;

  await enterAs(page, 'tabaco:admin');
  await go(page, '/tabaco/almacen?tab=llegadas');
  await page.getByRole('listitem', { name: `Importación ${a.code}` }).getByRole('button', { name: 'Confirmar bultos' }).click();
  await expect(page.getByRole('heading', { name: a.code, level: 1 })).toBeVisible();

  // Bulto 1: además de lo suyo, vinieron 5 mazos de Y (la lista los ponía en el bulto 2).
  await page.getByRole('button', { name: 'Contar el bulto 1', exact: true }).click();
  let bulto = page.getByRole('dialog', { name: 'Bulto 1' });
  await bulto.getByLabel('Buscar el producto que vino').fill(Y.name);
  await bulto.getByRole('list', { name: 'Productos para agregar al bulto' }).getByRole('button', { name: Y.name, exact: true }).click();
  await bulto.getByLabel(`Cantidad de Vinieron de ${Y.name}`).fill('5');
  await expect(bulto.getByText('Queda como «vino otro producto».')).toBeVisible();
  await expect(bulto.getByRole('button', { name: 'Bien, está completo' })).toBeDisabled();
  await capture(page, info, 'R11-bulto-vino-otro');
  await bulto.getByRole('button', { name: 'Guardar conteo' }).click();
  await toast(page, 'Bulto 1: vino otro.');

  // Bulto 2: le faltan esos 5 mazos de Y.
  await page.getByRole('button', { name: 'Contar el bulto 2', exact: true }).click();
  bulto = page.getByRole('dialog', { name: 'Bulto 2' });
  await bulto.getByLabel(`Cantidad de Contados de ${Y.name}`).fill(String(y.qty - 5));
  await bulto.getByRole('button', { name: 'Guardar conteo' }).click();
  await toast(page, 'Bulto 2: falta.');

  // Bulto 3: no llegó.
  await page.getByRole('button', { name: 'Contar el bulto 3', exact: true }).click();
  await page.getByRole('dialog', { name: 'Bulto 3' }).getByRole('button', { name: 'Este bulto no llegó' }).click();
  await toast(page, 'Bulto 3: no llegó.');

  for (const b of a.bales!.filter((x) => !['1', '2', '3'].includes(x.number))) {
    await page.getByRole('button', { name: `Bulto ${b.number}: bien`, exact: true }).click();
    await toast(page, `Bulto ${b.number}: bien.`);
  }
  await expect(page.getByText(`Vinieron 5 mazos de ${Y.name} (no estaba en la lista)`).first()).toBeVisible();
  await page.getByRole('button', { name: 'Recibir en almacén' }).click();
  await page.getByRole('dialog', { name: `Recibir ${a.code}` }).getByRole('button', { name: 'Recibir en almacén' }).click();
  await toast(page, new RegExp(`${a.code} recibida`));

  const dif = page.getByRole('region', { name: 'Diferencias de la importación' });
  const movidos = dif.getByLabel('Llegaron en otro bulto');
  await expect(movidos).toContainText('5 llegaron en otro bulto (no faltan)');
  await expect(movidos).toContainText(`${Y.name}: 5 mazos en otro bulto`);
  await capture(page, info, 'R11-diferencias-otro-bulto');
  const csvText = await page.evaluate(async (u) => (await fetch(u)).text(), (await dif.getByTestId('diferencias-csv').getAttribute('href'))!);
  expect(csvText).toContain('Llegaron en otro bulto (no faltan): 5');
  expect(csvText).toContain('No venía en este bulto');
  await sinDesborde(page);
});

// ---------- El enlace de la fábrica (migración tabaco_11) ----------

/** Un servidor con los datos de ejemplo y una cuenta de Administración. */
function servidorConDatos(): { servidor: ServidorFalso; a: Arrival } {
  const { t, arrivals } = seed();
  const a = arrivals.find((x) => x.kind === 'import' && x.status === 'produccion' && !x.bales?.length)!;
  const settings = (t.settings as Record<string, unknown>[])[0]!;
  settings.dataMode = 'real';
  const servidor = new ServidorFalso();
  servidor.capacidades = { pagosDeVendedor: true, mapaCompartido: true, envioFabrica: true };
  servidor.sembrar(
    Object.entries(t).flatMap(([tabla, filas]) =>
      tabla === 'photos' || tabla === 'templates' ? [] : (filas as Record<string, unknown>[]).map((fila) => ({ tabla, id: String(fila.id), datos: aDatos(tabla, fila) })),
    ),
  );
  servidor.agregarUsuario(ADMIN, CLAVE, { rol: 'admin', usuario_app: 't-usr_admin', tienda: null, nombre: 'PRB Admin' });
  return { servidor, a };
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

test.describe('el enlace de la fábrica', () => {
  test.use({ storageState: VACIO });

  test('la fábrica llena la lista por su enlace, sin cuenta, y Miami la carga de un toque', async ({ browser }, info) => {
    test.setTimeout(150_000);
    const movil = info.project.name === 'telefono';
    const { servidor, a } = servidorConDatos();

    // Administración crea el enlace desde la importación.
    const admin = await navegador(browser, servidor, movil);
    await admin.goto('./#/');
    await entrarConCorreo(admin, ADMIN, CLAVE);
    await admin.waitForURL((url) => url.hash === '#/tabaco');
    await alDia(admin);
    await go(admin, `/tabaco/almacen/llegadas/${a.id}`);
    const tarjeta = admin.getByRole('region', { name: 'Lista de la fábrica' });
    await expect(tarjeta).toContainText('Que la fábrica escriba la lista de empaque');
    await tarjeta.getByRole('button', { name: 'Enlace para la fábrica' }).click();
    const hoja = admin.getByRole('dialog', { name: 'Enlace para la fábrica' });
    await expect(hoja).toContainText('ni productos, ni precios, ni costos, ni clientes');
    await hoja.getByLabel('¿Para quién es?').fill('PRB Empaque');
    await hoja.getByRole('button', { name: 'Crear link' }).click();
    const campo = hoja.getByLabel('Link de la fábrica');
    await expect(campo).toHaveValue(/\/gestion\/#\/envio\/[0-9a-f]{48}$/);
    const link = await campo.inputValue();
    await expect(hoja.getByRole('link', { name: 'Mandar por WhatsApp' })).toHaveAttribute('href', new RegExp(`PRB%20Empaque.*${encodeURIComponent(a.code)}`));
    await capture(admin, info, 'R11-enlace-fabrica-creado');
    await hoja.getByRole('button', { name: 'Listo' }).click();
    await expect(hoja.getByRole('list', { name: 'Links de la fábrica' }).getByRole('listitem')).toContainText('nadie lo ha abierto');
    await hoja.getByRole('button', { name: 'Cerrar' }).click();

    // La fábrica lo abre en su teléfono (sin cuenta) y escribe dos bultos.
    const fabrica = await navegador(browser, servidor, movil);
    await fabrica.goto(`./#/envio/${link.split('#/envio/')[1]}`);
    await expect(fabrica.getByRole('heading', { level: 1 })).toHaveText('Lista de empaque');
    await expect(fabrica.getByText(`Envío ${a.code} · PRB Empaque`)).toBeVisible();
    for (const fuera of ['Precio', 'Costo', 'Catálogo', 'Inventario']) await expect(fabrica.getByText(fuera, { exact: true })).toHaveCount(0);
    await fabrica.getByLabel('Salió de la fábrica el').fill('2026-12-05');
    await fabrica.getByLabel('Nombre (bulto 1, fila 1)').fill('TORO');
    await fabrica.getByLabel('Medida (bulto 1, fila 1)').fill('6*52');
    await fabrica.getByLabel('Capa (bulto 1, fila 1)').fill('HAB');
    await fabrica.getByLabel('Mazos (bulto 1, fila 1)').fill('10');
    await fabrica.getByLabel('Tabacos en total (bulto 1, fila 1)').fill('250');
    await fabrica.getByLabel('Para quién (bulto 1, fila 1)').fill('PRB Alfa');
    await fabrica.getByRole('button', { name: 'Otro tabaco en el bulto 1' }).click();
    await expect(fabrica.getByLabel('Para quién (bulto 1, fila 2)')).toHaveValue('PRB Alfa');
    await fabrica.getByLabel('Nombre (bulto 1, fila 2)').fill('TORPEDO');
    await fabrica.getByLabel('Medida (bulto 1, fila 2)').fill('52');
    await fabrica.getByLabel('Capa (bulto 1, fila 2)').fill('MAD');
    await fabrica.getByLabel('Mazos (bulto 1, fila 2)').fill('4');
    // Guardar a medias.
    await fabrica.getByRole('button', { name: 'Guardar', exact: true }).click();
    await toast(fabrica, 'Guardada. Puedes seguir más tarde con este mismo enlace.');
    await expect(fabrica.getByLabel('Totales')).toContainText('1 bulto · 14 mazos · 250 tabacos');

    // Miami ya lo ve a medias (la tarjeta pregunta otra vez al volver a la pestaña).
    await admin.reload();
    await expect(admin.getByRole('region', { name: 'Lista de la fábrica' })).toContainText('La fábrica está llenando la lista: 1 bulto · 14 mazos · 250 tabacos');

    // La fábrica agrega el bulto 2 y avisa que está lista.
    await fabrica.getByRole('button', { name: 'Agregar el bulto 2' }).click();
    await fabrica.getByLabel('Nombre (bulto 2, fila 1)').fill('LANCERO');
    await fabrica.getByLabel('Capa (bulto 2, fila 1)').fill('Natural');
    await fabrica.getByLabel('Mazos (bulto 2, fila 1)').fill('6');
    await fabrica.getByLabel('Para quién (bulto 2, fila 1)').fill('PRB Beta');
    const totales = fabrica.getByLabel('Totales');
    await expect(totales).toContainText('2 bultos · 20 mazos · 250 tabacos');
    await expect(totales).toContainText('PRB Alfa: 1 bulto · 14 mazos · 250 tabacos');
    await expect(totales).toContainText('PRB Beta: 1 bulto · 6 mazos');
    await capture(fabrica, info, 'R11-fabrica-llena-la-lista');
    await sinDesborde(fabrica);
    await fabrica.getByRole('button', { name: 'Listo: avisar a Miami' }).click();
    await toast(fabrica, 'Listo: Miami ya puede ver la lista.');
    await expect(totales).toContainText('Lista para Miami desde el');
    expect(servidor.listasFabrica.get(a.id)?.filas).toHaveLength(3);
    // La importación no cambió: lo de la fábrica queda aparte hasta que Miami lo carga.
    expect((servidor.vivos().get(`arrivals/${a.id}`)?.bales as unknown[] | undefined)?.length ?? 0).toBe(0);

    // Miami la carga: mismas columnas y productos que con el Excel.
    await admin.reload();
    const tarjeta2 = admin.getByRole('region', { name: 'Lista de la fábrica' });
    await expect(tarjeta2).toContainText('La fábrica mandó la lista: 2 bultos · 20 mazos · 250 tabacos');
    await expect(tarjeta2).toContainText('salió de la fábrica el');
    await tarjeta2.getByRole('button', { name: 'Usar esta lista' }).click();
    const lista = admin.getByRole('dialog', { name: 'Lista de empaque' });
    await expect(lista.getByText(/La lista de la fábrica/)).toBeVisible();
    await expect(lista.getByRole('checkbox', { name: 'PRB Alfa' })).toBeChecked();
    await lista.getByRole('button', { name: 'Seguir' }).click();
    await expect(lista.getByLabel('Lo que leí')).toContainText('Leí 2 bultos · 20 mazos · 250 tabacos');
    await lista.getByLabel('Producto para «Natural LANCERO»').selectOption({ label: 'Churchill 7 × 48 · Habano' });
    await capture(admin, info, 'R11-miami-usa-la-lista');
    await lista.getByRole('button', { name: 'Seguir' }).click();
    await expect(lista.getByLabel('Fecha de envío')).toHaveValue('2026-12-05');
    await expect(lista.getByLabel('Para quién es el bulto 2')).toHaveValue('PRB Beta');
    await lista.getByRole('button', { name: 'Guardar lista de empaque' }).click();
    await toast(admin, 'Lista de empaque guardada: 2 bultos.');
    await expect(admin.getByText('2 bultos · 20 en total · 1 mixto')).toBeVisible();
    await expect(admin.getByRole('region', { name: 'Lista de la fábrica' })).toContainText('ya la cargaste');
    await sinDesborde(admin);

    // Cuando Miami empieza a recibir, la fábrica ya no la cambia.
    const reg = servidor.registros.get(`arrivals/${a.id}`)!;
    reg.datos = { ...reg.datos, status: 'confirmando' };
    await fabrica.reload();
    await expect(fabrica.getByText('En Miami ya están recibiendo este envío: la lista ya no se cambia.')).toBeVisible();
    await expect(fabrica.getByRole('button', { name: 'Listo: avisar a Miami' })).toHaveCount(0);
    await expect(fabrica.getByLabel('Nombre (bulto 2, fila 1)')).toHaveValue('LANCERO');

    await admin.context().close();
    await fabrica.context().close();
  });

  test('un enlace de la fábrica vencido, anulado o inventado no abre nada', async ({ browser }, info) => {
    test.skip(info.project.name !== 'telefono', 'Una vez basta.');
    const { servidor, a } = servidorConDatos();
    servidor.enlacesEnvio.push({ id: 'env-zz', token: 'ef'.repeat(24), llegada: a.id, nombre: 'PRB Empaque', creado_en: new Date().toISOString(), vence: Date.now() - 1000, anulado_en: null, vistas: 0, visto_en: null });
    const page = await navegador(browser, servidor, true);
    await page.goto(`./#/envio/${'cd'.repeat(24)}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Este enlace no vale');
    await go(page, `/envio/${'ef'.repeat(24)}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Este enlace venció');
    servidor.enlacesEnvio[0]!.vence = Date.now() + 86_400_000;
    servidor.enlacesEnvio[0]!.anulado_en = new Date().toISOString();
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Este enlace ya no está activo');
    await expect(page.getByText(a.code)).toHaveCount(0);
    await page.context().close();
  });
});
