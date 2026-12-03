// Sitio web → app: el servidor escribe los pedidos de la tienda en línea y las solicitudes
// (`webRequests`) y un aviso para cada administrador. Administración los ve en «Web», los abre desde
// la campana, los confirma y les pone una nota (y el cambio sube al servidor); con textos largos
// nada se sale del teléfono. Un vendedor no los ve. Contra el servidor de mentira, sin internet.
import { expect, test, type Page } from '@playwright/test';
import type { Store, User, WebRequest } from '../../src/data/types';
import { buildLine } from '../../src/seed';
import { aDatos } from '../../src/servidor/registros';
import { ServidorFalso } from '../servidor-falso';
import { go, toast } from './helpers';
import { alDia, conServidorFalso, entrarConCorreo } from './servidor-helpers';

const VACIO = { cookies: [], origins: [] };
const CLAVE = 'clave-segura-1';

test.use({ storageState: VACIO });

function servidorConLaWeb(): { servidor: ServidorFalso; admin: User; vendedor: User } {
  const t = buildLine('tabaco', new Date());
  (t.settings as Record<string, unknown>[])[0]!.dataMode = 'real';
  const users = t.users as User[];
  const stores = t.stores as Store[];
  const admin = users.find((u) => u.role === 'admin')!;
  const vendedor = users.find((u) => u.role === 'seller' && u.active && stores.some((s) => s.sellerId === u.id))!;
  const servidor = new ServidorFalso();
  servidor.sembrar(
    Object.entries(t).flatMap(([tabla, filas]) =>
      tabla === 'photos' || tabla === 'templates' ? [] : (filas as Record<string, unknown>[]).map((fila) => ({ tabla, id: String(fila.id), datos: aDatos(tabla, fila) })),
    ),
  );
  const hace = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
  // Lo que escribe la función del servidor (datos de ejemplo; uno con textos largos, como pasa de verdad).
  const pedido: Omit<WebRequest, 'id'> = {
    ref: 'TNC-7K2M9Q',
    kind: 'pedido',
    lang: 'es',
    createdAt: hace(90),
    status: 'nuevo',
    name: 'Cliente de Ejemplo',
    company: '',
    email: 'cliente@example.com',
    phone: '(305) 555-0100',
    message: 'Dejar en la puerta, por favor.',
    fields: {},
    lines: [
      { sku: 'SKU-001', name: 'Producto de ejemplo', presentation: 'Caja de 10', qty: 2, unitPrice: 45, lineTotal: 90 },
      { sku: 'SKU-002', name: 'Otro producto de ejemplo', presentation: 'Unidad', qty: 1, unitPrice: 12.5, lineTotal: 12.5 },
    ],
    units: 3,
    total: 102.5,
    shipping: { line1: '100 Calle Ejemplo', line2: 'Apto 2', city: 'Miami', state: 'FL', zip: '33101' },
    ageChecked: true,
    history: [{ status: 'nuevo', at: hace(90), by: 'web' }],
  };
  const mayorista: Omit<WebRequest, 'id'> = {
    ref: 'SOL-AB12CD',
    kind: 'mayorista',
    lang: 'en',
    createdAt: hace(30),
    status: 'nuevo',
    name: 'María Fernanda Gutiérrez Villalobos de la Torre',
    company: 'Distribuidora Ejemplo de Productos para Tiendas de Conveniencia y Gasolineras del Sur de la Florida LLC',
    email: 'compras.departamento.de.distribucion.mayorista.de.la.empresa@ejemplo-de-una-empresa-con-nombre-largo.example.com',
    phone: '+1 (305) 555-0199',
    message: `Queremos precios por volumen para 14 locales. ${'Textolargosinespacios'.repeat(8)}\nSegunda línea del mensaje.`,
    fields: { businessType: 'Cadena de tiendas de conveniencia y estaciones de servicio', region: 'Sur de Florida (Miami-Dade, Broward y Palm Beach)', interest: 'ambos' },
    history: [{ status: 'nuevo', at: hace(30), by: 'web' }],
  };
  servidor.sembrar([
    { tabla: 'webRequests', id: 'web-TNC-7K2M9Q', datos: pedido as unknown as Record<string, unknown> },
    { tabla: 'webRequests', id: 'web-SOL-AB12CD', datos: mayorista as unknown as Record<string, unknown> },
    ...[pedido, mayorista].map((w) => ({
      tabla: 'notifications',
      id: `ntf-web-${w.ref}-${admin.id}`,
      datos: {
        userId: admin.id,
        kind: 'web_nueva',
        title: w.kind === 'pedido' ? `Pedido de la web ${w.ref}` : 'Solicitud mayorista de la web',
        body: [w.company || w.name, w.total !== undefined ? `$${w.total.toFixed(2)}` : ''].filter(Boolean).join(' · '),
        link: `/tabaco/web/web-${w.ref}`,
        at: w.createdAt,
        read: false,
      },
    })),
  ]);
  servidor.agregarUsuario('admin@example.com', CLAVE, { rol: 'admin', usuario_app: admin.id, tienda: null, nombre: 'Admin' });
  servidor.agregarUsuario('vendedor@example.com', CLAVE, { rol: 'seller', usuario_app: vendedor.id, tienda: null, nombre: vendedor.name });
  return { servidor, admin, vendedor };
}

async function sinSalirse(page: Page, donde: string): Promise<void> {
  await page.waitForTimeout(400);
  const w = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  expect(w.scroll, `${donde}: más ancho que la pantalla`).toBeLessThanOrEqual(w.client + 1);
}

test('Administración abre el pedido de la web desde la campana, lo confirma y le pone una nota; el cambio sube al servidor', async ({ browser }, info) => {
  test.setTimeout(120_000);
  const { servidor, admin } = servidorConLaWeb();
  const movil = info.project.name === 'telefono';
  const context = await browser.newContext({ storageState: VACIO, viewport: movil ? { width: 390, height: 844 } : { width: 1280, height: 800 }, locale: 'es-US', timezoneId: 'America/New_York', serviceWorkers: 'block', isMobile: movil, hasTouch: movil });
  await conServidorFalso(context, servidor);
  const page = await context.newPage();
  await page.goto('./#/');
  await entrarConCorreo(page, 'admin@example.com', CLAVE);
  await page.waitForURL((url) => url.hash === '#/tabaco');
  await alDia(page);

  // Centro de mando: «Web: 2 nuevos» lleva a la lista.
  await expect(page.getByRole('link', { name: 'Web: 2 nuevos' })).toBeVisible();

  // La campana → el aviso → el pedido.
  await page.getByRole('link', { name: /^Avisos/ }).click();
  await page.getByTestId('aviso').filter({ hasText: 'Pedido de la web TNC-7K2M9Q' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Pedido TNC-7K2M9Q' })).toBeVisible();
  const contacto = page.getByRole('region', { name: 'Contacto' });
  await expect(contacto.getByRole('link', { name: 'cliente@example.com' })).toHaveAttribute('href', 'mailto:cliente@example.com');
  await expect(contacto.getByRole('link', { name: '(305) 555-0100' })).toHaveAttribute('href', 'tel:3055550100');
  await expect(page.getByTestId('web-total')).toHaveText('$102.50');
  await expect(page.getByText('100 Calle Ejemplo')).toBeVisible();
  await expect(page.getByText('21+ comprobado')).toBeVisible();
  await expect(page.getByText('Dejar en la puerta, por favor.')).toBeVisible();

  await page.getByRole('button', { name: 'Confirmar pedido' }).click();
  await toast(page, 'TNC-7K2M9Q: Confirmado.');
  await expect(page.getByRole('region', { name: 'Estado' }).getByText('Confirmado', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Marcar entregado' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Nota interna' }).fill('Confirmado por teléfono; entrega el martes.');
  await page.getByRole('button', { name: 'Guardar nota' }).click();
  await toast(page, 'Nota guardada.');
  await expect(page.getByRole('region', { name: 'Historial' }).getByText(/La web \(el cliente\)/)).toBeVisible();
  if (movil) await sinSalirse(page, 'detalle del pedido');

  // La lista: un nuevo (la solicitud), filtros por tipo y estado.
  await page.getByRole('link', { name: '‹ Web' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Web' })).toBeVisible();
  await expect(page.getByTestId('web-nuevos')).toHaveText('1 nuevo');
  await expect(page.locator('[data-web]')).toHaveCount(2);
  await expect(page.locator('[data-web="TNC-7K2M9Q"]')).toContainText('$102.50');
  await expect(page.locator('[data-web="TNC-7K2M9Q"]')).toContainText('Confirmado');
  await page.getByRole('group', { name: 'Tipo' }).getByRole('button', { name: /Mayoristas/ }).click();
  await expect(page.locator('[data-web]')).toHaveCount(1);
  await expect(page.locator('[data-web="SOL-AB12CD"]')).toContainText('Nueva');
  if (movil) await sinSalirse(page, 'lista con textos largos');
  await page.getByRole('group', { name: 'Tipo' }).getByRole('button', { name: /^Todo/ }).click();
  await page.getByRole('tablist', { name: 'Estado' }).getByRole('tab', { name: /^En curso/ }).click();
  await expect(page.locator('[data-web]')).toHaveCount(1);
  await expect(page.locator('[data-web="TNC-7K2M9Q"]')).toBeVisible();

  // La solicitud larga: enlaces, campos en palabras y nada más ancho que el teléfono.
  await go(page, '/tabaco/web/web-SOL-AB12CD');
  await expect(page.getByRole('heading', { level: 1, name: 'Mayorista SOL-AB12CD' })).toBeVisible();
  await expect(page.getByText('Mazos y premium')).toBeVisible();
  await expect(page.getByText('Tipo de negocio')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pasar a «En curso»' })).toBeVisible();
  if (movil) await sinSalirse(page, 'detalle de la solicitud larga');

  // El cambio llegó al servidor: el cliente ve «Confirmado» en la web.
  await alDia(page);
  await expect.poll(() => (servidor.vivos().get('webRequests/web-TNC-7K2M9Q') as { status?: string } | undefined)?.status).toBe('en_curso');
  const enServidor = servidor.vivos().get('webRequests/web-TNC-7K2M9Q') as unknown as WebRequest;
  expect(enServidor.note).toBe('Confirmado por teléfono; entrega el martes.');
  expect(enServidor.history.map((h) => h.status)).toEqual(['nuevo', 'en_curso']);
  expect(enServidor.total).toBe(102.5);
  // Abrir cada uno (desde la campana o con el link) dejó leído su aviso.
  const aviso = (ref: string) => (servidor.vivos().get(`notifications/ntf-web-${ref}-${admin.id}`) as { read?: boolean } | undefined)?.read;
  expect(aviso('TNC-7K2M9Q')).toBe(true);
  expect(aviso('SOL-AB12CD')).toBe(true);
  await context.close();
});

test('un vendedor no ve «Web» ni le llega nada de la web', async ({ browser }, info) => {
  test.setTimeout(120_000);
  const { servidor } = servidorConLaWeb();
  const movil = info.project.name === 'telefono';
  const context = await browser.newContext({ storageState: VACIO, viewport: movil ? { width: 390, height: 844 } : { width: 1280, height: 800 }, locale: 'es-US', timezoneId: 'America/New_York', serviceWorkers: 'block', isMobile: movil, hasTouch: movil });
  await conServidorFalso(context, servidor);
  const page = await context.newPage();
  await page.goto('./#/');
  await entrarConCorreo(page, 'vendedor@example.com', CLAVE);
  await page.waitForURL((url) => url.hash === '#/tabaco');
  await alDia(page);
  // Ni en el menú de abajo ni en «Más» (teléfono), ni en el menú de la izquierda (computadora).
  if (movil) {
    await page.getByRole('navigation', { name: 'Menú' }).getByRole('button', { name: 'Más' }).click();
    await expect(page.getByRole('dialog', { name: 'Más' }).getByRole('link').first()).toBeVisible();
  } else {
    await expect(page.getByRole('navigation', { name: 'Menú principal' }).getByRole('link').first()).toBeVisible();
  }
  await expect(page.getByRole('link', { name: 'Web', exact: true })).toHaveCount(0);
  if (movil) await page.keyboard.press('Escape');
  await go(page, '/tabaco/web');
  await expect(page.getByText('Esta pantalla no es para tu rol')).toBeVisible();
  const enElTelefono = await page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const req = indexedDB.open('tabaco-datos');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const c = db.transaction('webRequests').objectStore('webRequests').count();
          c.onsuccess = () => {
            db.close();
            resolve(c.result);
          };
          c.onerror = () => reject(c.error);
        };
      }),
  );
  expect(enElTelefono).toBe(0);
  await context.close();
});
