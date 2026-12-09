// El mapa compartido (migración tabaco_10): Administración crea un link de solo lectura, otra persona
// lo abre sin entrar y ve los locales por visitar en el mapa; al anularlo deja de abrir. Todo contra
// el servidor de mentira (tests/servidor-falso.ts), con datos inventados.
import { expect, test, type Browser, type Page } from '@playwright/test';
import { ServidorFalso } from '../servidor-falso';
import { capture, go, toast } from './helpers';
import { alDia, conServidorFalso, entrarConCorreo } from './servidor-helpers';

const VACIO = { cookies: [], origins: [] };
const ADMIN = 'admin-mapa@example.com';
const CLAVE = 'clave-segura-1';
const TOKEN = 'ab'.repeat(24);

async function navegador(browser: Browser, servidor: ServidorFalso, viewport: { width: number; height: number }): Promise<Page> {
  const context = await browser.newContext({ storageState: VACIO, viewport, locale: 'es-US', timezoneId: 'America/Chicago', serviceWorkers: 'block' });
  await conServidorFalso(context, servidor);
  return context.newPage();
}

const prospecto = (id: string, name: string, lat: number, lng: number, zoneId: string, extra: Record<string, unknown> = {}) => ({
  tabla: 'stores',
  id,
  datos: { id, name, type: 'Licorería', address: `${id.length}00 PRB St`, city: 'Pruebaville', zoneId, lat, lng, status: 'prospecto', phone: '(555) 010-0000', notes: 'Nota interna PRB', sellerId: 'zz-vendedor', ...extra },
});

/** Un servidor con Houston, dos zonas y locales inventados, y un link vigente. */
function servidorConMapa(): ServidorFalso {
  const s = new ServidorFalso();
  s.sembrar([
    {
      tabla: 'settings',
      id: 'settings',
      datos: { id: 'settings', markets: [{ id: 'miami', name: 'Miami', lat: 25.79, lng: -80.27 }, { id: 'houston', name: 'Houston', lat: 29.76, lng: -95.37 }] },
    },
    { tabla: 'zones', id: 'zz-zn', datos: { id: 'zz-zn', name: 'PRB Norte', marketId: 'houston' } },
    { tabla: 'zones', id: 'zz-zs', datos: { id: 'zz-zs', name: 'PRB Sur', marketId: 'houston' } },
    { tabla: 'zones', id: 'zz-zm', datos: { id: 'zz-zm', name: 'PRB Miami', marketId: 'miami' } },
    ...Array.from({ length: 6 }, (_, i) => prospecto(`zz-n${i + 1}`, `PRB Norte ${i + 1}`, 29.85 + i * 0.02, -95.4 + i * 0.01, 'zz-zn')),
    prospecto('zz-s1', 'PRB Sur 1', 29.6, -95.3, 'zz-zs'),
    prospecto('zz-s2', 'PRB Sur 2', 29.55, -95.25, 'zz-zs'),
    // No salen: ya es cliente, ya se visitó (dijo que no), es de Miami.
    prospecto('zz-c1', 'PRB Cliente', 29.7, -95.35, 'zz-zn', { status: 'activo' }),
    prospecto('zz-v1', 'PRB Ya visitado', 29.71, -95.36, 'zz-zn', { prospectVisits: [{ at: '2026-12-01T15:00:00Z', result: 'no_interesa' }] }),
    prospecto('zz-m1', 'PRB Miami 1', 25.8, -80.2, 'zz-zm'),
  ]);
  s.enlacesMapa.push({ id: 'map-zz', token: TOKEN, nombre: 'PRB Persona', mercado: 'houston', creado_en: new Date().toISOString(), vence: Date.now() + 30 * 86_400_000, anulado_en: null, vistas: 0, visto_en: null });
  return s;
}

test.describe('el mapa compartido', () => {
  test.use({ storageState: VACIO });

  test('quien recibe el link ve, sin entrar, solo los locales por visitar de Houston en el mapa', async ({ browser }, info) => {
    const servidor = servidorConMapa();
    const telefono = info.project.name === 'telefono';
    const page = await navegador(browser, servidor, telefono ? { width: 390, height: 844 } : { width: 1280, height: 800 });
    await page.goto(`./#/mapa/${TOKEN}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Rutas de Houston');
    await expect(page.getByText('8 locales por visitar en 2 zonas')).toBeVisible();
    const zonas = page.getByRole('tablist', { name: 'Zona' });
    await expect(zonas.getByRole('tab')).toHaveText([/Todas\s*8/, /PRB Norte\s*6/, /PRB Sur\s*2/]);
    // Todas: el mapa con los 8 puntos y la lista de zonas.
    await expect(page.getByRole('region', { name: 'Mapa de todos los locales por visitar' })).toBeVisible();
    await expect(page.locator('.leaflet-marker-icon')).toHaveCount(8);
    await capture(page, info, 'M-mapa-compartido-todas');

    // Una zona: las paradas en orden, el mapa con la línea y los tramos de Google Maps.
    await page.getByRole('list', { name: 'Zonas' }).getByRole('button', { name: /PRB Norte/ }).click();
    const paradas = page.getByRole('list', { name: 'Paradas de PRB Norte' }).getByRole('listitem');
    await expect(paradas).toHaveCount(6);
    await expect(paradas.first()).toHaveAccessibleName('Parada 1: PRB Norte 1');
    await expect(paradas.first()).toContainText('Licorería · 500 PRB St, Pruebaville, TX');
    await expect(paradas.first().getByRole('link', { name: 'Cómo llegar' })).toHaveAttribute('href', /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=PRB%20Norte%201%2C%20500%20PRB%20St%2C%20Pruebaville%2C%20TX&travelmode=driving$/);
    await expect(page.getByRole('link', { name: /Paradas \d a \d en Google Maps/ })).toHaveCount(2);
    await expect(page.locator('.leaflet-marker-icon')).toHaveCount(6);
    await capture(page, info, 'M-mapa-compartido-zona');

    // Nada de lo interno: ni teléfonos, ni notas, ni los que no tocan, ni los de Miami, ni entrar.
    for (const fuera of ['(555) 010-0000', 'Nota interna PRB', 'PRB Cliente', 'PRB Ya visitado', 'PRB Miami 1', 'Anotar visita', 'Ver ficha']) await expect(page.getByText(fuera)).toHaveCount(0);
    await expect(page.getByTestId('cambiar-rol')).toHaveCount(0);
    expect(servidor.enlacesMapa[0]!.vistas).toBe(1);

    const w = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
    expect(w.scroll).toBeLessThanOrEqual(w.client);
    await page.context().close();
  });

  test('un link vencido, anulado o inventado no muestra nada', async ({ browser }, info) => {
    test.skip(info.project.name !== 'telefono', 'Una vez basta.');
    const servidor = servidorConMapa();
    const page = await navegador(browser, servidor, { width: 390, height: 844 });
    await page.goto(`./#/mapa/${'cd'.repeat(24)}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Este enlace no vale');
    await expect(page.getByText('Pídele uno nuevo a quien te lo mandó.')).toBeVisible();
    servidor.enlacesMapa[0]!.vence = Date.now() - 1000;
    await go(page, `/mapa/${TOKEN}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Este enlace venció');
    await expect(page.getByText('PRB Norte 1')).toHaveCount(0);
    await page.context().close();
  });

  test('Administración crea el link, lo manda y lo anula; con eso deja de abrir', async ({ browser }, info) => {
    test.skip(info.project.name !== 'telefono', 'Una vez basta: usa dos navegadores.');
    const servidor = new ServidorFalso();
    servidor.capacidades = { pagosDeVendedor: true, mapaCompartido: true };
    servidor.agregarUsuario(ADMIN, CLAVE, { rol: 'admin', usuario_app: 't-usr_admin', tienda: null, nombre: 'PRB Admin' });

    const admin = await navegador(browser, servidor, { width: 390, height: 844 });
    await admin.goto('./#/');
    await entrarConCorreo(admin, ADMIN, CLAVE);
    await admin.waitForURL((url) => url.hash === '#/tabaco');
    await alDia(admin);
    await go(admin, '/tabaco/recorridos');
    await admin.getByRole('button', { name: 'Compartir mapa' }).click();
    const hoja = admin.getByRole('dialog', { name: 'Compartir el mapa' });
    await expect(hoja).toContainText('No ve teléfonos, notas, vendedores, clientes ni ventas.');
    await expect(hoja.getByText('Todavía no hay ninguno.')).toBeVisible();
    await expect(hoja.getByLabel('¿Para quién es?')).toHaveAttribute('required', '');
    await hoja.getByLabel('¿Para quién es?').fill('PRB Persona de afuera');
    await hoja.getByLabel('El link vale').selectOption('7');
    await hoja.getByRole('button', { name: 'Crear link' }).click();
    const campo = hoja.getByLabel('Link del mapa');
    await expect(campo).toHaveValue(/\/gestion\/#\/mapa\/[0-9a-f]{48}$/);
    const link = await campo.inputValue();
    await expect(hoja.getByRole('link', { name: 'Mandar por WhatsApp' })).toHaveAttribute('href', /PRB%20Persona%20de%20afuera/);
    await hoja.getByRole('button', { name: 'Listo' }).click();
    const fila = hoja.getByRole('list', { name: 'Links del mapa' }).getByRole('listitem');
    await expect(fila).toHaveCount(1);
    await expect(fila).toContainText('PRB Persona de afuera');
    await expect(fila).toContainText('nadie lo ha abierto');
    await expect(fila).toContainText('Activo');

    // La otra persona lo abre en su teléfono, sin cuenta (no hay prospectos todavía).
    const visita = await navegador(browser, servidor, { width: 390, height: 844 });
    await visita.goto(`./#/mapa/${link.split('#/mapa/')[1]}`);
    await expect(visita.getByRole('heading', { level: 1 })).toHaveText('Rutas de Miami');
    await expect(visita.getByText('Por ahora no hay locales por visitar en Miami.')).toBeVisible();

    // Administración lo anula: deja de abrir.
    await hoja.getByRole('button', { name: 'Anular' }).click();
    await toast(admin, 'Link anulado: ya no abre.');
    await expect(fila).toContainText('Anulado');
    await expect(fila).toContainText('abierto 1 vez');
    await visita.reload();
    await expect(visita.getByRole('heading', { level: 1 })).toHaveText('Este enlace ya no está activo');
    await admin.context().close();
    await visita.context().close();
  });
});
