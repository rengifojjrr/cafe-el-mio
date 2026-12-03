# Tobacco National Company — sitio web

Sitio público de Tobacco National Company construido desde el diseño aprobado de Stitch
(`design-reference/export/`, intacto): acceso 21+, inicio, catálogo y búsqueda, fichas de las 64
referencias, marcas y colecciones, mayoristas, empresa y contacto, cesta y compra. En español y en inglés.

**Dónde vive:** carpeta `sitio-web/` del repositorio de la app de gestión; se publica en Vercel desde esa
carpeta (cada push que la toca vuelve a publicar; los cambios que solo tocan la app no). Las capturas y el
export de Stitch (`design-reference/`, solo para la comparación visual) no se suben: están en el ZIP de entrega.

**Stack:** Next.js 15 (App Router) · React 19 · TypeScript · Tailwind 3 compilado (config exacta del
export) · fuentes e íconos empaquetados (Cormorant Garamond, Instrument Sans, Material Symbols) ·
SQLite de Node (`node:sqlite`, sin dependencias nativas) · Odoo 19 (API JSON-2) como fuente operativa.

## Arrancar en local (sin credenciales)

Requiere Node 22.13 o superior.

```bash
npm ci
npm run db:init        # crea data/tnc.sqlite con las 64 referencias
npm run dev            # http://localhost:3000
```

En local todo funciona sin servicios externos: semilla verificada de la tienda, cesta en el servidor,
**pago de prueba** (no cobra; webhook firmado), y los avisos de solicitudes y pedidos van a una
**bandeja local** (`data/inbox/`, visible en `GET /api/dev/inbox`). `npm run db:reset` deja la base limpia.

Producción: `npm run build && npm start` (con las variables de `.env.example`).

## Modo servidor: conectado a la app de gestión (producción)

Con `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY` (la llave **pública** del proyecto; no hay llaves
secretas) el sitio no usa base local: cestas, pedidos y solicitudes viven en el esquema `tabaco_web` del
servidor del programa de Tabaco, y cada pedido o solicitud entra a la app de gestión como un registro
**Web** con un aviso a cada administrador. Así funciona en un alojamiento sin disco (Vercel).

- **Nada se cobra en línea**: el pedido queda «por confirmar» y el equipo confirma entrega y forma de pago
  desde la app. Lo que el equipo marque allí (nuevo → confirmado → entregado, o cancelado) es lo que el
  cliente ve en la página de su pedido.
- **Las reglas las pone el servidor**: precio por referencia (`tabaco_web.productos`), estados de entrega,
  edad mínima, envío y apertura de pedidos (`tabaco_web.ajustes`). El sitio solo las muestra.
- **Edad**: la puerta 21+ al entrar y, al comprar, la casilla «Confirmo que tengo 21 años o más». No se pide
  fecha de nacimiento: era otra declaración del cliente y no verificaba nada más. La identificación se pide al entregar.
- **Entrada del equipo**: «Acceso del equipo» en el pie de cada página y una tarjeta en **Cuenta** llevan a la
  app de gestión (`SITE.teamAppUrl` en `src/lib/site.ts`). El enlace es público, pero la app pide correo y
  contraseña, no está en buscadores (`noindex`) y el enlace lleva `rel="nofollow"`.
- **Pruebas sin ruido**: un correo de dominio reservado (`@example.com`, `.test`…) crea un pedido o una
  solicitud de PRUEBA que no llega a la app y se borra al día siguiente.
- Esquema y funciones: `app-gestion/supabase/migrations/tabaco_6_sitio_web.sql` y `tabaco_7_…` en el
  repositorio de la app.

```bash
SUPABASE_URL=https://<proyecto>.supabase.co SUPABASE_PUBLISHABLE_KEY=sb_publishable_… SITE_URL=http://localhost:3000 \
  npm run build && npm start
npm run smoke:servidor -- http://localhost:3000   # cesta → pedido → consulta → solicitud, con correos de prueba
```

## Comprobaciones

```bash
npm run check          # TypeScript + ESLint + pruebas unitarias y de contrato (Vitest)
npm run test:e2e       # flujos A–F en navegador (escritorio 1440 y móvil 390) contra un build de producción propio
npm run odoo:check     # versión de Odoo y API JSON-2; con clave, compara las 64 referencias (solo lectura)
```

Comparación visual con el diseño (necesita un servidor en marcha; la cesta se lleva al estado del diseño
añadiendo 2 × CIG-053 y 1 × CIG-067): `npm run build && npm start`, y en otra terminal
`npm run visual:compare -- http://localhost:3000 final`. Capturas, imágenes de diferencias e informe en
`visual-report/final/`; resultado y diferencias intencionales en `docs/DIFERENCIAS.md`.

Comandos ejecutados para esta entrega (Node 22.23, Linux): `npm ci` · `npm run db:init` · `npx tsc --noEmit` ·
`npx eslint .` · `npx vitest run` (39 pruebas) · `npx next build` · `npx playwright test` (33 pruebas A–F en
escritorio y móvil, 5 omitidas a propósito: D solo en móvil y las comprobaciones de servidor una vez) ·
`node scripts/visual-compare.mjs <url> final` (8 vistas × 1440/1024/768 y 390/320) · `npm run odoo:check`
sin clave (versión y API).

## Rutas

| ES | EN | |
|---|---|---|
| `/es/acceso` | `/en/access` | Acceso 21+ (vuelve a la ruta pedida, filtros incluidos) |
| `/es` | `/en` | Inicio |
| `/es/catalogo?q=6x52&cat=mazos` | `/en/catalog?…` | Catálogo: búsqueda, filtros, orden y páginas en la URL |
| `/es/catalogo/CIG-053` | `/en/catalog/CIG-053` | Ficha de cada SKU |
| `/es/marcas`, `/es/marcas/moreno` | `/en/brands…` | Marcas y colecciones |
| `/es/mayoristas` | `/en/wholesale` | Solicitud mayorista |
| `/es/empresa#contacto` | `/en/company#contacto` | Empresa y contacto (`?topic=pedido&sku=CIG-053` precarga) |
| `/es/cesta`, `/es/compra` | `/en/cart`, `/en/checkout` | Cesta y compra |
| `/es/pedido/<ref>` | `/en/order/<ref>` | Pedido (solo con su enlace o en el navegador que lo hizo) |
| `/es/cuenta` | `/en/account` | Portal de Odoo y «consultar un pedido» |
| `/es/privacidad`, `/es/terminos`, `/es/cookies` | `/en/privacy`, … | Políticas |

Las URLs actuales de Odoo redirigen (308): `/es/shop` → catálogo, `/es/shop/<slug>-<id>` → la ficha del
SKU según el mapa real ID → SKU del catálogo público (`data/odoo-snapshot/product-map.json`; el ID nunca se
deduce del número del SKU), `/es/shop/category/bundles-2` → mazos, `/es/inventary` → catálogo,
`/es/premium-brands` → marcas, `/es/contactus` → contacto, `/my/*` → cuenta.

## Datos

- `db/seed-products.json` (generado por `db/build-seed.py`) es la instantánea verificada del anexo: 58 mazos
  a US$40 y 6 puros premium, con los huecos de numeración y `CIG0-070`. Capa, piezas y vitola solo cuando
  constan en el nombre o la presentación del anexo. Fotos: las aprobadas del diseño y las verificadas de la
  tienda (`data/odoo-snapshot/photo-source.json`); el resto, tratamiento tipográfico del diseño.
- Migraciones en `db/migrations/` (se aplican solas al abrir la base o con `npm run db:init`).
- Importes siempre en centavos y calculados en el servidor.

## Activar la operación real (pendiente del propietario)

Ninguna de estas activaciones se hizo durante la construcción: no se cobró, no se enviaron mensajes ni se
publicó el sitio.

1. **Odoo** (verificado: `saas~19.4+e`, API JSON-2 responde y exige clave). Crear un usuario de integración
   con clave de API y poner `ODOO_URL`, `ODOO_DB`, `ODOO_API_KEY`, `PRODUCT_SOURCE=odoo`. Ejecutar
   `npm run odoo:check`: las 64 referencias deben existir en Odoo con su **código interno = SKU**
   (`default_code`); el script lista las diferencias de precio o disponibilidad.
2. **Pagos**: `PAYMENT_PROVIDER=odoo`. El pedido se crea en Odoo (una sola vez por referencia del sitio,
   `client_order_ref`) y el cliente paga en el portal de Odoo con el proveedor que la tienda tenga activo
   (activarlo en Odoo → Sitio web/Contabilidad → Proveedores de pago, con «Pago en línea» en los pedidos).
   «Pagado» solo se marca cuando Odoo registra la transacción confirmada. Revisar en Odoo las reglas de
   impuestos y envío; en el sitio, `SHIP_ALLOWED_STATES` (por defecto `FL`) y `CHECKOUT_MIN_AGE` (21).
   Sin proveedor (`none`), la cesta se conserva y se ofrece la consulta.
3. **Avisos**: `MAIL_TRANSPORT=smtp`, `SMTP_URL`, `MAIL_FROM`, `SALES_INBOX_EMAIL`; opcional
   `SALES_CHANNELS=email,odoo_lead` para crear también la oportunidad en el CRM. Programar el reintento:
   `*/10 * * * * npm run outbox:retry` (con `ADMIN_TOKEN` y `SITE_URL`).
4. **Seguridad**: `ORDER_LINK_SECRET` y `ADMIN_TOKEN` (valores aleatorios largos).
5. **Portal de clientes**: `ODOO_PORTAL_URL` (inicio de sesión, recuperar contraseña, «Mis pedidos»).
6. **Políticas**: cargar el texto aprobado en `content/policies/es/{privacy,terms,cookies}.md` y
   `content/policies/en/…`. Mientras falten, el sitio muestra un aviso neutral (nunca texto de ejemplo).
7. **Publicar**: `ALLOW_INDEXING=true`, dominio y HTTPS; apuntar el dominio actual a este sitio para que
   las redirecciones de Odoo surtan efecto (Odoo puede seguir en su propio subdominio para el portal y el pago).

## Estructura

```
design-reference/   export intacto, capturas de referencia, imágenes remotas descargadas
db/                 migraciones, semilla, init
src/app/[lang]/     páginas (carpetas internas en inglés; el middleware traduce los segmentos)
src/app/api/        cesta, compra, solicitudes, pago de prueba, reintentos, salud
src/views/          las 8 vistas × escritorio/móvil (DOM y clases del diseño) y las derivadas
src/server/         base, productos, cesta, pedidos, avisos, conector Odoo
src/lib/            catálogo (búsqueda/filtros), rutas, formularios, i18n, datos de contacto
tests/              unitarias y de contrato (Vitest) y E2E (Playwright)
docs/               contrato de las vistas, diferencias intencionales e informe visual
```

Empaquetar para entregar (sin node_modules, builds ni bases locales): `bash scripts/package-zip.sh`.
