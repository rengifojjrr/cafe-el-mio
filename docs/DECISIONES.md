# Decisiones técnicas

Registro de lo que se decidió al construir el ecosistema de gestión (`app-gestion/` → `gestion/`).
Cada punto dice qué se decidió y por qué. Lo que falta decidir con el negocio está en `PENDIENTES.md`.

## Arquitectura

- **App estática sin servidor (PWA).** Vite + React 19 + TypeScript estricto + Tailwind CSS 4, publicada en
  GitHub Pages bajo `/cafe-el-mio/gestion/`. Se descartó Next.js porque el link tenía que funcionar sin cuentas de
  nube. Rutas con hash (`createHashRouter`): Pages no sabe de rutas y recargar no da 404.
- **Versiones:** Vite 8, React Router 7, Tailwind 4.3, Vitest 5, ESLint 10. TypeScript se quedó en **5.9**
  porque typescript-eslint todavía no soporta TypeScript 7 (pide `< 6.1`).
- **Capas:** `src/data/` (interfaces de repositorio + implementación `local` con Dexie), `src/domain/` (reglas
  puras: libro de movimientos, comisiones, liquidaciones, contrato, permisos), `src/services/` (casos de uso con
  permisos y auditoría) y `src/features/` (pantallas). Las pantallas nunca tocan Dexie.
- **Tres bases IndexedDB:** `eco-tabaco`, `eco-cafe` (una por línea, mismo esquema) y `eco-core` (sesión, nombre
  del ecosistema y directorio de cuentas de «Entrar como…»). Un registro de una línea nunca se escribe en la otra:
  cada servicio recibe el repositorio de su línea y `can()` rechaza a una cuenta de otra línea.
- **Un mismo motor, dos configuraciones** (`src/lines/config.ts`): campos del producto, entrada de inventario
  (importación o lotes de tostado), plantilla de contrato, comisión por defecto y tema. No hay pantallas duplicadas
  por línea.
- **Avisos de cambio:** cada escritura de un servicio emite un evento (`services/bus.ts`) y las pantallas vuelven a
  pedir sus datos. Más simple y predecible que `liveQuery` para una demo de este tamaño.
- **Service worker** con alcance `/cafe-el-mio/gestion/` (vite-plugin-pwa, `injectRegister: false` y registro
  manual solo en producción). Nunca se registra uno en la raíz de la web de marca.

## Datos y reglas de negocio

- **El inventario sale del libro de movimientos** (entrada, salida a consignación, venta reportada, devolución,
  merma, ajuste). Cada movimiento lleva un lote de un lugar a otro; el saldo de almacén y de cada local se calcula.
  `allocate()` reparte por lote (FEFO en café: primero lo que vence antes; FIFO en tabaco) y lanza error antes de
  dejar un saldo negativo.
- **La consignación baja el almacén al entregar**, no al preparar. Al preparar se aparta lo disponible (reserva) y
  lo que falta queda como **demanda no atendida**. Si no hay nada, la entrega sigue pendiente y la falta igual queda
  registrada.
- **Pedido del local → entrega.** Cuando el vendedor confirma un pedido, se crea una entrega «solicitada» ligada al
  pedido; el estado del pedido sigue al de la entrega. Un solo circuito para los dos orígenes.
- **Ganancia del local = PVP sugerido − precio al local.** No se guarda aparte: guardarla permitiría cifras que se
  contradicen. Es lo que el local ve como «lo que gana por cada producto».
- **Comisión del vendedor:** regla por producto (% del precio al local o monto fijo por unidad). Un vendedor puede
  tener una comisión especial que reemplaza la del producto (alta de vendedores con «zona y comisión»). Se devenga al
  reportarse la venta y, con la regla por defecto (`cobro`), se vuelve pagable cuando el local paga **por completo**
  la liquidación que la incluye. Con pagos parciales no se libera en proporción (más simple de explicar; ver
  pendientes).
- **Liquidación:** todo lo vendido y aún no liquidado de un local; vence a los N días de pago de la línea. La
  antigüedad (0–15, 16–30, más de 30 días) se cuenta desde la fecha de la liquidación; «vencida» es saldo > 0
  pasada la fecha de pago.
- **Estado de resultados por mes:** ventas a precio al local − costo por lote de lo vendido − comisiones devengadas
  − mermas. El inventario en consignación se valora al costo y sigue siendo de la empresa.
- **Café:** cada producto de El Mío es un SKU con su presentación base (12 oz para los de origen). Molido y tamaño
  quedan como atributos; las variantes de la tienda en línea no se replican.
- **Tabaco:** la unidad de inventario es el tabaco suelto; las cantidades se piden en cajas (presentación) pero se
  guardan en unidades. La silueta se dibuja a escala real (40 px por pulgada, cepo en 64avos).

## Contrato y firma

- **El contrato es entre la empresa de la línea y el local.** El vendedor firma como representante de la empresa;
  el encargado firma por el local. Las dos firmas se hacen en el teléfono del vendedor.
- Se guarda el **texto ya resuelto** (con las variables puestas), la versión del contrato del local y la versión de
  la plantilla. Volver a emitir anula el anterior sin firmar.
- La firma es **de demostración**: trazo (PNG), nombre, fecha y hora, ubicación si se autoriza, y el
  consentimiento a firmar electrónicamente escrito en el contrato. La versión imprimible sale de `window.print()`.
- En tabaco no se emite contrato sin permiso de venta de tabaco vigente, y sin permiso vigente **no se consigna**
  (ni se solicita, ni se prepara, ni se entrega).

## Permisos

- Se aplican en la capa de servicios con `can(actor, acción, línea, recurso)` (ver `PERMISOS.md`); las pantallas
  solo esconden lo que ya está prohibido. «Ver como…» crea un actor de **solo lectura**.
- **Limitación conocida:** en esta demo todo vive en el navegador, así que los permisos protegen la experiencia, no
  los datos (alguien con las herramientas del navegador puede leer IndexedDB). Se vuelven seguros de verdad con el
  servidor: RLS de Postgres por rol y por línea en Supabase (ver `SUPABASE.md`).

## Interpretaciones del encargo

- «El comprador ve las comisiones por cada producto»: el **local** ve lo que gana por cada producto (su ganancia de
  consignación) y el **vendedor** ve su comisión.
- «Contratos entre vendedor y tienda»: contrato entre la **empresa de la línea** y el local, firmado por el vendedor
  como su representante.

## Entorno de esta construcción

- Se construyó en un contenedor Linux en la nube (no en el Mac): Node 22, npm 10 y Chrome en
  `/opt/google/chrome/chrome`. Playwright usa `channel: 'chrome'`, que en el Mac encuentra el Chrome de
  `/Applications`.
- La red del contenedor no deja abrir `rengifojjrr.github.io`, así que la comprobación «en vivo» del link se hace
  desde el teléfono o el Mac (ver `AVANCE.md`).

## Pulido (E7)

- **Semilla en un Web Worker.** La primera visita simula tres meses de historia de las dos líneas. Hecho en la página
  trababa el hilo principal (Lighthouse móvil: rendimiento 64, 1,8 s de bloqueo). Ahora corre en un worker que
  escribe en las mismas bases IndexedDB y la portada se muestra al instante: rendimiento 93, bloqueo 60 ms. Si el
  navegador no tiene workers, se carga en la página como antes. Entrar, listar cuentas y resolver la sesión esperan
  a que termine esa primera carga.
- **Carga por partes.** La portada no carga zod, Recharts ni Leaflet: llegan al entrar a una línea o a la pantalla
  que los usa. Bundle inicial: 150 KB comprimido.
- **Transacciones.** Un servicio que usa a otro reutiliza la transacción abierta (`Dexie.currentTransaction`):
  IndexedDB cierra antes de tiempo una transacción anidada (lo encontró la prueba de punta a punta de «pedido del
  local», no las unitarias con IndexedDB simulado).
- **Cambiar de cuenta vuelve a montar la línea**, para que ninguna pantalla se quede con el estado que calculó con la
  cuenta anterior.
- **Dirección dentro de una línea** usa su propia identidad (`direccion`): no hereda la campana de nadie.
- **Lighthouse** (móvil, throttling simulado, contra `vite preview`): rendimiento 93, accesibilidad 100, buenas
  prácticas 100. No se pudo medir contra el link publicado porque la red de este contenedor no deja abrir
  `github.io`.

## Ronda 2 (ajustes después de probar la demo)

- **Tipografía:** los títulos pasan de Bodoni Moda a **Figtree** con peso alto (760) y letras un poco más juntas.
  Bodoni, con trazos muy finos, se leía mal en tamaños grandes sobre fondo oscuro. Figtree ya era la letra del
  texto y de la marca, así que la app queda con una sola familia.
- **Lo que debe un local = lo liquidado sin pagar + lo vendido sin liquidar.** Antes solo se mostraba lo liquidado,
  y el local veía «$0» aunque hubiera vendido. Lo vendido se debe desde que se vende; la liquidación solo fija
  cuándo vence. Se muestra el total con su desglose (y lo vencido aparte) en «Mis cuentas», en el inicio del
  local, en la lista y en la ficha de cada local.
- **La entrega la firma siempre el dueño o encargado del local**, nunca el vendedor: el nombre viene del encargado
  registrado, la firma dice «del dueño o encargado del local» y hay que marcar «Recibí todo lo de esta lista, en
  buen estado». Si la firma se hace en el teléfono del vendedor, él le pasa el teléfono.
- **Pedir desde un producto** abre una hoja con la cantidad (por caja), lo que gana el local y la disponibilidad, y
  envía el pedido ahí mismo, sin pasar por la lista de todos los productos. También hay un botón «Pedir» en cada
  tarjeta del catálogo para la cuenta del local.
- **Horario de la tienda:** se eligen los días y las horas de abrir y cerrar (con atajos) y se guarda como texto
  legible («Lun–Sáb 9 a. m.–8 p. m. · Dom cerrado»). Un horario viejo escrito a mano se muestra como «Antes
  decía…» hasta que se elija uno nuevo.
- **Lista de locales** con columnas fijas: el estado queda centrado y alineado en todas las filas.
- **Contratos con plantilla PDF.** Administración sube su PDF (o crea uno desde el texto de Ajustes) y ubica
  recuadros sobre las páginas: firma del local, firma del vendedor, nombre del local, encargado, vendedor, fecha,
  dirección y, en la nota de entrega, el detalle. Las posiciones se guardan en fracciones de la página, así que no
  dependen de la pantalla. Cada «Guardar plantilla» es una **versión nueva que no se edita**; el contrato y la nota
  guardan el id de la versión con que se emitieron, por eso lo ya firmado no cambia. Un contrato que estaba por
  firmar no pasa solo a la plantilla nueva: el vendedor toca «Preparar de nuevo» (no se crean versiones sin que
  alguien lo pida). Las reglas de firma no cambian: dos firmas, consentimiento y ubicación opcional.
- **El PDF firmado se arma al abrirlo** con pdf-lib, a partir de la plantilla (inmutable) y de las firmas
  guardadas, y se le agrega el anexo de precios. No se guarda el PDF final ni su huella: para la demo basta, para
  locales reales no (ver `PENDIENTES.md`). La nota de entrega usa la plantilla de entrega activa al recibir.
- **«Contratos»** reúne lo firmado (contratos y notas de entrega) y lo que falta por firmar. Cada rol ve lo suyo:
  administración todo, el vendedor lo de sus locales y el local lo propio («Mis contratos»). Las plantillas solo
  las ve administración.
- **pdf.js y pdf-lib se cargan al usarse**, no en la carga inicial. El motor de pdf.js que dibuja las páginas
  (1,3 MB) no va en la precarga del service worker: se guarda la primera vez que se abre un PDF.
- **Un PDF con páginas giradas se rechaza** al subirlo: se ve derecho en pantalla, pero sus coordenadas no, y las
  firmas quedarían fuera de su recuadro. Se pide guardarlo derecho.
- **Nada puede ser más ancho que el teléfono.** Si una pantalla se pasa del ancho, el navegador aleja la vista y
  los toques caen fuera de los botones. Pasaba en el catálogo (la silueta ensanchaba la tarjeta), en los gráficos
  (la tabla para lectores de pantalla) y en la lista de vendedores. Las listas en cuadrícula ahora tienen una
  columna que no crece más que la pantalla, y una prueba en el teléfono recorre las pantallas principales.

## Ronda 3 (lo que pidió el equipo de tabaco)

### Catálogo
- **Premium o de mazo.** En tabaco, lo primero al crear un producto es elegir el tipo. Lo de mazo no tiene marca: lo
  que importa es la medida y la capa. Capote, tripa, marca y línea solo aparecen en premium.
- **Familias y variantes.** Cada producto es una variante (su SKU, su código, su stock y su precio) de una familia.
  En lo de mazo, la familia es la vitola con su medida («Toro 6 × 52») y las variantes son las capas, como las
  nombran en el almacén. El nombre se compone solo («Toro 6 × 52 · Maduro») y nunca repite lo que ya dice la
  familia: nadie escribe «Toro Maduro» a mano para que se vea la capa. Si una familia premium pasa a tener varias
  variantes, las hermanas también llevan su capa en el nombre.
- **La unidad es de cada producto.** Lo de mazo se cuenta en mazos (25 tabacos por defecto) y la caja trae 50 mazos;
  el premium puede contarse en mazos o en tabacos sueltos; el café, en unidades. El libro de movimientos guarda la
  unidad del producto, así que las pantallas dicen «120 mazos · 3,000 tabacos» o «40 tabacos · 2 cajas». Los pedidos
  de mazo van de a un mazo (antes, de a una caja).
- **Capa** es una lista y de ella sale el color de la silueta. Desde la ronda 5 (pedido del mayorista) se ofrecen
  cuatro: Habano, Maduro, Connecticut y Doble Capa (dibujada con el color de Maduro, por confirmar). Las de antes
  (Natural, Corojo, Criollo, Sumatra, Rosado, Oscuro, Candela) se siguen reconociendo y mostrando con su nombre y su
  color: no se convierten solas. En el código, las que se ofrecen y las que se reconocen están separadas
  (`CAPAS_OFRECIDAS` y `CAPAS_RECONOCIDAS`); al editar un producto con una antigua, el desplegable la muestra «(ya no
  se usa)» y se guarda sin cambiarla. El texto libre de antes («Connecticut Shade (Ecuador)») queda como «Detalle de
  la capa» en premium.
- **La cabeza** (ronda 5): una sola regla para la silueta, comparar y el 3D (`src/domain/cabeza.ts`). Con colita si
  la familia, el nombre o la vitola dicen «behike», «colita», «rabito» o «pigtail»; en punta si la vitola es torpedo,
  pirámide, figurado, salomón o belicoso (más corta); redonda en lo demás. El campo «Cabeza» la fuerza para cualquier
  producto y se guarda en los atributos del producto, como la capa: el servidor no cambió. La colita no cuenta en el
  largo.
- **Filtros de un toque.** Una fila de chips con lo que más se usa (tipo, capa, fortaleza, con stock) y «Más filtros»
  (vitola, procedencia, marca). Dentro de un filtro se suman las opciones; entre filtros, se cruzan. Cada opción dice
  cuántos productos quedarían. Se guardan por persona en este navegador (`localStorage`); la búsqueda, por pestaña.
- **Volver sin perder el punto.** Antes, cada cambio de pantalla subía al principio, también al volver atrás. Ahora
  una pantalla nueva empieza arriba y al volver se recupera la posición de esa entrada del historial (si la página
  se recargó, por su ruta), reintentando mientras la lista carga. Vale para todas las secciones.
- **Ficha** con el tabaco grande sobre un fondo oscuro con textura (siempre oscuro, también en modo claro), sombra
  suave, la medida en mayúsculas espaciadas y los atributos en cuadrícula, inspirado en cómo presentan sus puros
  las marcas grandes, sin copiar textos, imágenes ni marcas. Las capas de la familia se cambian desde la ficha.
- **Comparar tamaños**: de 2 a 4 vitolas de pie, apoyadas en la misma base y a la misma escala (no a tamaño real:
  la pulgada de una pantalla no mide una pulgada).
- **«Ver en 3D»** sin three.js: un canvas dibuja el tabaco como superficie de revolución (largo, cepo, cabeza
  redonda, en punta o con colita, anilla, color de la capa) con luz simple. Pesa 2,5 KB comprimido y se baja al tocar el botón.
  Con «reducir movimiento» se ve la silueta.
- **Códigos de ejemplo** con prefijo GS1 200 (uso interno): no chocan con códigos de productos reales.

### Diseño
- **Títulos en Figtree seminegrita (620).** Se probaron dos: Figtree 620 y Fraunces 600 (una serif suave). Fraunces
  se ve elegante pero en el teléfono los títulos chicos de las tarjetas se leen peor y suma 36 KB de letra; Figtree
  ya es la letra del texto y de la marca.
- **Los avisos no tapan.** Un aviso abajo de la pantalla no atrapa el toque (solo su «x»): antes, durante 4 segundos,
  tapaba botones y casillas del final de un formulario en el teléfono.
- **Cifras alineadas.** Las tarjetas de cifras reservan dos líneas para la etiqueta: en una misma fila los números
  quedan a la misma altura.
- **Estados en su columna.** En Almacén, Locales y Pedidos la pastilla de estado va en una columna de ancho fijo, no
  pegada al nombre: queda en el mismo lugar en todas las filas y no se parte a 360 px. En el teléfono, si una fila no
  tiene estado, no deja un hueco.
- **Mazos y tabacos no se suman.** En Almacén cada fila dice en qué se cuenta («en mazos», «en tabacos») y las
  tarjetas de arriba muestran la unidad que más hay y, debajo, el resto («2,310 mazos y 640 tabacos»).
- **Volver atrás recupera pestaña, filtros y búsqueda** en todas las secciones (Catálogo, Almacén, Locales, Entregas,
  Pedidos, Cobros, Contratos, Repartos, Mapa). Se guardan por entrada del historial y por cuenta: abrir la sección
  desde el menú es una entrada nueva y empieza como siempre, y cambiar de rol no arrastra los filtros de otro. Los
  chips del catálogo son la excepción: se recuerdan por persona aunque se entre otro día. La primera pantalla que se
  abre recibe su propia clave en el historial, así también se reconoce al volver o al recargar.
- **Modo claro** revisado en las pantallas nuevas (catálogo, ficha, importar, venta rápida). La ficha del producto
  sigue oscura en los dos modos; el oscuro sigue siendo el de por defecto.

### Datos reales
- **«Empezar en blanco»** vacía solo esa línea y la marca como `dataMode: 'real'`: quedan los ajustes, el almacén, las
  zonas y una sola cuenta («Administración»). En «Entrar como…» la línea queda solo con esa cuenta.
- **La semilla nunca borra una línea real**, aunque cambie su versión o el catálogo esté vacío: solo se recargan las
  líneas de ejemplo. Lo cubren pruebas unitarias y una e2e que baja la versión y recarga.
- **Copia de seguridad por línea** (JSON con fotos y PDF): aviso a los 7 días sin exportar. Al entrar en modo real se
  pide almacenamiento persistente al navegador (`navigator.storage.persist()`) y se recomienda instalar la app: Safari
  puede borrar los datos de un sitio que no se abre en 7 días si no está en la pantalla de inicio.
- **Importar desde Odoo** reconoce la exportación completa (product.product, en español o inglés) y la corta que usa
  la empresa (nombre para mostrar, cantidades y categoría). Del nombre «[REF] 6x52 Toro Maduro» salen la referencia,
  la medida, la vitola y la capa; la familia es vitola y medida («Toro 6 × 52»). Si el nombre y la categoría dicen
  capas distintas, gana el nombre (con aviso); sin capa, Habano (con aviso). Sin referencia, el SKU sale del nombre y
  es siempre el mismo. Volver a importar no duplica (busca por SKU o código) y la cantidad del archivo reemplaza la del
  almacén con un ajuste; la primera vez entra como «Inventario inicial (importado)». Cuba se rechaza.

### Escáner, etiquetas, trazabilidad y recepción
- **Escanear** usa `BarcodeDetector` si el navegador lo trae y, si no (iPhone), `@zxing/browser` en un trozo aparte
  (≈127 KB comprimido, solo cuando se abre la cámara). Siempre se puede escribir el código o leerlo de una foto.
- **Lector de mano (USB o Bluetooth).** La pistola «escribe» el código y un Enter. En la computadora el cursor empieza
  en el campo del código. En el teléfono no (el teclado taparía la cámara), así que una tanda de teclas muy rápida
  (menos de 60 ms entre una y otra, 4 caracteres o más) que termina en Enter se toma como una lectura aunque el
  cursor esté en otro lado, y ese Enter no aprieta «Leer de una foto» ni ningún botón. Una persona tecleando no llega
  a esa velocidad. Antes, el primer código de la pistola caía en el primer botón de la hoja.
- **Etiquetas** en PDF dibujadas como vectores (Code 128 o EAN-13 propios, probados contra un decodificador, y QR que
  abre la ficha): hoja carta de 3 × 10 o etiqueta térmica de 2 × 1″.
- **Recibir bulto por bulto**: el paso «Confirmar bultos» va entre «En aduana» y «Recibida». Entra al almacén lo
  **contado**, un lote por producto con el costo promediado; la diferencia queda en el movimiento y en la auditoría
  (no como merma: es un reclamo a la fábrica). «Dañado» cuenta solo lo que sirve.
- **Contar el almacén** solo ajusta lo que se contó; lo que falta sale lote por lote, lo que sobra entra al más nuevo.

### Venta en firme y precios
- **Modalidad del local**: consignación (lo de siempre) o compra en firme, de contado o a crédito. En firme, al
  recibir con firma nace la factura con los precios de su lista (cajas completas al precio de caja, el resto suelto),
  la mercancía sale del almacén a «vendido» lote por lote y queda la cuenta por cobrar. Un local con producto en
  consignación no pasa a firme hasta devolverlo o venderlo.
- **La consignación sigue cobrando el precio al local del producto**; las listas de precios se aplican a lo que se
  vende en firme (entregas a locales en firme y ventas rápidas).
- **El local en firme ve solo su precio** en el catálogo; el de consignación sigue viendo el PVP y lo que gana (es su
  margen). El PVP se esconde en la pantalla, pero todavía viaja en el producto: con servidor se quita del todo.
- **Impuesto de venta**: solo si se pone un % en Ajustes **y** el local no tiene certificado de reventa vigente (lo que
  se compra para revender está exento en Florida). Es una lectura, no un consejo: lo confirma la contadora.
- **Venta rápida** sin vendedor (no hay comisión), con permiso vigente, sin tocar lo apartado para entregas ya
  preparadas. Los pedidos por teléfono y pegados se confirman al crearlos: no esperan al vendedor.
- **Pegar pedido** sin IA: un analizador con reglas (cantidad, caja o mazo, vitola, capa, medida, código) que pregunta
  cuando hay dudas en vez de adivinar.

### Red: comisiones, mercados, repartos, invitaciones y datos fiscales
- **Comisión progresiva**: el % se fija al devengar, con lo que el vendedor lleva del mes (en hora de Miami) antes de
  esa venta; lo ya devengado no se recalcula. Orden: sin vendedor no hay comisión → producto con «comisión propia» →
  comisión especial fija del vendedor → su comisión progresiva o la de la línea → la regla del producto. Del escalón
  más alto alcanzado sale el %, nunca por encima del tope. Vale igual para consignación y para firme.
- **Mercados**: Miami y Houston en Ajustes; zonas, locales y vendedores llevan su mercado. El permiso de tabaco dice
  quién lo emite (Florida DBPR o Texas Comptroller). En Dirección, con un mercado elegido, no se cuenta el almacén
  (es de toda la línea).
- **Repartos**: el costo (km estimados en línea recta × 1.3 × costo por km, chofer y peajes) de cada reparto terminado
  se reparte por unidades entregadas en cada parada y después por producto; aparece en Rentabilidad y en el margen.
- **Invitaciones**: link y QR con vencimiento. Sin servidor solo eligen la cuenta en este navegador; en otro teléfono
  explican que hace falta la nube. La versión con servidor necesita un token firmado y de un solo uso, crear la cuenta
  al aceptar, revocar al instante en todos los teléfonos y que la base de datos aplique los permisos.
- **Datos fiscales**: Tax ID (EIN), certificado de reventa y la foto o PDF de cada documento; avisos 30 días antes de
  vencer y al vencer.

## Sin datos de ejemplo (6 de noviembre de 2026)

Pedido: «borra toda la info que es demo». Se eligió: todo vacío para todos, y en Café se quedan los 9 cafés de El Mío
solo con lo real.

- **La app publicada ya no trae datos de ejemplo.** Al abrir, toda línea que no tiene datos reales (un navegador
  nuevo, o uno con la demo de antes) se vacía y queda en blanco, ya como datos reales. La regla de oro sigue: una línea
  real nunca se borra ni se vuelve a sembrar. Lo de ejemplo de un navegador viejo se pierde entero, también lo que
  alguien hubiera cargado encima de la demo sin «Empezar en blanco».
- **Qué trae una línea en blanco:** los ajustes de partida (los mismos que traía la semilla: mercados Miami y Houston,
  comisión progresiva de Tabaco 7–10 %, costo por km, frecuencia de liquidación, plantilla del contrato), el almacén
  con su nombre y un punto en el mapa (sin la dirección de ejemplo), las zonas y una sola cuenta, «Administración».
  Sin listas de precios. Son configuración, no movimientos inventados, pero los números son de partida: Administración
  los revisa. Se arma sin el simulador de la semilla (`src/seed/blank.ts`): una prueba unitaria compara sus ajustes
  con los de la semilla para que no se separen.
- **Café: los 9 cafés de El Mío solo con lo real**: nombre, fotos, descripción, atributos y el PVP de la tienda de la
  marca. Costo y precio al local en 0, sin el código de barras de ejemplo, sin stock y desactivados. **Ningún producto
  se activa sin precio al local** (se entregaría a $0); el formulario ya exigía un precio mayor que cero. Donde falta el
  precio, la pantalla dice «Sin precio» en vez de $0.00, y el catálogo de Administración avisa «Todo está desactivado»
  con un botón para verlos. «Empezar en blanco» en Café los vuelve a poner, como en una línea nueva.
- **La demo queda solo para las pruebas automáticas.** Playwright pone la marca `pruebas:datos-de-ejemplo` en el
  `localStorage` de cada prueba (`DEMO_STORAGE` en `playwright.config.ts`) y Vitest llama `allowDemoData(true)`. Las
  pruebas de `sin-demo.spec.ts` y `sin-demo.test.ts` corren sin ella. Quien ponga la marca a mano ve la demo solo en
  líneas que no son reales.
- **Se quitaron** «Restablecer demo», el recorrido guiado, la insignia «Datos de ejemplo» (portada, cabecera y
  Dirección) y los textos de demostración de contratos, notas de entrega y facturas («Firma electrónica registrada en
  la aplicación»; la factura dice solo que la app anota los pagos y no mueve dinero). El panel «Datos de…» de Ajustes
  sigue diciendo «Datos reales · solo en este navegador».
- **Copias:** la copia de una línea que era de ejemplo ya no se importa (lo dice al elegirla). Un respaldo completo con
  una línea de ejemplo carga lo real y deja esa línea en blanco, y lo avisa.
- **El aviso de copia** no cuenta los cafés de El Mío sin precio: no los cargó la empresa. El inicio de una línea sin
  nada con precio propone «Importar productos» (y en Café, «Ponerles precio»).

## Tabaco y Café, programas separados (9 de noviembre de 2026)

Pedido: «son dos programas distintos… enlaces separados, bases de datos separadas, todo separado»; el café todavía no
empieza y queda guardado hasta activarlo. Y que el de Tabaco arranque desde cero.

- **El programa publicado es solo de Tabaco** (`src/lines/programa.ts`): portada, «Entrar como…», rutas, Dirección,
  copias, invitaciones y la demo de las pruebas trabajan solo con Tabaco. «/cafe» vuelve a la portada; una cuenta, una
  copia o una invitación de café no entran («es de otro programa»). Dirección queda como «Tabaco, de un vistazo»,
  sin suma de líneas. El nombre de partida pasa a «Grupo Miami · Tabaco» (también el de la app instalada).
- **Bases de datos propias:** `tabaco-cuentas` (sesión, cuentas y ajustes del programa) y `tabaco-datos` (la línea).
  Antes eran `eco-core`, `eco-tabaco` y `eco-cafe`, con las dos líneas juntas. Con nombres nuevos, cualquier navegador
  arranca en cero, también uno donde alguien ya había cargado datos reales. Las bases viejas se borran al abrir si solo
  tenían ejemplos; si una tenía datos reales, se deja quieta (no se ve, pero no se pierde) y con ella la común.
- **Todos los sitios `rengifojjrr.github.io` comparten el almacenamiento del navegador**: la separación entre los dos
  programas es por el nombre de sus bases (`tabaco-…`, `cafe-…`). La separación de verdad llega con el servidor (un
  proyecto por programa) o con un dominio propio para cada uno.
- **El café queda dormido en el mismo código, no en una copia congelada**: su configuración, su catálogo de El Mío,
  sus pantallas y sus pruebas. Una copia aparte se quedaría atrás con cada arreglo del motor. Cómo se activa: ver
  `CAFE-EN-ESPERA.md`. La versión con las dos líneas juntas queda en la historia de git (commit `088088b`).
- **La compilación de Tabaco no lleva nada de la marca del café**: solo la letra; el logo y las fotos de El Mío se copian
  solo al compilar el café (`PROGRAMA=cafe`). La precarga bajó de 5.5 MB a 4.4 MB.
- **Las pruebas** del café pasan a `tests/e2e/cafe/` (fuera de la corrida). Las unitarias siguen probando el motor con
  las dos líneas (`setProgramLines` en `tests/unit/setup.ts`) y `programa.test.ts` prueba el programa como se publica.
- **Almacenamiento persistente al entrar** (9 de noviembre): antes se pedía solo al «Empezar en blanco» o al importar
  una copia; como ahora todo arranca en blanco solo, nunca se pedía. Ahora se pide cada vez que entra Administración
  (`navigator.storage.persist()`): el navegador decide (Chrome sin preguntar; Firefox puede preguntar).
- **Lo cargado no se toca con las actualizaciones**: las bases `tabaco-…` quedan con este nombre. Un cambio futuro que
  necesite otra forma de guardar trae su migración o se avisa antes con «Exportar copia». Mudar Tabaco a otro
  repositorio de la misma cuenta de GitHub no pierde datos (el navegador lo ve como el mismo sitio); un dominio
  propio sí cambia el sitio y los datos se pasan con la copia.


## La app con el servidor (9 de noviembre de 2026)

Pedido: «mete el tabaco también, y que quede como separado, que cuando paguemos podamos separarlo».

- **Se entra con correo y contraseña** (Supabase Auth). «Entrar como…» y «Cambiar de rol» quedan solo para las pruebas
  automáticas (marca `pruebas:datos-de-ejemplo`): con datos reales, cada quien entra con su propia cuenta y la app no
  deja usar otra (`services/puerta.ts`). Fase 1: Administración y Dirección; los vendedores y los locales, en la fase 2,
  y hasta entonces sus invitaciones no se muestran (sus links no tendrían con qué entrar).
- **Sin librería de Supabase**: unas pocas llamadas `fetch` (`src/servidor/cliente.ts`). La librería oficial pesa
  ~50 KB comprimidos y, sin señal, puede dar la sesión por perdida; aquí la sesión queda guardada y la app sigue
  funcionando sin red. La sesión se guarda con un nombre propio y atada a la dirección del servidor (al mudarse, deja de
  valer sola). El token se renueva con un candado entre pestañas: el servidor anula un token de renovación usado dos
  veces.
- **El teléfono sigue guardando primero** (funciona sin señal). Cada cambio deja su clave («tabla/id») en la tabla local
  `pendientes`, en la misma transacción que el cambio: si se apaga el teléfono, no queda un cambio sin anotar. Se sube
  el registro como está al momento de subir (guardado o borrado), en tandas todo-o-nada. Se eligió anotar en la capa de
  datos y no en cada servicio: ningún camino de escritura (importar, vaciar, cargar una copia) se escapa.
- **Quién gana:** el último cambio que llega al servidor. Lo que un teléfono tiene sin subir nunca se pisa con lo que
  baja; se sube después. El libro de movimientos no tiene el problema (cada movimiento es un registro nuevo); la
  auditoría solo se agrega (nunca se borra en el servidor, aunque un teléfono vacíe la línea).
- **La primera vez de cada teléfono** se comparan los dos lados: servidor vacío → este teléfono lo llena; teléfono sin
  nada propio (solo el arranque en blanco) → toma lo del servidor; los dos con datos distintos → la persona decide, con
  una copia a mano antes. Nunca se reemplaza nada en silencio.
- **Fotos y PDF van al depósito**, no a la base: el registro lleva la ruta del archivo. Lo que el depósito o la base no
  aceptan (tipo de archivo, tamaño) queda anotado como rechazado, solo en ese teléfono, y no frena lo demás.
- **La bajada viene por tandas de hasta 500 filas** sin partir nunca una transacción (`tabaco_3`). El primer teléfono que
  se conecta a un servidor grande no baja todo de un golpe.
- **Invitaciones con link, sin correos del proyecto**: la configuración de correos del proyecto compartido es de otras
  apps (sus enlaces apuntarían a otro sitio). Administración crea la invitación, manda el link por WhatsApp y la persona
  pone su contraseña. La cuenta se crea confirmada y marcada «programa: tabaco»; solo a esas se les puede poner
  contraseña nueva con otra invitación. Una cuenta que ya existía en el proyecto (de otra app) entra con su contraseña
  de siempre: una invitación nunca la toca.
- **La dirección del servidor está en un solo archivo** (`src/servidor/config.ts`) y es pública (la llave «publishable»
  va dentro de cualquier app web con Supabase). La mudanza al proyecto propio está escrita paso a paso en `MUDANZA.md`,
  con un script para las fotos (`scripts/mudar-archivos.mjs`). Las llaves secretas nunca van al repositorio.
- **La primera pantalla casi no crece**: lo de Administración (invitar, la lista de accesos) se baja solo en Usuarios, y
  el aviso del servidor no usa luxon. +9 KB comprimidos por todo el inicio de sesión y la sincronización.
- **Las versiones nuevas entran solas al recargar** (9 de noviembre). Con el registro a mano del service worker
  (`injectRegister: false`), el complemento de la PWA no activaba la versión nueva: quedaba «en espera» hasta cerrar
  todas las pestañas de la app, y quien la tenía abierta seguía en la vieja aunque recargara (así se vio «Entrar
  como…» después de publicar el servidor). Ahora el service worker se activa apenas se descarga y la página se
  recarga sola; si una pantalla abierta pide un trozo de la versión anterior, también se recarga (una vez).

## Equipo: vendedores, zonas y ciudades (16 de noviembre de 2026)

- **Mercado → Zona, sin más niveles.** Una zona puede ser una ciudad (Sugar Land) o un área (Galleria y Westheimer).
  La ciudad no se asigna: sale de la dirección de cada local («Sugar Land, TX» y «sugar land» son la misma) y sirve
  para ver totales. Agregar «área» y «ciudad» como niveles propios daría más cosas que mantener al día y más formas de
  que no cuadren.
- **Cada zona tiene un vendedor responsable (`zones.sellerId`) y un vendedor puede tener varias.** La zona decide de
  quién es cada local: el local nuevo es del responsable de su zona, y si la zona cambia de responsable sus locales
  pasan al nuevo. Un local asignado a mano a otro vendedor es una excepción (`stores.sellerFijo`): no se mueve con la
  zona y «Equipo» lo muestra. Una zona que se queda sin responsable no mueve nada: sus locales siguen con quien los
  tenía hasta que la zona tenga otro.
- **Las comisiones siguen al local en el momento de la venta**: lo ya ganado no se mueve; lo que se venda después de
  un cambio de responsable es del nuevo.
- **Antes de guardar, se dice qué pasa**: al dar zonas a un vendedor, la app avisa qué zonas deja de tener otro y
  cuántos locales pasan.
- **«Equipo»** (Administración): por vendedor (sus zonas, locales por estado, prospectos por visitar, visitas de 7
  días, ventas de 30 días, lo que le deben y los vencidos, los activos sin visita en 30 días), por zona (con su
  responsable, que se cambia ahí mismo) y por ciudad, en cada mercado. Avisa de las zonas con locales y sin
  responsable, y de los locales con un vendedor inactivo.
- **El campo viejo `users.zoneId`** (una sola zona) queda como la zona principal del vendedor, para el mapa.
- **Los vendedores todavía no entran al servidor** (fase 1: solo Administración y Dirección). Es la parte 2: cada
  vendedor con su cuenta, viendo solo sus locales y nunca costos, con pruebas de seguridad antes de publicar.

## Pantallas en el teléfono con datos de verdad (18 de noviembre de 2026)

- **Una celda de grid nunca agranda la pantalla** (`:where(.grid) > * { min-width: 0 }` en los estilos de base) y las
  palabras muy largas bajan de línea (`overflow-wrap: break-word` en el cuerpo). Sin eso, un texto que no se parte (un
  correo con «truncate», el nombre largo de un local) hacía la columna tan ancha como el texto y Chrome alejaba toda
  la página: pasó en Usuarios y en Mapa con los datos del dueño, no con los de ejemplo.
- **La prueba de ancho corre también con el servidor y con datos largos** (`telefono-servidor.spec.ts`): las cosas que
  solo existen con el servidor (la lista de accesos con el correo y la última entrada) no salen en la demo.

## Comisión por diferencia sobre el precio base (18 de noviembre de 2026)

- **El precio que la empresa le pone a cada producto es el precio base** (`Product.priceToStore`; en las pantallas
  decía «precio al local»). Cada local puede tener su precio por producto (`Store.precios`), que le pone su vendedor
  o Administración desde la ficha del local, nunca menos que el base: el servicio lo rechaza y la hoja no deja
  guardar. Sin precio propio, el local paga el base, como antes.
- **Más que el PVP sugerido se avisa, no se prohíbe.** El vendedor cobra lo que quiera (así se pidió), pero la hoja
  avisa que, al PVP sugerido, el local perdería en cada venta.
- **La empresa cobra el precio del local y le paga al vendedor la diferencia** (`{ type: 'diferencia' }` en la
  comisión especial del vendedor). Se elige por vendedor; es la que viene marcada al dar de alta uno nuevo. Los que ya
  estaban no se cambiaron solos.
- **Consignación: cada entrega guarda su precio y el base de ese día** (`Movement.unitPrice` y `basePrice`). Lo que se
  vende después se cobra a esos precios, lo más viejo primero (`capasDelLocal` y `consumir` en
  `src/domain/precios-local.ts`), aunque el vendedor o la empresa cambien los precios: el local paga lo que firmó al
  recibir. Lo dejado antes de este cambio no tiene precio guardado y vale el base de hoy (como antes).
- **Venta en firme: el precio del local manda sobre su lista de precios**; la caja es precio por unidad × unidades por
  caja (sin el precio de caja ni el de volumen de la lista).
- **La comisión por diferencia** es cantidad × (precio − base de esa entrega), nunca negativa; en una factura, el
  importe menos cantidad × base.
- **Para un vendedor con la diferencia, la diferencia manda también en los productos con «comisión propia».** Si
  mandara la del producto, la empresa se quedaría con lo que él cobró por encima del base. Un especial de % o monto
  sigue debajo de la comisión propia, como antes.
- **La cuenta del local nunca ve el precio base**: en el catálogo, su inicio, «Reportar ventas», «Pedir producto» y
  el anexo del contrato ve su precio. El vendedor del local y Administración ven los dos. Si tiene unidades a
  distintos precios, se ven por separado («10 a $5.50 · 5 a $6.00»).
- **El contrato** dice que cada cambio de precios genera una nueva versión. La app avisa al cambiar los precios de un
  local en consignación con contrato firmado, pero no lo exige: el anexo de la versión nueva ya sale con los precios
  del local.
- **El catálogo de Administración** muestra la comisión «según cada producto» y el margen con ella: con la
  diferencia, la empresa se queda con el base menos el costo, y el vendedor con lo que cobre encima.

## Ronda 6: personas, almacén y precio por medida (19 de noviembre de 2026)

- **Las personas y el mostrador se guardan junto a los locales**, marcados con `Store.clase` (`persona` o `almacen`;
  vacío es un local). Así sus facturas, pagos, entregas, PDF, cuentas y contabilidad son los de siempre y no hubo que
  tocar el servidor. A cambio, las pantallas propias de locales los dejan afuera (`esLocal` en
  `src/domain/clientes.ts`): Locales, mapa, Equipo, Recorridos, Repartos, avisos de permisos y certificados, y los
  locales que cuenta Dirección. Una tabla de clientes aparte habría obligado a cambiar todo lo de dinero.
- **No se duplica una persona**: el nombre se compara sin tildes, mayúsculas, signos ni espacios de más («ana perez» =
  «Ana Pérez»). Si ya está, se usa la misma (y se le anota el teléfono si no tenía).
- **El mostrador tiene un id fijo (`cli_mostrador`)**: dos teléfonos que lo crean a la vez escriben el mismo registro, no
  dos. No tiene vendedor ni zona, no se cierra, y no se le vende «a cuenta» (no hay a quién cobrarle después).
- **Edad en tabaco**: a una persona o en el mostrador no hay permiso de local que pedir, pero sí la regla de 21 años.
  La venta pide marcar que se comprobó la identificación; el pedido lo anota y se vuelve a pedir al entregar. Queda en
  la factura (`edadComprobada`). La app lo anota, no lo verifica.
- **Sin vendedor, sin comisión**: las ventas a personas y en el mostrador son venta directa.
- **Las personas pagan como un local sin lista** (la lista de la línea o el precio base). El impuesto de venta, si se
  pone en Ajustes, se cobra a quien no tiene certificado de reventa: también a las personas y al mostrador.
- **La regla de precio por medida vive en Ajustes** (`LineSettings.precioMazo`), no en el código: un precio por mazo para
  todas y otro para las medidas anotadas aparte. Las medidas se escriben como se quiera («6½ × 64», «6 1/2x64»,
  «6.5 x 64», «7x70») y se comparan con el largo y el cepo que guarda cada producto.
- **A mano manda**: al guardar un tabaco de mazo, si su precio no es el de la regla, queda marcado `precioManual` (lo
  decide el servicio, no la pantalla). «Aplicar a los productos de mazo» nunca lo toca.
- **Nada cambia solo**: guardar la regla no cambia productos; «Aplicar» muestra qué cambia y se elige. «Deshacer» devuelve
  el precio de antes a cada producto, salvo al que lo cambiaron después (ese queda como está). Lo de antes se guarda en
  Ajustes (`ultimoAjustePrecio`), así que también se puede deshacer desde otro teléfono.

## Vendedores con su cuenta en el servidor (19 de noviembre de 2026)

- **El servidor decide qué ve cada vendedor** (`tabaco.para_vendedor`, en `tabaco_traer`), no la app: lo que no le toca
  nunca llega a su teléfono. La app ya escondía lo ajeno en pantalla, pero eso no protege nada si el dato está en el
  teléfono. La prueba de punta a punta mira la base del teléfono, no la pantalla.
- **Un local que no es suyo le llega como borrado** (sin datos). Es la forma de que su teléfono borre un local que le
  quitan sin que el servidor tenga que recordar qué tuvo cada uno. El costo: sabe cuántos locales hay.
- **Los costos no viajan y los pone el servidor.** El vendedor manda lo que vende con costo 0 y `tabaco.costear` le pone
  el de cada lote al guardar; de vuelta a él, en 0. Así la rentabilidad de Administración no depende de un dato que el
  vendedor no tiene.
- **Del almacén, lo que va a otros locales llega sin decir a cuál** (sin local, sin precio, sin quién): sin esos
  movimientos, su stock del almacén no cuadraría.
- **Un «no» del servidor a un vendedor es un error de datos (22023), no de permiso (42501)**: la app lo anota y sigue
  con lo demás. Con 42501 la app cerraría la sesión, y un solo registro mal hecho dejaría al vendedor sin sincronizar.
- **El precio en firme se fija al preparar la entrega** (`DeliveryItem.precio`): el vendedor no recibe las listas de
  precios, así que al recibir la entrega factura con los precios que dejó Administración, no con los que calcularía
  su teléfono.
- **Las comisiones no se recalculan en el servidor**, se revisan en el teléfono de Administración
  (`src/domain/revisar-comisiones.ts`): se compara cada comisión sin pagar con su venta y con las reglas que el motor le
  puede dar a ese vendedor con ese producto (todas las de los escalones, sin importar las cifras del mes, para no marcar
  de más). Solo marca: si una regla o un precio base cambió después de la venta, la comisión bien hecha también sale, y
  la decisión es de quien paga. Recalcular en el servidor obligaba a copiar el motor a SQL y a rechazar comisiones
  legítimas de un teléfono sin señal.
- **La semilla de ejemplo arma las comisiones de las facturas con el mismo motor que la app** (antes les dejaba la del
  producto aunque rigiera la progresiva). Así la revisión no marca nada en la demo y la demo cuenta como la app.
- **Otra cuenta en el mismo teléfono borra lo de la anterior** antes de bajar lo suyo (`prepararParaCuenta`); con
  cambios sin subir, no deja entrar. Un teléfono conectado antes de esta versión no sabía de quién era: se supone que
  de Administración o Dirección (los únicos que entraban), y si entra una de ellas sigue como estaba.
- **Invitar a un vendedor exige elegir cuál** (de Usuarios, activo): la cuenta del servidor queda ligada a ese usuario
  de la app, que es lo que define sus locales. La app sincroniza antes de invitar, para que el servidor ya lo conozca.
- **Personas y mostrador siguen siendo de Administración** también en el servidor: un vendedor no guarda un cliente que
  no sea local (`clase`).

## Ronda 7: ventas del almacén y la colita como el dibujo (3 de diciembre de 2026)

- **Ya existía un historial, pero repartido**: las ventas rápidas se veían por cliente en «Clientes», las que quedaron
  sin pagar en «Cobros» y los totales en Contabilidad. No había un registro de ventas del almacén con su detalle. Se
  creó «Ventas del almacén» (en el menú de Administración, debajo de «Venta rápida»; y en el de los vendedores).
- **Qué es una venta del almacén**: lo registrado con «Venta rápida» (factura de origen `venta_rapida`), sea a un local,
  a una persona o en el mostrador. Las facturas de las entregas en firme no entran: no se venden en el almacén.
- **«Vendedor» es quien hizo la venta** (quien la registró, `createdBy`): la venta rápida no lleva vendedor de
  comisión. **Un vendedor ve las ventas del almacén de sus locales** (lo que sus clientes compraron en el almacén),
  que es lo que el servidor ya le manda; las de personas y del mostrador no son de ningún vendedor y no las ve.
- **El periodo va en la hora de Miami**: «Hoy» es el día de Miami, la semana empieza el lunes y el mes el día 1. Las
  listas y los filtros se calculan en el teléfono con todas las ventas (son pocas por día); los totales y el resumen por
  producto salen de lo filtrado.
- **Descuento**: la venta rápida no tiene descuento a mano; el único que aplica la app es el precio «desde N cajas» de
  una lista. Desde esta ronda, cada línea anota el precio sin ese descuento (`precioSinDescuento`) cuando se cobró
  menos, y el descuento es la diferencia por la cantidad. Las ventas de antes no lo anotaban: salen sin descuento.
- **Anular no borra ni cambia lo vendido**: la factura queda igual, con quién la anuló, cuándo, por qué y cuánto se
  devolvió (`anulada`). Lo vendido vuelve al almacén a los mismos lotes (movimientos `anulacion`, de «vendido» al
  almacén). Deja de contar en ventas, saldos, cobros, Clientes, Contabilidad, Rentabilidad, Dirección, el reporte
  para la contadora y las cifras de la comisión progresiva (una sola regla: `vigente` y `invoiceBalance`). Si estaba
  pagada, se anota que se devolvió el dinero y ese cobro sale de lo cobrado (la app no mueve dinero). Queda en la
  auditoría. Solo Administración (`sale.void`) y solo ventas del almacén: una factura de una entrega se corrige con una
  devolución, como siempre. En el registro, las anuladas se esconden salvo que se pidan, y nunca suman.
- **Exportar**: CSV con una fila por producto vendido (la venta se repite en cada una), para la hoja de cálculo; PDF
  apaisado con la misma tabla, los totales y un anexo con el resumen por producto (`tablePdf` acepta ahora una
  segunda tabla).
- **La colita, como el dibujo del mayorista**: el gancho que subía y se doblaba se cambió por un pellizco corto en el
  centro de la punta y un penacho de tres puntas que se abre hacia fuera, del color de la capa con su luz y su sombra,
  y con las rayas de la hoja torcida. Mide el 7 % del largo del tabaco (dentro del 6 al 8 % pedido) y no sube ni baja
  más que el tabaco. Una sola forma en `src/domain/cabeza.ts` (`colitaMedidas`, `colitaContorno`, `colitaRadio`) para
  la silueta, comparar y el 3D. Se dibuja detrás de la cabeza para que parezca salir de ella. En un tabaco tan largo
  que la colita no entraría en el dibujo, el dibujo se agranda lo justo. En el 3D, anillos sobre el eje que se angostan
  en el pellizco y se abren en tres lóbulos un poco torcidos; gira con el tabaco.


## Ronda 8: ventas pendientes de pago (4 de diciembre de 2026)

- **El estado de pago se calcula, no se guarda.** Pagada (verde), Pendiente de pago (ámbar), Pago parcial (ámbar,
  con lo que debe), Vencida (rojo) y Anulada (gris) salen de un solo lugar (`src/domain/estado-pago.ts`): el total, lo
  pagado (solo los pagos no anulados), el día de pago y si está anulada. El `status` guardado de la factura (pendiente,
  parcial, pagada) sigue igual que antes, para no romper el servidor ni lo ya guardado.
- **Vencida desde el día siguiente** al día de pago, en la hora de Miami: una venta que se deja pendiente hoy nunca
  sale vencida el mismo día, ni el día en que prometió pagar.
- **El día de pago que se propone:** si el local compra en firme con días de crédito, esos días; si no, los de Ajustes
  («Días para pagar una venta pendiente», 7 si no dice nada, de 1 a 120). Se puede cambiar al vender, desde hoy y hasta
  un año.
- **Las ventas de contado de antes que quedaron sin pagar (como la F-0053)** no se dan por pagadas. Eran ventas rápidas
  «a cuenta» a alguien sin días de crédito: vencían el mismo día y salían «Vencida» al siguiente. Ahora cuentan como
  Pendiente de pago hasta la fecha de la venta + 7 días, y Vencida después (`esContadoViejo` y `venceEl` en
  `src/domain/invoices.ts`). **No se reescribió ningún dato**: es solo cómo se lee esa fecha. Los 7 días son fijos (no
  los de Ajustes) para que esas ventas no cambien de estado si se cambia Ajustes.
- **Registrar pago:** un botón grande arriba del detalle de la venta, encima de «Pagos registrados». Monto (viene puesto
  lo que debe; menos es un abono, nunca más de lo que debe), cómo pagó, el día (desde el día de la venta hasta hoy; un
  día anterior se guarda a mediodía de Miami) y una nota. Queda quién lo anotó y cuándo. La app solo anota: no cobra, no
  se conecta a bancos y no mueve dinero.
- **Un pago mal anotado se anula, no se borra:** queda en la lista tachado, con quién, cuándo y por qué (al menos 5
  letras). Deja de contar en lo pagado, la venta vuelve a deber ese monto y, si con eso deja de estar pagada, las
  comisiones «al cobrar» que se habían liberado (y no se pagaron) vuelven a quedar devengadas. Solo Administración
  (`payment.void`).
- **Quién registra pagos (`invoice.pay`):** Administración, de todas las ventas; un vendedor, solo de sus ventas (las
  que llevan su nombre de vendedor); el dueño de un local, nunca. Con el servidor, el vendedor lo puede hacer recién
  cuando se aplique la migración 9 (la app le pregunta al servidor con `tabaco_capacidades`).
- **«¿Cómo paga?» antes de confirmar** en la venta rápida, el pedido por teléfono y el pegado. «Pagado ahora»: cómo
  pagó (el pago queda anotado). «Pendiente de pago»: el día en que promete pagar, una nota corta y, si quiere, un abono
  («Pago parcial · debe X»). Al mostrador no se le deja pendiente. En los pedidos solo se pregunta si el cliente compra
  en firme (en consignación se cobra con la liquidación); la venta nace al entregar, y ahí queda anotado el pago o el
  abono si entrega Administración (si no, queda pendiente con una nota, ver `PENDIENTES.md`).
- **Dónde arranca la pregunta:** en la venta rápida, en «Pagado ahora» (se cobra en el momento); en un pedido por
  teléfono o pegado, en «Pendiente de pago» con el día de crédito del local (o el de Ajustes). Así, si nadie toca la
  pregunta, un pedido a crédito nunca queda pagado por descuido; anotar «Pagado ahora» es siempre una decisión.
- **El PDF y el recibo** dicen «PAGADA · método», «Pago parcial: pagó X, debe Y · paga el Z», «Pendiente de pago: debe
  Y · paga el Z» o «VENCIDA el X: debe Y», con una fila de saldo en los totales.
- **Lo que se debe, en «Ventas del almacén»:** filtro «Estado de pago» (con «Debe algo») y lo que hay por cobrar de lo
  filtrado; pestaña «Por cobrar» con cliente, venta, fecha, saldo y días, de la más vieja a la más nueva, el total, lo
  vencido y lo de cada cliente (tocar un cliente filtra; tocar una venta la abre), y «Exportar CSV/PDF». Incluye las
  ventas rápidas y los pedidos entregados en firme que deben. En «Clientes», cada tarjeta dice lo que debe y lo vencido.
- **Las otras pantallas usan el mismo día de pago** (Cobros, la cuenta del local, Contabilidad, Inicio del local y el
  buscador de códigos): una sola regla (`venceEl`, `isInvoiceOverdue`).
- **Servidor (`tabaco_9_pagos_de_vendedor.sql`, aplicada el 9/12):** un vendedor puede guardar un pago NUEVO de una venta
  suya, a su nombre, por más de 0 y sin pasar de lo que se debe; no puede cambiar, borrar ni anular un pago, ni anotar
  pagos de la venta rápida, de liquidaciones o de otro vendedor. Puede guardar su factura cambiando solo lo pagado, y el
  servidor no le cree el número: al final de la tanda lo vuelve a sacar de los pagos que cuentan. La revisión de la
  ronda de vendedores queda tal cual (renombrada `revisar_vendedor_r5`); la nueva mira primero los pagos. Probada en el
  Postgres local (18 comprobaciones), también corriéndola dos veces.

## Ronda 9: tiendas de otras ciudades y estados (4 de diciembre de 2026)

- **Estado y código postal son campos nuevos de la tienda (`state`, `zip`), opcionales.** Una tienda vieja no los
  tiene y no se le ponen: su estado se lee del final de la ciudad («Hialeah, FL» → FL), o del mercado (Houston → TX),
  o es Florida. Solo se guardan cuando alguien elige el estado al registrar o al editar (`estadoDelLocal` en
  `src/domain/lugares.ts`).
- **Una ciudad que no se tocó queda exactamente como estaba** al guardar («Doral, FL» sigue «Doral, FL», sin estado
  nuevo). Si se escribe otra, se recorta, se arregla la mayúscula y se compara con las de ese estado: si ya hay una
  igual con otra mayúscula, otros espacios o sin tilde, se guarda la que ya estaba. Las palabras con mayúsculas
  mezcladas («McAllen», «DeLand») se respetan; «de, del, la, by, the, of…» van en minúscula salvo al principio. Si en la
  ciudad se escribe «Newark, NJ», se separa en ciudad y estado; si choca con el estado elegido, se pide dejar uno.
- **El estado: los 50 y DC**, con buscador por código y por nombre (sin tildes ni mayúsculas), Florida primero. En una
  tienda nueva arranca en el estado de su mercado (Miami → Florida, Houston → Texas) y lo sigue mientras no se elija otro.
  Se eligió una hoja con buscador y no un desplegable de 51 opciones porque en el teléfono se busca más rápido
  escribiendo «nj».
- **Código postal: 5 dígitos, opcional y sin revisar contra el estado** (como se pidió). El buscador de direcciones lo
  llena si lo encuentra.
- **Sin zona asignada.** La zona ya no es obligatoria: una ciudad o un estado nuevo entra sin zona, con un aviso en
  ámbar en el formulario y una etiqueta «Sin zona asignada» en Locales. Sin zona, la tienda no sigue al responsable de
  ninguna zona: el vendedor es quien la registra (si es vendedor) o el que elige Administración (obligatorio). Si
  después se crea la zona, se le pone editando la tienda.
- **El punto en el mapa.** Con zona, la regla de siempre: dentro del área del mercado de esa zona (si no, el error
  sugiere «Sin zona asignada»). Sin zona: basta con que esté en EE. UU. (los 48 de abajo, Alaska y Hawái). Si el
  estado elegido no es el del mercado, el mapa se abre centrado en ese estado (centro aproximado).
- **El mercado de una tienda de otro estado:** el que se elija en el formulario, o el primero (Miami). No se creó un
  mercado «New Jersey» por nuestra cuenta: es una decisión del negocio (ver `PENDIENTES.md`).
- **Quién emite el permiso de tabaco:** antes una lista fija (Florida DBPR, Texas Comptroller). Ahora se escribe, con
  esas dos de sugerencia; Florida pone «Florida DBPR» y Texas «Texas Comptroller» si no se escribe nada; **en otro
  estado no se inventa**: queda vacío y la ficha dice «emisor sin anotar».
- **Impuesto:** sigue siendo uno solo (Listas de precios → «Impuesto de venta (%)», el de Florida). No se inventaron tasas de otros
  estados: una venta a New Jersey se calcula con el mismo % (ver `PENDIENTES.md`).
- **Cómo se muestra el lugar:** «Ciudad, ST 12345» en la factura y su PDF, el detalle del local, recorridos, repartos,
  consignación y lo que se manda a Google Maps; en listas y tarjetas, Florida sin «FL» («West Palm Beach») y los demás
  con su estado («Newark, NJ»). El contrato usa la dirección tal como se guardó: una tienda vieja sale igual que antes.
- **Filtros por lugar:** en Locales (estado y ciudad), en Ventas del almacén («Más filtros») y en Por cobrar. La ciudad
  se filtra dentro de su estado (Newark de NJ no es Newark de DE). **El lugar es el del cliente hoy**: si una tienda
  cambia de ciudad, sus ventas y lo que debe salen con la ciudad nueva. Las personas y el mostrador no tienen lugar.
- **Cobros, Reportes y Contabilidad no tienen filtro por ciudad** (tampoco lo tenían por zona). No se agregó: los
  pedidos de la ronda eran listas, Ventas del almacén y Por cobrar.
- **Sin migración en el servidor:** estado y código postal van dentro del registro de la tienda, y las reglas del
  vendedor revisan el vendedor y el tipo de cliente, no la ciudad ni la zona. Un vendedor puede registrar una tienda
  sin zona a su nombre.
- **Arreglo (9 de diciembre de 2026): ciudades viejas con el código postal pegado.** Los locales de Houston se cargaron
  antes de la Ronda 9 con la ciudad como «Spring, TX 77373» (sin estado ni código postal aparte). La Ronda 9 solo
  reconocía «Ciudad, ST» al final, así que esas direcciones salían «…, Spring, TX 77373, TX» en la factura y su PDF, el
  detalle del local, recorridos y lo que se manda a Google Maps, y el filtro de ciudad mostraba un «Houston» por cada
  código postal. Ahora «Ciudad, ST 12345» (y ZIP+4) también se separa: sale «Spring, TX 77373», en listas «Spring, TX»,
  y Houston es una sola ciudad en los filtros. **Lo guardado no se toca** (no hay migración; el contrato sigue usando la
  dirección tal como se guardó). Si al editar se escribe «spring, tx 77373» en la ciudad, se guardan ciudad, estado y
  código postal por separado; un código postal escrito en su campo manda.

## Mapa compartido (9 de diciembre de 2026)

- **Un link de la app, no un archivo ni una página aparte.** Una página suelta no carga el mapa con calles y queda
  vieja el mismo día; un PDF o una imagen no se pueden retirar. El link muestra lo de hoy, vence, se anula y cuenta
  cuántas veces se abrió.
- **Qué ve quien lo abre lo decide el servidor**, no la página: nombre, tipo, dirección, punto y zona de los locales
  por visitar (prospecto, no persona ni mostrador, con punto en el mapa, sin visita o con «no estaba el encargado»).
  Aunque alguien cambie la página, no puede pedir más.
- **El código:** 24 bytes al azar (48 letras), guardado como huella (como las invitaciones) y mostrado una sola vez. Va
  después del `#` del link, que el navegador no manda al servidor de la página ni a Google Maps al tocar un enlace.
- **Vale 30 días si no se elige otra cosa**, como mucho un año; anular es inmediato. Cada vez que se abre (también al
  recargar) suma una vista: es una pista de si lo están usando, no una auditoría.
- **El orden es el de Recorridos desde el centro del mercado** (quien lo abre no está en la app para usar «desde donde
  estoy»). Las zonas, primero las de más paradas.
- **El mercado de un local:** el suyo si lo tiene; si no, el de su zona; si no, el primero (como en el resto de la
  app). Solo salen las zonas de ese mercado; un local cuya zona es de otro mercado sale en «Sin zona».
- **Solo Administración** crea, ve y anula links, y solo con el servidor (sin servidor no hay a dónde apuntar el link).

## Ronda 11 · El envío de la fábrica (10 de diciembre de 2026)

- **La hoja de la fábrica se lee como viene**, no se le pide a la fábrica que cambie su Excel: título, fecha, resumen
  por cliente, un bloque por cliente con sus encabezados y su «TOTAL». La app la rearma y lo dice («la ordené…»). Una
  hoja normal (encabezados en la primera fila) pasa igual que antes.
- **Lo que dice el resumen se compara, no se cree**: «Leí N bultos · M mazos · T tabacos» contra «La hoja dice…», en
  total y por cliente. Si no cuadra, se avisa y se puede guardar igual (la lista manda; la diferencia se ve al recibir).
- **Una línea con varias capas nunca se elige sola** («HAB, CON, MAD»): hay que elegir el producto. Box press (BXP) se
  busca entre los productos prensados si los hay.
- **«Para» es del bulto**, no de la importación: una importación puede traer bultos de varios clientes, y se eligen al
  cargar los que entran en esta.
- **Un mazo que llegó en otro bulto se anota en el bulto donde vino** («Vino otro»), al costo promedio de ese producto
  en el envío, y no en el bulto de la lista. Las diferencias juntan por producto lo que faltó en un bulto y sobró en
  otro: eso «llegó en otro bulto» y no se reclama. Así la recepción refleja lo que hay de verdad en cada bulto.
- **La fábrica escribe por un enlace, no con una cuenta.** Una cuenta pediría un rol nuevo en el servidor (traer,
  aplicar, permisos) y una contraseña para alguien que lo usa una vez por envío. El enlace es por importación, vence y
  se anula, como el mapa compartido. Lo que escribe la fábrica queda aparte y **no toca la importación** hasta que
  Administración lo revisa con el mismo importador del Excel (reconocer cada producto) y lo guarda.
- **La fábrica escribe como en su Excel** (nombre, medida, capa, mazos, tabacos, para): no ve el catálogo, ni precios,
  ni costos. Reconocer el producto es trabajo de Miami, que conoce el catálogo.
- **Hasta que Miami empieza a confirmar bultos, la fábrica puede corregir**; después ya no (la lista es la base del
  conteo). Si hace falta un cambio después, lo hace Miami en «Cambiar la lista» antes de confirmar.
- **Lo escrito se guarda en el teléfono de la fábrica** hasta que toca «Guardar», para no perderlo si se va la señal.
  Al volver a abrir el link, sigue lo último (lo del teléfono si es más nuevo que lo guardado).

## Ronda 12 · La cuenta de la fábrica (10 de diciembre de 2026)

- **La fábrica también entra con cuenta** (pedido de Juan: «un usuario con contraseña y todo para la gente de
  Nicaragua»). Cambia lo decidido en la Ronda 11: el enlace sigue, pero lo normal es la cuenta, que sirve para todos
  los envíos sin mandar un link por cada uno.
- **Un rol nuevo, «fabrica», que no baja nada del programa.** `tabaco_traer` y `tabaco_aplicar` ya solo dejaban pasar
  a Administración, Dirección y vendedores, y el depósito de archivos a Administración y vendedores: la fábrica no
  llega a ninguno. Tiene tres funciones propias (sus envíos, ver uno, guardar su lista) y escribe en la misma tabla
  que el enlace, así que Miami la carga igual y ve quién la llenó.
- **Atada a un proveedor**, para que una fábrica no vea los envíos de otra (ni su nombre). Se guarda en la columna
  `usuario_app` de la cuenta, que en los otros roles es el usuario de la app; así no hubo que tocar las funciones de
  aceptar la invitación, que crean el usuario en `auth.users`.
- **Ve lo justo para saber cuál envío es**: el código, el estado (en producción, en tránsito, en aduana) y la fecha
  estimada. Nada de productos, cantidades pedidas, costos, clientes ni proveedor.
- **En el teléfono de la fábrica no queda nada del programa**: al entrar no se conecta la sincronización; si el
  teléfono tenía datos de otra cuenta se borran antes (o no deja entrar si había cambios sin subir), y si abre una
  pantalla de las líneas vuelve a sus envíos.

