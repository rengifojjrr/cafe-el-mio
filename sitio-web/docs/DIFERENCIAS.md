# Diferencias intencionales con el diseño de Stitch

El DOM, las clases, la tipografía, los tokens, el orden de secciones y los recortes de las fotos son los del
export (`design-reference/export/`). Lo que cambia es **dato o estado**, nunca composición. Cifras de
`npm run visual:compare` (build de producción, misma escala y mismo ancho; porcentaje de píxeles distintos
sobre el área común) en `docs/visual-informe.json` (copia de `visual-report/final/informe.json`, junto a las capturas y las imágenes de diferencias).

**Desde el 14/12/2026 (pedido de Miguel) el color, el logo y varias fotos ya no son los del export**, así que
las cifras de abajo son de antes de ese cambio y `npm run visual:compare` dará diferencias grandes a propósito:

- **Colores**: los del logo (archivo de Illustrator), definidos en un solo sitio, `tailwind.paleta-tnc.js`.
  Los nombres de color del export (primary, surface…) se quedan; cambia su valor. Azul marino `#0C1C2E` para
  la barra superior, el pie y los títulos (la clase `tema-marino` cambia los colores dentro de la barra y el
  pie), azul del emblema `#172A49` para enlaces y botones secundarios, rojo `#A91E22` para el botón
  principal y los acentos (al pasar el ratón `#B82728`), blanco y `#F7F8F9` de fondo. Todo texto tiene
  contraste AA; lo comprueba `tests/unit/paleta.test.ts` sobre las clases de todas las vistas.
- **Logo**: el emblema de TNC en lugar del sello (`public/img/brand/`), también en la pestaña y al compartir.
- **Fotos**: fuera las del export con nombres de otras marcas (ver «Fotos de Miguel» al final).

## Resultado de la comparación (build de producción, % de píxeles distintos)

| Vista | 1440 | 1024 | 768 | 390 | 320 |
|---|---|---|---|---|---|
| gate-desktop | 0.04 % | 0.06 % | 0.08 % | — | — |
| gate-mobile | — | — | — | 0.01 % | 0.01 % |
| home-desktop | 0.19 % | 0.29 % | 8.95 % | — | — |
| home-mobile | — | — | — | 0.26 % | 0.61 % |
| catalog-desktop | 7.46 % | 7.64 % | 7.24 % | — | — |
| catalog-mobile | — | — | — | 5.03 % | 6.14 % |
| product-desktop | 1.03 % | 1.35 % | 1.41 % | — | — |
| product-mobile | — | — | — | 6.77 % | 7.29 % |
| brands-desktop | 6.4 % | 8.46 % | 6.86 % | — | — |
| brands-mobile | — | — | — | 12.49 % | 13.34 % |
| wholesale-desktop | 2.67 % | 4.34 % | 5.25 % | — | — |
| wholesale-mobile | — | — | — | 8.72 % | 8.67 % |
| company-desktop | 0.82 % | 1 % | 1.04 % | — | — |
| company-mobile | — | — | — | 0.41 % | 0.57 % |
| cart-desktop | 2.42 % | 3.44 % | 8 % | — | — |
| cart-mobile | — | — | — | 8.74 % | 9.37 % |

Revisadas a ojo lado a lado (referencia | sitio) las vistas de más del 5 %: la composición coincide
(cabecera, H1, fotos y sus recortes, tarjetas, filtros, formularios, totales). La diferencia viene del cambio
de altura por datos reales — paginación del catálogo, descripciones reales más cortas en marcas, formulario de
mayoristas sin el error de demostración, presentaciones del anexo en la cesta — que desplaza lo de debajo.

## Datos reales en lugar de texto comercial de muestra

| Pantalla | Diseño | Sitio | Motivo |
|---|---|---|---|
| Catálogo, ficha, cesta | CIG-053 «Mazo · Habano», «Mazo Clásico 20» | «6 × 52 Toro» sin capa ni piezas | Anexo: capa y piezas no confirmadas |
| Ficha CIG-067 | «Caja de 10 unidades», fila «Origen» | «Dual Edition 10 Pack», fila «Marcas» (Hernandez Family Cigars · Moreno) | Presentación del anexo; origen no confirmado |
| Ficha CIG-069 | «Capa Maduro», notas de cacao | «Caja», sin notas de cata | No hay notas de cata ni capa aprobadas |
| Catálogo/marcas | «Hernandez Family Reserve» | «HF · 25» (CIG-071, Puros premium) | Ejemplo prohibido por el anexo |
| Catálogo/marcas | «Caja · 20 uds» en CIG-068 | Presentación del anexo | Ejemplo prohibido por el anexo |
| Marcas | «Estelí, Nicaragua» como encabezado de colección, «4 SKUs» | «Colección 01», «5 SKUs» (cuenta la Dual Edition compartida) | Recuento real; origen no confirmado |
| Marcas | «casas productoras nicaragüenses» | «casas productoras y colecciones» | Origen no confirmado |
| Catálogo | Rótulo «Mazo comercial · Nicaragua» de CIG-071; etiqueta «Mazos» | «Hernandez Family · mazo de 25»; etiqueta «Puros premium» | Anexo: CIG-071 es premium |
| Cesta | «Mazo · Hecho a mano en Nicaragua», «Caja de 10 · Edición Especial» | «Mazo», «Hernandez & Moreno · Dual Edition · 10 Toro 6 × 52» | Presentaciones del anexo |
| Inicio | «20 unidades» (2 lugares) | Eliminado | Cantidad no confirmada |
| Inicio | Recuentos de categoría de ejemplo | «Mazos (58)», «Puros premium (6)» desde la base | Datos reales |
| Mayoristas móvil | Tarjetas «10 Cajas / Mazos», «24–48 Horas» | «Mazos y premium», «Doral, FL» | Cifras sin respaldo |
| Mayoristas | «menos de 24 horas» | Eliminado | Pedido explícito |
| Empresa | Primera FAQ con «20–25» | Sin la cifra | No confirmada |
| Empresa móvil | FAQ de envío «a todo EE. UU.» | Sin esa afirmación | La compra solo envía a los estados habilitados (FL por defecto) |
| Todas | Teléfono y razón social de ejemplo | `+1 (786) 478-9441`, «TOBACCO NATIONAL & COMPANY LLC», 2705 NW 108th Ave, Doral, FL 33172 | Datos del encargo |
| Ficha móvil | Relacionados con imágenes remotas de ejemplo | CIG-068, CIG0-070, CIG-072 con sus fotos locales (CIG0-070, tarjeta tipográfica desde el 14/12) y botón «Añadir» | Encargo; sin recursos remotos |

## Estado inicial en lugar de estado de demostración

- **Mayoristas:** el formulario empieza vacío (el diseño muestra un correo de ejemplo con su error y «Mazos»
  marcado); el error del diseño aparece al escribir un correo inválido. Página 41–66 px más corta.
  Teléfono marcado «(Opcional)»; marcadores de posición genéricos («Nombre comercial o razón social»,
  «Ej. compras@empresa.com»).
- **Cesta:** un visitante nuevo la ve vacía. El estado del diseño (3 unidades, US$130) se alcanza
  añadiendo 2 × CIG-053 y 1 × CIG-067 — así se captura para la comparación visual.
- **Catálogo:** contador «Mostrando N de 64», ordenación «Destacados» por defecto, paginación de 8 en
  escritorio y «Ver más» (4) en móvil; los chips móviles dicen «Ninguno» sin filtros; el punto de la cesta
  solo aparece con artículos.
- **Acceso:** el «No» lleva a un estado neutro sin catálogo (solo contacto y políticas).

## Idioma

Las páginas en español traducen los textos que el diseño dejó en inglés (menú, pie, «Wholesale» →
«Mayoristas», «Privacy Policy» → «Política de privacidad»…). El pie añade «Política de cookies» y en ES ocupa
dos líneas a 1440 px.

## Textos editoriales del diseño que se conservan pero conviene confirmar

Se mantienen porque son texto editorial aprobado, pero son afirmaciones de producto u origen que ningún
dato del catálogo respalda: «Catálogo B2B · Nicaragua», «Nicaragua y FL», y en Moreno «Capas Habano y
Maduro», «Selección doble capa». Si no son exactos, se cambian en `src/views/*` (y su traducción en
`src/i18n/*`). «Tabacos de Estelí y Jalapa» se cambió el 14/12 a «tabacos seleccionados de distintos orígenes»
por pedido de Miguel (son muchos más lugares); «Estelí, Nicaragua» como lugar donde se hacen los puros se queda,
porque es lo que dicen las cajas.

## Composición

- A 1024 px la cabecera del propio diseño desborda a 1036 px; también en la referencia, se conserva.
- Inicio a 768 px: «Cajas» ya no se parte en dos líneas y todo lo de debajo baja 2 px (de ahí el 9 % de
  píxeles distintos sin cambio de composición).
- Marcas móvil: las descripciones reales de CIG0-070, 071 y 072 ocupan 1–2 líneas en vez de 3; lo de debajo
  sube unos 58 px (12–13 % de píxeles distintos por el desplazamiento, no por la composición).

## Recursos

Ninguna página pide nada fuera del propio sitio: fuentes (Cormorant Garamond, Instrument Sans) e íconos
(Material Symbols) empaquetados, Tailwind compilado, imágenes del export y de la tienda descargadas a
`public/img/`. No queda ningún recurso irrecuperable: todas las imágenes remotas del export se descargaron
(`design-reference/remote-images/`); las tres fotos de ejemplo de relacionados móviles se sustituyeron por
las fotos verificadas de CIG-068, CIG0-070 y CIG-072.

## Fotos de Miguel (14/12/2026)

Las fotos del export mostraban cajas con nombres de otras marcas («La Aurora 1887», «Habana Reserve»,
«Artisan Cigars», «La Flor de Estelí»…) y se cambiaron por las fotos reales que mandó Miguel, en WebP de
1600 px o menos (`tests/unit/fotos.test.ts`):

| Dónde | Antes | Ahora |
|---|---|---|
| CIG-067 Dual Edition | caja del export | `products/CIG-067-dual-edition.webp`: el estuche de 10 con los empaques de 5 |
| CIG-068 HF Box Hab | caja «Habana Reserve» | `products/CIG-068-sunrise-habano.webp` |
| CIG-069 HF Box Mad | caja «La Aurora 1887» | `products/CIG-069-sunrise-caja-negra.webp` (la etiqueta no dice «Maduro»: por confirmar con Juan) |
| CIG-072 Moreno 5 Pack | caja «La Flor de Estelí» | `products/CIG-072-moreno-pack-5.webp` |
| CIG0-070 HF 5 Pack | caja «Artisan Cigars» | tarjeta tipográfica «HF · 5» hasta que Miguel mande una foto sola del empaque |
| Portada y tarjeta «Puros premium en caja» | `stitch/cajas-portada.webp` | `fotos/cajas-sunrise-habano-y-negra.webp`: las dos cajas Sunrise montadas juntas |
| «Origen y oficio» (inicio) y Empresa | `stitch/oficio-artesanal.webp` | `fotos/torcedor-manos.webp` |
| Ficha de Hernandez | — | galería `marcas/hernandez-puro-en-mano-1..4.webp` |
| Ficha de Moreno | — | galería de latas `marcas/moreno-*.webp`; las de 10 Toro 6 × 50 y Churchill Connecticut 7 × 50 no son referencias del catálogo y solo se muestran ahí |

Las cajas y empaques de la marca van enteros sobre blanco (`object-contain`, origen `marca` en
`data/odoo-snapshot/photo-source.json`). El mazo del diseño (CIG-053, sin marca) se queda. Las placas de 88 y
90 puntos «Reviewed by Cigar Journal» del paquete **no se publican** hasta que Miguel diga de dónde salen.
Las fotos viejas se borraron de `public/`; siguen en el historial de git (el repositorio es público y no se
reescribe la historia).
