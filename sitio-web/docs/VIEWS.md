# Cómo se conecta una vista del diseño (contrato para quien edita `src/views/*`)

El diseño aprobado está en `design-reference/export/` (16 `code.html`: 8 vistas × escritorio/móvil, intactos).
`scripts/convert-export.py` los pasó a TSX (marcado y clases tal cual, sin datos) y cada vista final partió
de esa copia con las imágenes ya locales: `src/views/<clave>/Desktop.tsx` y `Mobile.tsx`. La copia intermedia
y su ruta de desarrollo se retiraron al terminar (conservaban las URLs remotas del export); el conversor
sigue en `scripts/` para rehacerla si hace falta comparar.

Claves: `gate` (01 acceso 21+), `home` (02 inicio), `catalog` (03), `product` (04 ficha CIG-067),
`brands` (05), `wholesale` (06), `company` (07 empresa y contacto), `cart` (08 cesta y compra).

## Reglas de fidelidad (el diseño manda)

- Conserva el DOM y las clases de cada pantalla: orden de secciones, contenedores, alineación, textos
  editoriales, títulos, pie, controles, espacios, tamaños, pesos, saltos, bordes, íconos y recortes de foto.
  El móvil usa su HTML móvil; el escritorio, el suyo. Comparten datos y comportamiento.
- No añadas marca nueva, ilustraciones, fotos de banco, titulares publicitarios, secciones nuevas ni ajustes
  estéticos propios. Si falta una vista para completar una acción (paso de compra, confirmación, 404…),
  se construye con los componentes ya visibles (mismas clases, mismos patrones).
- Si una regla general de `DESIGN.md` choca con lo que muestra una pantalla, gana la pantalla.
- Nada de capturas como interfaz ni `iframe` de los documentos del export.
- Datos de ejemplo del diseño que **no** pueden llegar al sitio (se corrigen con los datos reales,
  manteniendo el formato de la tarjeta): «Mazo Clásico 20», «Hernandez Family Reserve», «Caja · 20 uds»,
  «mazos de 20 unidades», «Cajas de 20», «10 uds», «Nicaragua · 10 uds», «Estelí, Nicaragua» como origen de
  un producto, «Habano» en CIG-053, capas de los `data-wrapper` de ejemplo, «Origen: Nicaragua» y «En stock»
  como filtros activos, «TNC-ROB-20», notas de cata, existencias, unidades de caja, descuentos y la promesa
  «menos de 24 horas» (no confirmada). No se sacan afirmaciones comerciales ni fechas de fundación de las
  ilustraciones de Stitch. Textos de demostración («demo», «ejemplo», «Lorem») fuera.
- Datos de contacto: siempre de `src/lib/site.ts` (`SITE`, `addressLine`).

## Datos

- Productos: `allProducts()` / `getProduct(sku)` / `relatedProducts()` de `src/server/products.ts` (en el
  servidor; pasa a los componentes cliente solo lo que necesiten). Tipo `Product` en `src/lib/products.ts`.
  Campos: `name` (título), `badge` (etiqueta junto al SKU), `subtitleOf(p, lang)` (línea bajo el título),
  `presentationOf(p, lang)`, `image` (ruta local) o, si es `null`, el tratamiento tipográfico del diseño
  con `typo.big` / `typo.small` (como la tarjeta CIG-054 o CIG-071 del catálogo), `priceCents`
  (`formatUSD(cents)` → «US$40»), `brands` (`brandNames(p)`), `measure`, `vitola`, `wrapper` (null si no está
  confirmada), `format`, `available`.
- Marcas y colecciones: `src/lib/brands.ts` (Hernandez Family Cigars, Moreno, colección Dual Edition).
- Catálogo (búsqueda, filtros, pestañas 64/58/6, orden, paginación): `src/lib/catalog.ts`
  (`parseQuery`, `runCatalog`, `toggleFacet`, `clearFilters`, `queryString`, `facetOptions`).
- Cesta (cliente): `useCart()` de `src/components/providers.tsx` (`cart.units`, `cart.subtotalCents`,
  `cart.lines`, `add`, `setQty`, `remove`, `clear`). `CartCount` y `AddToCartButton` en
  `src/components/shared.tsx`.
- Formularios de solicitud: `useRequestForm('wholesale' | 'product' | 'contact')` de
  `src/components/useRequestForm.ts`. Campos (claves de `data`): ver `src/lib/forms.ts`
  (`wholesaleSchema`: name, company, businessType, email, region, phone (opcional), interest
  ('mazos'|'premium'|'ambos', obligatorio), message; `productInquirySchema`: sku, company, email, notes;
  `contactSchema`: topic, sku, name, email, message). Éxito solo con `state.phase === 'done'`; muestra
  `state.ref` y separa «registrada» (`status === 'registered'`, aviso en cola) de «notificada».
  `reset()` deja un formulario nuevo vacío y sin error. El estado rojo del correo incompleto que muestran
  los PNG es un estado reproducible (al enviar o salir del campo con un correo inválido), nunca el inicial:
  quita `defaultValue` y `aria-invalid` fijos del diseño.

## Idioma y rutas

- Componentes de servidor: reciben `t` (`makeT(lang)`); componentes cliente: `useI18n()` → `{ lang, t }`.
- Todo texto visible pasa por `t("texto en español")`. Traducciones en `src/i18n/<área>.ts`: `en` (inglés)
  y `es` (corrección de textos que el diseño dejó en inglés dentro de páginas ES: «Catalog» → «Catálogo»,
  «Privacy Policy» → «Política de privacidad»…). Cada vista cubre todas sus claves (hay prueba).
- Enlaces: `href(lang, 'catalog' | 'product' | 'brands' | 'brand' | 'wholesale' | 'company' | 'cart' |
  'checkout' | 'order' | 'account' | 'access' | 'privacy' | 'terms' | 'cookies', param?, query?)`,
  `contactHref(lang)` (empresa#contacto), `searchHref(lang)` (catálogo#buscar), de `src/lib/paths.ts`.
  Selector ES/EN: `<LangLink to="en">` (conserva producto, filtros y ancla). Usa `next/link` o `<a>`.
- `href="#"` que hacen una acción → `<button type="button">`; anclas huérfanas → enlace real. Las anclas
  que sí apuntan a una sección se quedan.
- IDs: las dos versiones se dibujan en la misma página (`<Responsive>`: móvil < 768 px, escritorio ≥ 768 px),
  así que los `id` y `htmlFor` llevan prefijo: `m-` en Mobile.tsx y `d-` en Desktop.tsx.

## Página

```tsx
// src/app/[lang]/<carpeta>/page.tsx  (carpetas internas en inglés: catalog, brands, wholesale, company, cart…)
export default async function Page({ params, searchParams }) {
  const { lang } = await params;          // 'es' | 'en' (el layout ya validó)
  const t = makeT(lang);
  ...
  return <Responsive mobile={<Mobile … />} desktop={<Desktop … />} />;
}
export async function generateMetadata({ params }) { … title del <title> del diseño, traducido … }
```

## Comprobar

- `npx tsc --noEmit` sin errores en tus archivos.
- Servidor propio: `NEXT_DIST_DIR=.next-<nombre> DATABASE_PATH=data/<nombre>.sqlite npx next dev -p <puerto>`.
- Comparación visual: `node scripts/visual-compare.mjs http://localhost:<puerto> final <clave>` → capturas,
  diferencias e informe en `visual-report/final/` contra `design-reference/screenshots/`.
