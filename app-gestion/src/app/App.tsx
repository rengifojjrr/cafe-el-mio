import { lazy, Suspense, type ComponentType, type ReactNode } from 'react';
import { createHashRouter, RouterProvider, useRouteError } from 'react-router';
import { Portada } from '../features/home/Portada';
import { Loading } from '../ui/kit';
import { ToastProvider } from '../ui/toast';
import { RootLayout } from './RootLayout';

function page<T extends Record<string, ComponentType>>(loader: () => Promise<T>, name: keyof T): ReactNode {
  const C = lazy(() => loader().then((m) => ({ default: m[name] as ComponentType })));
  return (
    <Suspense fallback={<Loading rows={3} />}>
      <C />
    </Suspense>
  );
}

const home = () => import('../features/home/LineHome');
const catalog = () => import('../features/catalog/pages');
const catalogImport = () => import('../features/catalog/import');
const batchPhotos = () => import('../features/catalog/batch-photos');
const warehouse = () => import('../features/warehouse/WarehousePage');
const stores = () => import('../features/stores/pages');
const recorridosPage = () => import('../features/stores/recorridos');
const equipoPage = () => import('../features/equipo/EquipoPage');
const contracts = () => import('../features/contracts/pages');
const contractsHub = () => import('../features/contracts/hub');
const consignment = () => import('../features/consignment/pages');
const money = () => import('../features/money/pages');
const insight = () => import('../features/insight/pages');
const comms = () => import('../features/comms/pages');
const admin = () => import('../features/admin/pages');
const direccion = () => import('../features/direccion/DireccionPage');
const red = () => import('../features/red/pages');
const sales = () => import('../features/sales/pages');
const acceso = () => import('../features/acceso/AccesoPage');
const mapaCompartido = () => import('../features/mapa/MapaCompartidoPage');
const envioFabrica = () => import('../features/envio/EnvioFabricaPage');
const misEnviosFabrica = () => import('../features/envio/MisEnvios');
const web = () => import('../features/web/pages');
const LineLayoutLazy = lazy(() => import('./LineLayout').then((m) => ({ default: m.LineLayout })));

function RouteError() {
  const err = useRouteError() as Error | undefined;
  return (
    <div className="mx-auto max-w-lg p-6">
      <div className="glass p-6" role="alert">
        <h1 className="font-display text-2xl font-semibold">Algo salió mal</h1>
        <p className="mt-2 text-muted">{err?.message ?? 'Error desconocido.'}</p>
        <a className="btn btn-primary mt-4" href="#/">
          Volver a la portada
        </a>
      </div>
    </div>
  );
}

// La primera entrada del historial no trae clave (react-router le diría «default»): se le da una
// propia para que volver a ella, o recargar, recupere la posición y los filtros de esa pantalla.
if (typeof window !== 'undefined' && !(window.history.state as { key?: string } | null)?.key) {
  window.history.replaceState({ ...((window.history.state as object | null) ?? {}), usr: null, key: Math.random().toString(36).slice(2, 10), idx: 0 }, '');
}

const router = createHashRouter([
  {
    element: <RootLayout />,
    errorElement: <RouteError />,
    children: [
      { path: '/', element: <Portada /> },
      { path: '/direccion', element: page(direccion, 'DireccionPage') },
      { path: '/invitacion/:token', element: page(red, 'InvitationPage') },
      // Invitación al programa con el servidor: poner la contraseña y entrar.
      { path: '/acceso/:token', element: page(acceso, 'AccesoPage') },
      // El mapa de los recorridos que Administración comparte: solo mirar, sin entrar al programa.
      { path: '/mapa/:token', element: page(mapaCompartido, 'MapaCompartidoPage') },
      // La lista de empaque que llena la fábrica por su enlace: sin entrar al programa.
      { path: '/envio/:token', element: page(envioFabrica, 'EnvioFabricaPage') },
      { path: '/fabrica', element: page(misEnviosFabrica, 'MisEnviosPage') },
      { path: '/fabrica/:llegada', element: page(misEnviosFabrica, 'MiEnvioPage') },
      {
        path: '/:line',
        element: (
          <Suspense fallback={<div className="mx-auto max-w-5xl p-6"><Loading rows={4} /></div>}>
            <LineLayoutLazy />
          </Suspense>
        ),
        errorElement: <RouteError />,
        children: [
          { index: true, element: page(home, 'LineHome') },
          { path: 'catalogo', element: page(catalog, 'CatalogPage') },
          { path: 'catalogo/nuevo', element: page(catalog, 'ProductFormPage') },
          { path: 'catalogo/comparar', element: page(catalog, 'ComparePage') },
          { path: 'catalogo/importar', element: page(catalogImport, 'ImportProductsPage') },
          { path: 'catalogo/fotos', element: page(batchPhotos, 'BatchPhotosPage') },
          { path: 'catalogo/:id', element: page(catalog, 'ProductDetailPage') },
          { path: 'catalogo/:id/editar', element: page(catalog, 'ProductFormPage') },
          { path: 'almacen', element: page(warehouse, 'WarehousePage') },
          // Ronda 3 · escáner, etiquetas, trazabilidad y recepción (en el mismo trozo del almacén)
          { path: 'almacen/contar', element: page(warehouse, 'CountPage') },
          { path: 'almacen/medidas', element: page(warehouse, 'MedidasPage') },
          { path: 'almacen/llegadas/:id', element: page(warehouse, 'ArrivalPage') },
          { path: 'codigos', element: page(warehouse, 'CodesPage') },
          { path: 'locales', element: page(stores, 'StoresPage') },
          { path: 'locales/nuevo', element: page(stores, 'StoreFormPage') },
          { path: 'locales/:id', element: page(stores, 'StoreDetailPage') },
          { path: 'locales/:id/editar', element: page(stores, 'StoreFormPage') },
          { path: 'locales/:id/visita', element: page(consignment, 'VisitPage') },
          // Recorridos de prospectos: visitar, dejar la información y anotar la del local.
          { path: 'recorridos', element: page(recorridosPage, 'RecorridosPage') },
          { path: 'equipo', element: page(equipoPage, 'EquipoPage') },
          { path: 'contratos', element: page(contractsHub, 'ContractsHubPage') },
          { path: 'contratos/:id', element: page(contracts, 'ContractPage') },
          { path: 'contratos/:id/imprimir', element: page(contracts, 'ContractPrintPage') },
          { path: 'entregas', element: page(consignment, 'DeliveriesPage') },
          { path: 'entregas/:id/imprimir', element: page(consignment, 'DeliveryNotePrintPage') },
          { path: 'pedidos', element: page(consignment, 'OrdersPage') },
          { path: 'pedir', element: page(consignment, 'StoreOrderPage') },
          // Sitio web: pedidos de la tienda en línea y solicitudes (los escribe el servidor).
          { path: 'web', element: page(web, 'WebPage') },
          { path: 'web/:id', element: page(web, 'WebDetailPage') },
          // Ronda 3 · venta en firme y precios
          { path: 'venta-rapida', element: page(sales, 'QuickSalePage') },
          { path: 'pedido-telefono', element: page(sales, 'PhoneOrderPage') },
          { path: 'pegar-pedido', element: page(sales, 'PasteOrderPage') },
          { path: 'clientes', element: page(sales, 'ClientesPage') },
          { path: 'ventas-almacen', element: page(sales, 'VentasAlmacenPage') },
          { path: 'ajustes/precios', element: page(sales, 'PriceListsPage') },
          { path: 'cobros', element: page(money, 'CollectionsPage') },
          { path: 'cuentas', element: page(money, 'StoreAccountsPage') },
          { path: 'comisiones', element: page(money, 'CommissionsPage') },
          { path: 'contabilidad', element: page(money, 'AccountingPage') },
          { path: 'contabilidad/contadora', element: page(red, 'AccountantReportPage') },
          { path: 'repartos', element: page(red, 'RoutesPage') },
          { path: 'repartos/:id', element: page(red, 'RouteDetailPage') },
          { path: 'mapa', element: page(insight, 'MapPage') },
          { path: 'reportes', element: page(insight, 'ReportsPage') },
          { path: 'mensajes', element: page(comms, 'MessagesPage') },
          { path: 'mensajes/:id', element: page(comms, 'ThreadPage') },
          { path: 'avisos', element: page(comms, 'NotificationsPage') },
          { path: 'usuarios', element: page(admin, 'UsersPage') },
          { path: 'ajustes', element: page(admin, 'SettingsPage') },
          { path: 'auditoria', element: page(admin, 'AuditPage') },
        ],
      },
    ],
  },
]);

export function App() {
  return (
    <ToastProvider>
      <RouterProvider router={router} />
    </ToastProvider>
  );
}
