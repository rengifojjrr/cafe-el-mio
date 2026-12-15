# Tobacco National Company — sitio web

Sitio público de Tobacco National Company construido desde el diseño aprobado de Stitch
(`design-reference/export/`, intacto): acceso 21+, inicio, catálogo y búsqueda, fichas de las 64
referencias, marcas y colecciones, mayoristas, empresa y contacto, cesta y compra. En español y en inglés.

**Dónde vive:** carpeta `sitio-web/` del repositorio de la app de gestión; se publica en Vercel desde esa
carpeta (cada push que la toca vuelve a publicar; los cambios que solo tocan la app no). Las capturas y el
export de Stitch (`design-reference/`, solo para la comparación visual) no se suben: están en el ZIP de entrega.

**Stack:** Next.js 15 (App Router) · React 19 · TypeScript · Tailwind 3 compilado (config exacta del
export) · fuentes e íconos empaquetados (Cormorant Garamond, Instrument Sans, Material Symbols) ·
servidor del programa (Supabase) en producción · SQLite de Node (`node:sqlite`) para desarrollo y pruebas.
No depende de Odoo: la empresa lo deja, y el sitio no lo llama para nada.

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
- **Edad**: el aviso 21+ al entrar, encima de la página (desde el 14/12/2026: el catálogo y las fichas ya no
  redirigen, así Google los indexa; la cesta, la compra, el pedido y la cuenta sí llevan al acceso, y la API de la cesta
  y de la compra lo exige en el servidor; `src/lib/age.ts`) y, al comprar, la casilla «Confirmo que tengo 21 años o más». No se pide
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
npm run check          # TypeScript + ESLint + pruebas unitarias (Vitest)
npm run test:e2e       # flujos A–F en navegador (escritorio 1440 y móvil 390) contra un build de producción propio
```

Comparación visual con el diseño (necesita un servidor en marcha; la cesta se lleva al estado del diseño
añadiendo 2 × CIG-053 y 1 × CIG-067): `npm run build && npm start`, y en otra terminal
`npm run visual:compare -- http://localhost:3000 final`. Capturas, imágenes de diferencias e informe en
`visual-report/final/`; resultado y diferencias intencionales en `docs/DIFERENCIAS.md`.

Última comprobación completa (Node 22, Linux): `npm run check` (33 pruebas unitarias) · `npx playwright test`
(escritorio y móvil; las omitidas lo son a propósito: D solo en móvil y las comprobaciones de servidor una vez).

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
| `/es/cuenta` | `/en/account` | «Consultar un pedido» (referencia + correo), atención y acceso del equipo |
| `/es/privacidad`, `/es/terminos`, `/es/cookies` | `/en/privacy`, … | Políticas |

Las direcciones de la tienda anterior en Odoo redirigen (308), **sin llamar a Odoo**, para que los enlaces
viejos (Google, favoritos, mensajes) sigan funcionando cuando el dominio apunte aquí: `/es/shop` → catálogo,
`/es/shop/<slug>-<id>` → la ficha del SKU según el mapa ID → SKU guardado de aquella tienda
(`data/odoo-snapshot/product-map.json`; el ID nunca se deduce del número del SKU),
`/es/shop/category/bundles-2` → mazos, `/es/inventary` → catálogo,
`/es/premium-brands` → marcas, `/es/contactus` → contacto, `/my/*` → cuenta.

## Datos

- `db/seed-products.json` (generado por `db/build-seed.py`) es la instantánea verificada del anexo: 58 mazos
  a US$40 y 6 puros premium, con los huecos de numeración y `CIG0-070`. Capa, piezas y vitola solo cuando
  constan en el nombre o la presentación del anexo. Fotos (`data/odoo-snapshot/photo-source.json`): las
  verificadas de la tienda, las de la marca que mandó Miguel el 14/12/2026 para los puros premium (`marca`) y
  el mazo del diseño; el resto, tratamiento tipográfico del diseño.
- Migraciones en `db/migrations/` (se aplican solas al abrir la base o con `npm run db:init`).
- Importes siempre en centavos y calculados en el servidor.

## Lo que falta para la operación completa

En producción el sitio ya funciona en modo servidor: pedidos «por confirmar» y solicitudes entran a la app de
gestión. No se cobra en línea ni hay cuentas de cliente (el pedido se consulta con referencia + correo).

1. **Dominio**: apuntar `tobacconationalcompany.com` a este sitio (Vercel) **antes** de dar de baja Odoo.
   Mientras el dominio apunte a la tienda de Odoo, apagar Odoo es apagar la web; una vez aquí, las direcciones
   viejas redirigen solas. Después, `ALLOW_INDEXING=true` y `SITE_URL` con el dominio.
2. **Políticas**: cargar el texto aprobado en `content/policies/es/{privacy,terms,cookies}.md` y
   `content/policies/en/…`. Mientras falten, el sitio muestra un aviso neutral (nunca texto de ejemplo).
3. **Pagos en línea**: no hay y no está previsto; si algún día se quiere, es una pasarela nueva y una decisión
   aparte. Hoy el equipo confirma entrega y forma de pago desde la app.
4. **Avisos por correo** (opcional; el modo servidor ya avisa en la app): `MAIL_TRANSPORT=smtp`, `SMTP_URL`,
   `MAIL_FROM`, `SALES_INBOX_EMAIL`.
5. **Seguridad**: `ORDER_LINK_SECRET` y `ADMIN_TOKEN` (valores aleatorios largos).

## Estructura

```
design-reference/   export intacto, capturas de referencia, imágenes remotas descargadas
db/                 migraciones, semilla, init
src/app/[lang]/     páginas (carpetas internas en inglés; el middleware traduce los segmentos)
src/app/api/        cesta, compra, solicitudes, pago de prueba, reintentos, salud
src/views/          las 8 vistas × escritorio/móvil (DOM y clases del diseño) y las derivadas
src/server/         base local, servidor del programa, productos, cesta, pedidos, avisos
src/lib/            catálogo (búsqueda/filtros), rutas, formularios, i18n, datos de contacto
tests/              unitarias (Vitest) y E2E (Playwright)
docs/               contrato de las vistas, diferencias intencionales e informe visual
```

Empaquetar para entregar (sin node_modules, builds ni bases locales): `bash scripts/package-zip.sh`.
