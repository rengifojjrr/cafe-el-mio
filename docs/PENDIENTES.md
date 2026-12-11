# Pendientes (para decidir con el negocio)

Datos que faltan o que se pusieron de ejemplo. Nada de esto bloquea la demo.

## Nombres y marca

- **Nombre del ecosistema:** provisional «Grupo Miami · Tabaco & Café» (se edita en la portada).
- **Marca de tabaco:** provisional «GM Tabacos (marca provisional)» con series Biscayne, Everglades, Tamiami, Coral y
  Brickell. Los 12 tabacos son inventados.
- **Razón social** de cada empresa (aparece en el contrato): hoy «GM Tabacos (razón social de ejemplo)» y «Café El Mío
  (razón social pendiente)».
- **Matcha:** origen por confirmar (la ficha de la tienda no lo dice).

## Dinero

- **Costos reales** de cada producto (hoy son de ejemplo y están marcados así).
- **Precio al local** de los 9 productos de El Mío (hoy es de ejemplo; el PVP sugerido es el precio público de la
  tienda).
- **Comisiones** de vendedores por producto (hoy 6–10 % o monto fijo, de ejemplo).
- **Frecuencia de liquidación y plazo de pago** (hoy tabaco cada 15 días con 10 de plazo; café cada 14 con 7).
- ¿La comisión se libera con pagos parciales en proporción o solo con la liquidación pagada completa? (hoy: completa).

## Legal

- **Abogado para el contrato** de consignación de cada línea (las plantillas son de ejemplo).
- **Tabaco:** confirmar con el abogado los permisos que necesita **el distribuidor** (no solo el local) para vender
  tabaco a comercios en Florida, los impuestos que aplican y si la consignación de productos de tabaco tiene alguna
  restricción. La app solo exige el permiso del local y la regla de 21+.
- Política de firma electrónica (hoy: firma de demostración con consentimiento escrito en el contrato).
- **Firma con valor legal.** Hoy la imagen del trazo se pega en el PDF: no hay certificado, ni sello de tiempo, ni
  prueba de que el PDF no se cambió después. Para locales reales hace falta un servicio de firma (por ejemplo
  Dropbox Sign o DocuSign) o, como mínimo, guardar en el servidor el PDF firmado con su huella (hash).

## Producto

- **Servidor (Supabase), fase 2:** que entren los vendedores y los locales, cada uno con lo suyo y sin costos
  (`SUPABASE.md`). Hasta entonces, el contrato que se firma en el teléfono del vendedor no llega al servidor.
- **Mudanza al proyecto propio** cuando el cliente pague (`MUDANZA.md`). Hasta entonces: plan gratis, con las copias
  automáticas del propio programa (una cada madrugada, 30 días, en el mismo proyecto: cubren errores, no la pérdida
  del proyecto; conviene una copia al mes en el teléfono) y el proyecto se pausa si pasa una semana sin uso.
- **Recuperar la contraseña por correo:** hoy se hace con otra invitación. Con el proyecto propio se puede activar la
  recuperación por correo con su propio remitente.
- Lista real de vendedores, zonas y locales; fotos reales de los tabacos.
- Dominio propio (hoy GitHub Pages).

## Para comprobar en el teléfono (no se pudo desde el contenedor)

- Abrir el link publicado, instalarlo y recorrerlo: desde aquí la red no deja abrir `rengifojjrr.github.io`. La
  compilación publicada es la misma que pasó todas las pruebas contra `vite preview`.
- Que las teselas del mapa carguen bien con datos móviles. (5/11: CARTO empezó a pedir clave y se veía «API KEY
  REQUIRED»; el mapa usa ahora OpenStreetMap, sin clave, oscurecido con un filtro en modo oscuro.)
- La búsqueda de direcciones (Nominatim) en el teléfono; si no encuentra, se toca el mapa.
- Subir un PDF desde el teléfono (Archivos, Drive o iCloud) y ubicar las firmas con el dedo.
- Ver un contrato en PDF sin conexión: hace falta haber abierto uno antes con conexión (el motor de pdf.js se
  descarga la primera vez).

## Ronda 3 (lo que quedó y por qué)

### Datos reales sin servidor
- **Resuelto en parte (9/11):** Administración y Dirección ya comparten los datos por el servidor. Los vendedores y los
  locales todavía no (fase 2).
- **Riesgo de perder datos:** Safari puede borrar los datos de un sitio que no se abre en 7 días si no está instalado
  en la pantalla de inicio; Chrome suele negar el almacenamiento persistente hasta instalar la app. Por eso el aviso de
  copia a los 7 días. La copia JSON lleva datos reales de la empresa: guardarla en un lugar privado.
- **Contraseñas (resuelto 9/11):** con datos reales se entra con correo y contraseña. Los datos siguen guardados en
  cada teléfono donde se entró (para funcionar sin señal): un teléfono perdido con la sesión abierta los muestra.
  Quitarle el acceso a esa cuenta corta la sincronización, no lo que ya estaba en el teléfono.
- **Banco y tienda en línea:** conectar el banco a la contabilidad necesita servidor, seguridad y el permiso del
  banco; la tienda al público necesita la licencia federal, control de edad (21+) y pagos. Quedan para después del
  servidor.

### Importar desde Odoo
- Probado con la exportación corta real de la empresa (fuera del repositorio): 79 filas, 0 errores, 51 familias.
  **No trae precios ni costos**: quedan a $25 por mazo (premium a $40) y costo 0 «de ejemplo» hasta cargarlos.
- **Confirmar con el equipo:** que las cantidades de Odoo son mazos (no cajas) y en qué unidad cuentan los paquetes
  premium (5 Pack, 10 Pack, Box). Hoy: mazos, y cada paquete o caja premium como una unidad.
- Los premium importados toman el stock bajo por defecto (60) y casi todos salen «Stock bajo»; a lo importado le
  pueden faltar campos (vitola en premium) que el formulario pide al editar.
- Los 10 000 códigos «hechos a mano»: la app identifica por variante (código de barras o SKU) y, si se quiere, por
  caja (trazabilidad). Un código distinto por cada mazo no está.

### Escáner, etiquetas y recepción
- Probado con la cámara falsa de Chrome y con fotos; **falta probarlo en un iPhone y un Android reales** (y la
  linterna). Las etiquetas no se imprimieron todavía en hojas Avery 5160 ni en una térmica real.
- La lista de empaque en Excel se probó con CSV; las reglas para reconocer productos («52 torpedo maduro») necesitan un
  archivo real de la fábrica. Un contenedor de 147 bultos dibuja todas las filas a la vez.
- El borrador de «Contar» vive solo en ese navegador.
- El lector de mano (USB o Bluetooth) se probó simulando sus teclas: se reconoce una lectura cuando entre tecla y
  tecla pasan menos de 60 ms. Falta probar un lector real; uno Bluetooth lento puede necesitar más margen.

### Venta en firme
- No hay devoluciones ni notas de crédito de una factura, ni anular facturas, ni límite de crédito o bloqueo de un
  local con facturas vencidas.
- La factura es de demostración (no es una factura fiscal). Compartir por WhatsApp sin poder adjuntar manda solo el
  texto: el PDF se adjunta a mano.
- «Pegar pedido» no entiende «2 cajas y 5 mazos de toro» en una línea, puede leer un precio («a $25») como cantidad y
  no entiende decimales con coma en las medidas. Más adelante, el bot de WhatsApp con notas de voz y fotos de la lista.
- **Impuestos:** confirmar con la contadora la regla del certificado de reventa y los impuestos al tabaco que paga el
  distribuidor (Florida y Texas).

### Red
- Houston no tiene almacén propio: sus entregas no entran en repartos. Hace falta un punto de salida en Houston.
- La comisión progresiva no recalcula lo ya devengado en el mes cuando se sube de escalón; en los repartos un mazo
  cuenta como una unidad para repartir el costo.
- La lista de locales no filtra por mercado; los avisos de documentos por vencer se crean al abrir el inicio de
  Administración (no hay un proceso en segundo plano).

### Diseño
- Las webs de referencia (Plasencia y CAO) no se pudieron abrir desde el entorno donde se construyó (la red las
  bloquea): la ficha sigue lo que el equipo dijo que le gustó, sin copiar textos, imágenes ni marcas.

## Sin datos de ejemplo (6 de noviembre de 2026)

- **La ubicación del almacén** quedó en el punto de partida (Doral) y no hay pantalla para cambiarla: el mapa y los km de
  los repartos salen de ahí. Hace falta «Dirección del almacén» en Ajustes, con la misma búsqueda que usa «Registrar
  tienda».
- **Los valores de partida de Ajustes** son números para empezar, no de la empresa: comisión progresiva de Tabaco
  (7 %, 8 % y 10 % con tope de 10 %), costo por km de los repartos ($0.65 Tabaco, $0.60 Café), frecuencia de
  liquidación y la plantilla del contrato (que sigue diciendo que la revisa un abogado antes de usarla).
- **El importador de Odoo todavía inventa precios** cuando el archivo no los trae ($25 por mazo, $40 premium, costo 0
  provisional). Es el mismo tipo de número que se acaba de quitar. Lo coherente: que entren sin precio y desactivados,
  como los cafés de El Mío. Queda para decidir con el equipo.
- **Vendedores y locales no tienen nada que ver** hasta que Administración los cree, y todavía no entran desde sus
  teléfonos (fase 2 del servidor, `SUPABASE.md`).
- Quien escriba la marca `pruebas:datos-de-ejemplo` en su navegador ve la demo, pero solo en líneas que no son reales:
  no puede tapar ni borrar datos de la empresa.

## Tabaco y Café separados (9 de noviembre de 2026)

- **El link de Tabaco sigue dentro del sitio de Café El Mío** (`rengifojjrr.github.io/cafe-el-mio/gestion/`). Para que
  estén separados de verdad, Tabaco debería tener su propio repositorio y su propio link (y más adelante su dominio).
  Crear el repositorio lo hace el dueño de la cuenta de GitHub; mudarlo cambia el link y quien lo instaló lo instala de
  nuevo.
- **El café está en espera**, no borrado: para activarlo hace falta su link, su compilación y correr sus pruebas
  (`CAFE-EN-ESPERA.md`). Lo correcto es activarlo ya con el servidor, cada programa con su proyecto.
- Si en algún navegador quedaron bases viejas con datos reales (`eco-tabaco` o `eco-cafe`), no se ven en el programa:
  recuperarlas es trabajo de un técnico (exportarlas desde las herramientas del navegador).

## Con el servidor (9 de noviembre de 2026)

- **Probar con dos teléfonos de verdad**: entrar, cargar en uno y ver en el otro, sin señal y de vuelta. Está probado
  con un servidor de mentira con las mismas reglas y con pruebas SQL en el de verdad, no en dos teléfonos.
- **Dominio propio:** las páginas de `rengifojjrr.github.io` comparten el almacenamiento del navegador, también la
  sesión guardada del programa. Con un dominio propio solo el programa la ve.
- **La copia semanal sigue siendo a mano** mientras el servidor esté en el plan gratis.
- **Fotos de un tipo raro** (por ejemplo HEIC de un iPhone si no se convirtió) no suben al depósito: quedan anotadas
  como rechazadas en ese teléfono. La app convierte las fotos a WebP al cargarlas; los PDF suben tal cual (hasta 10 MB).

## Ronda 5: colita del Behike y cuatro capas (13 de noviembre de 2026)

- **Color de Doble Capa:** se dibuja con el tono de Maduro (la silueta, el punto de color y el 3D). Que el cliente
  confirme el color; cambiarlo es una línea (`CAPAS_OFRECIDAS` en `app-gestion/src/domain/products.ts`).
- **«Doble» o «double» delante de una vitola no es la capa:** «Doble Corona», «Double Toro», «Doble Robusto»… siguen
  siendo la vitola. Solo «doble capa», «double wrapper» y «doble» o «double» sueltos son Doble Capa (al pegar un
  pedido, en la recepción y al importar). Si en sus archivos la escriben de otra forma (por ejemplo «DC»), hay que
  agregarla.
- **La cabeza se guarda con los atributos del producto** (`cabeza`: vacío es automática, o `redonda`, `colita`,
  `punta`), como la capa o la vitola. El servidor guarda esos atributos tal cual: no hubo que cambiarlo ni agregarle
  una columna.
- **Los productos con una capa que ya no se ofrece no se tocaron** (Natural, Corojo, Criollo, Sumatra, Rosado, Oscuro,
  Candela). Si el cliente quiere pasarlos a una de las cuatro, se hace desde «Editar» en cada uno, o se decide una
  equivalencia y se aplica de una vez.
- **Salomón ahora se dibuja en punta también en la silueta** (antes solo en comparar y en el 3D): es la misma regla para
  todos los dibujos.

## Equipo: vendedores y zonas (16 de noviembre de 2026)

- ~~Los vendedores todavía no entran con su cuenta (parte 2)~~: ya entran (19 de noviembre, ver «Vendedores con cuenta»).
- **Las zonas cargadas de Houston no tienen responsable todavía**: sus locales están con el vendedor de relleno que se
  creó para cargarlos. Al dar cada zona a un vendedor de verdad, sus locales pasan a él.
- **Zona sin responsable:** sus locales se quedan con quien los tenía. Si conviene que pasen a «sin vendedor», hay que
  decidirlo (hoy todo local tiene un vendedor, porque de eso dependen comisiones y avisos).

## Comisión por diferencia (18 de noviembre de 2026)

- **Los precios de cada local** los pone Administración o, con su cuenta (desde el 19 de noviembre), el vendedor de ese
  local: ve y cambia solo los de sus locales, y el servidor no acepta uno menor que el base.
- **Contadora:** cómo se declara lo que se le paga al vendedor (la diferencia es su comisión) y si algún impuesto del
  tabaco se calcula sobre el precio de venta al local: con la diferencia, ese precio es más alto que el base.
- **Contrato firmado y precios nuevos:** hoy la app avisa que hay que preparar una nueva versión, pero deja entregar a
  los precios nuevos sin ella. Si el abogado prefiere que no se entregue hasta firmar, se cambia.
- **Locales en firme con lista de precios:** con la diferencia, si la lista del local le da un precio mayor que el
  base, el vendedor gana esa diferencia aunque la lista la puso Administración (la regla es «lo que se cobra por
  encima del base»). Si la empresa quiere quedarse con lo que la lista pone encima del base, hay que decidirlo.
- **Un solo precio base por producto** para Miami y Houston. Si Houston necesita otro base, hay que agregarlo.
- **Los vendedores que ya existían siguen con su comisión de antes.** Para pasarlos a la diferencia: Usuarios →
  el vendedor → «Comisión».
- **Precio por caja y por volumen:** con precio propio, la caja es unidad × unidades por caja; no hay descuento por
  caja ni por volumen encima del precio del vendedor.

## Ronda 6: personas, almacén y precio por medida (19 de noviembre de 2026)

- **Abogado y contadora, antes de vender al público**: vender tabaco a personas en el almacén suele pedir una licencia
  de venta al por menor además de la de mayorista. Además, a consumidores se les cobra impuesto de venta: en Ajustes
  está vacío, así que la app no lo cobra. Confirmar la tasa y si aplica.
- **La edad la comprueba la persona que vende**: la app solo anota que se comprobó.
- **Precio a personas**: hoy pagan como un local sin lista. Si a las personas se les vende a otro precio (por ejemplo,
  al PVP), se crea una lista para ellas.
- **Pedidos a personas no van en Repartos**: no tienen dirección. Si se les lleva a domicilio, hace falta anotar la
  dirección en la persona.
- **La regla de precio quedó puesta en sus datos** (Ajustes → «Precio por mazo») con los precios que mandó el mayorista.
  Los productos ya guardados no se tocaron: para pasarlos a la regla, «Aplicar a los productos de mazo».
- **Precio por caja**: la regla da el precio por mazo; la caja sigue siendo mazo × mazos por caja, o su precio por caja
  si lo tiene.
- **Los nombres y teléfonos de las personas** son datos personales: viven en el servidor privado y los vendedores no los
  ven.

## Vendedores con cuenta (19 de noviembre de 2026)

- **Antes de invitar a un vendedor de verdad, dale sus zonas** (Usuarios → el vendedor → zonas, o Equipo → por zona).
  Los locales de Houston están con el vendedor de relleno que se creó para cargarlos: un vendedor sin locales entra y
  no ve ninguno.
- **El servidor no recalcula el monto de las comisiones**: las calcula el teléfono de quien vende. Administración ve
  «Comisiones por revisar» (y la lista al pagar) con las que no cuadran con su venta o con las reglas posibles. Si se
  quiere que el servidor las calcule, hay que llevar el motor de comisiones (escalones del mes y diferencia) a SQL.
- **Lo que un vendedor reporta (cantidades y precios de lo vendido) sale de su teléfono.** El servidor no deja que lo
  ponga en un local ajeno ni que cambie lo preparado, pagos o condiciones, pero no rehace las cuentas de la
  consignación. El control es la liquidación del local (si se le cobra de más, reclama) y que cada registro guarda en
  el servidor quién lo escribió.
- **Stock disponible en el teléfono del vendedor:** ve cuánto hay en el almacén, pero no las entregas ya preparadas para
  locales de otros vendedores, así que puede pedir más de lo que de verdad queda libre. Administración, al preparar, ve
  lo real y no deja preparar más de lo que hay. Y si dos vendedores reciben sin señal entregas que salen del mismo
  lote, cada teléfono elige el lote con lo que sabe: ese lote puede quedar en negativo (el total cuadra) hasta que
  Administración lo ajuste en el almacén. El servidor no revisa saldos.
- **El vendedor no recibe las llegadas de importación ni las listas de precios** (son de Administración). En venta en
  firme no le hacen falta: el precio de cada línea queda fijado al preparar la entrega.
- **Personas y almacén (mostrador) siguen siendo solo de Administración**: un vendedor no vende a una persona ni en el
  mostrador (el servidor no lo acepta). Si un vendedor tiene que vender a personas, hay que decidir cómo (y quién
  comprueba la edad).
- **Un vendedor sabe cuántos locales hay en total** (le llegan como borrados, sin nombre ni datos, para que su teléfono
  borre uno que deja de ser suyo). Se puede afinar mandándolos solo a quien los tuvo alguna vez.
- **Locales con su cuenta (fase 3)**: todavía no. La invitación de un local no se muestra.
- **Un teléfono que ya usó otra cuenta**: al entrar alguien distinto, la app borra los datos de la cuenta anterior
  del teléfono y baja los suyos. Si quedaban cambios sin subir, no deja entrar hasta que esa persona entre, espere
  «Al día» y cierre su sesión.
- **Probarlo con un teléfono de vendedor de verdad**: está probado con un servidor de mentira con las mismas reglas,
  en el navegador y con 36 comprobaciones SQL en el servidor de verdad, no con dos teléfonos.

## Ronda 7: ventas del almacén y colita (3 de diciembre de 2026)

- **Descuento a mano en la venta rápida: no existe.** El registro muestra el descuento por volumen («desde N cajas»),
  que es el único que aplica la app. Si en el mostrador se hacen rebajas a mano, hay que decidir cómo (por línea o al
  total, si hace falta un permiso, si puede quedar por debajo del precio base) antes de agregarlo.
- **Las ventas de antes de esta ronda no anotaban el descuento**: salen con descuento 0 aunque hayan tenido precio por
  volumen.
- **Anular solo las ventas del almacén.** Una factura de una entrega en firme se corrige con una devolución, como hasta
  ahora. Si se quiere anular también esas, hay que decidir qué pasa con la entrega firmada y con la comisión.
- **El dinero de una venta anulada**: la app anota que se devolvió todo lo cobrado. Si se devolvió solo una parte o se
  dejó a favor del cliente, hoy no se puede anotar así.
- **Un local con cuenta no recibe aviso cuando se le anula una venta**: la ve marcada como anulada en sus cuentas.
- **«El dueño»**: se entendió como Administración (la cuenta del dueño). Dirección (los socios) la ve en solo mirar con
  «Ver como…» → Administración; si los socios necesitan verla directo en su pantalla, se agrega.
- **La colita**: está hecha con la descripción y el dibujo que mandó el mayorista; conviene que la vea en el teléfono
  (Catálogo → un Behike) y diga si el penacho debe ser más corto, más abierto o de dos puntas en vez de tres: son
  números en `src/domain/cabeza.ts`.


## Dejar Odoo (4 de diciembre de 2026)

La empresa deja Odoo: el sitio web ya no tiene conector (ni precios, ni pagos, ni CRM, ni portal de clientes).
Lo que sigue dependiendo de Odoo **fuera del código** y hay que resolver antes de darlo de baja:

- **El dominio.** Si `tobacconationalcompany.com` todavía apunta a la tienda de Odoo, dar de baja Odoo apaga la
  web pública. Primero se apunta el dominio al sitio nuevo (Vercel); las direcciones viejas (`/es/shop/…`)
  ya redirigen sin Odoo.
- **Los datos que solo están en Odoo.** Por confirmar con el equipo qué se usa allí además del inventario y la
  tienda: clientes y sus contactos, pedidos o facturas abiertas, cuentas por cobrar, historial contable. Lo que no
  se exporte antes de la baja se pierde.
- **Clientes con usuario en el portal de Odoo.** Pierden su acceso y su historial de pedidos. En el sitio nuevo
  no hay cuentas: el pedido se consulta con referencia + correo.
- **El importador de la app** (Excel de Odoo) es la vía de salida de los productos. Si el archivo no trae precios,
  el formulario **propone** $25 por mazo y $40 premium, con costo 0: se pueden cambiar, pero si nadie los mira
  entran así (ver «Sin datos de ejemplo»). Exportar desde Odoo **con** precio y costo evita el problema.

## Ronda 8: ventas pendientes de pago (4 de diciembre de 2026)

- **La migración `tabaco_9_pagos_de_vendedor.sql` se aplicó el 9 de diciembre de 2026.** Antes de eso,
  con el servidor, un vendedor **no ve** «Registrar pago» (la app le pregunta al servidor si ya lo acepta y, como no,
  no se lo ofrece). Administración registra pagos desde ya. La migración no toca datos: solo reglas.
- **Pedido con «Pagado ahora» que recibe un vendedor (o que el dueño firma en el teléfono del vendedor):** el pago no
  queda anotado solo; la factura nace «Pendiente de pago» con la nota «Pagó al pedir (P-…): falta que Administración
  anote el pago», y Administración lo registra con un toque (el monto ya viene puesto). Se eligió así porque el que
  recibe no es quien cobró. Si el vendedor de verdad recibe el dinero al entregar, hay que decidir si su teléfono lo
  anota (necesita la migración 9).
- **Abono de un pedido que se cancela antes de entregar:** el abono anotado al pedir no se convierte en pago en
  ninguna parte (la factura nunca nace). Si se devolvió o queda a favor del cliente, hoy no se puede anotar.
- **Entregas en firme «de contado» de antes:** la regla de la venta vieja (+7 días) solo se aplica a la venta rápida
  (como la F-0053). Una factura de entrega a un local de contado que quedó sin pagar sigue saliendo «Vencida» desde el
  día siguiente, como antes. Decidir si también se le dan 7 días.
- **Días para pagar por defecto:** 7 (Ajustes → «Días para pagar una venta pendiente»), salvo que el local en firme
  tenga días de crédito acordados: entonces esos. La venta rápida «a cuenta» a un local en consignación antes tomaba
  el plazo de las liquidaciones (10 días); ahora toma los 7. Confirmar.
- **Dónde arranca «¿Cómo paga?» en un pedido:** en «Pendiente de pago» (con los días de crédito del local o los de
  Ajustes). Al principio arrancaba en «Pagado ahora», y un pedido a un local a crédito quedaba pagado en efectivo al
  entregarse si nadie tocaba la pregunta. Se eligió lo conservador: anotar un pago siempre es una decisión. En la venta
  rápida sigue arrancando en «Pagado ahora». Confirmar.
- **Anular un pago lo hace solo Administración** (con el motivo). Un vendedor que se equivoca se lo pide a la oficina.
- **Nadie le avisa al cliente** que su venta está por vencer o vencida: la app no manda mensajes a los clientes.
  Sale en rojo en las listas, en «Por cobrar» y en la ficha del cliente.
- **Defecto que ya existía en el PDF de la factura:** la columna de precio corta el texto largo («$25.00 por mazo»
  sale «$25.00 por»). No es de esta ronda; queda para arreglar aparte (`src/lib/invoice-pdf.ts`, la columna `price`).
- **Riesgo que ya existía, ahora más a la vista:** el servidor deja que un vendedor guarde sus comisiones como
  «pagables» (lo hace la app cuando la venta queda pagada). Con la migración 9, lo pagado de la factura lo calcula el
  servidor con los pagos, pero el estado de la comisión sigue viniendo del teléfono. El control es el de siempre:
  «Comisiones por revisar» antes de pagarlas.

## Ronda 9: tiendas de otras ciudades y estados (4 de diciembre de 2026)

- **El contrato de consignación dice «otorgado por la autoridad de Florida que corresponda (DBPR)»**
  (`src/lines/contract-templates.ts`). Para una tienda de New Jersey eso es falso. No se cambió el texto legal sin
  abogado: hay que revisar la plantilla para tiendas fuera de Florida (o una plantilla por estado) **antes de firmar
  el contrato de la tienda de New Jersey**.
- **Impuesto de venta de otros estados:** hay un solo % (Listas de precios → «Impuesto de venta (%)») para todas las ventas en firme. No se
  inventaron tasas: una venta a New Jersey se calcula con el % de Florida. Lo decide la contadora (y si hace falta un %
  por estado).
- **Permiso de tabaco fuera de Florida y Texas:** la app no sabe quién lo emite en otro estado; se escribe a mano. Las
  reglas de cumplimiento (sin permiso vigente no se consigna, solo mayores de 21) son las mismas para todos los
  estados. Confirmar con el abogado lo que pide New Jersey.
- **La web vende solo a Florida** (`SHIP_ALLOWED_STATES=FL` en `sitio-web`). No se tocó: enviar tabaco a otro estado
  tiene reglas propias. Decisión del dueño y del abogado.
- **Mercado y repartos de una tienda de New Jersey:** entra en el mercado que se elija (Miami si no se cambia), así que
  los repartos y su costo se calculan desde el almacén de Miami, y el mapa de Miami no la muestra cerca. Si van a
  vender allá en serio, crear un mercado «New Jersey» (Ajustes → Mercados) con su zona y su vendedor, y pasarle la tienda.
- **Tiendas sin zona:** no siguen al responsable de una zona. Si se crea la zona después, hay que ponérsela a mano a
  cada tienda (editar). Locales las marca «Sin zona asignada».
- **Los centros de los estados en el mapa son aproximados** (sirven para abrir el mapa cerca, no para ubicar la
  tienda): el punto lo pone el buscador o un toque en el mapa.
- **Lo ya guardado no se reescribió:** las tiendas viejas siguen con «Doral, FL» en la ciudad y sin estado ni código
  postal. Si se quiere el código postal en sus facturas, se agrega editando cada una.
- **El aviso del certificado de reventa dice «En Florida, el Annual Resale Certificate»** también para otros estados.
  Se dejó (el certificado de otro estado tiene otro nombre); revisarlo con la contadora.
- **Para comprobar en el teléfono (no se pudo desde el contenedor):** el buscador de direcciones (OpenStreetMap) con
  «West Palm Beach» y «Newark, NJ» devuelve el estado y el código postal. En las pruebas se puso el punto tocando el
  mapa porque el contenedor no llega al buscador.

## Mapa compartido (9 de diciembre de 2026)

- **La migración `tabaco_10_mapa_compartido.sql` se aplicó el 9 de diciembre de 2026**: ya sale «Compartir mapa».
- **El link es la llave:** no pide contraseña. Quien lo tenga ve la lista de prospectos de ese mercado con su dirección
  (es información comercial). Mandarlo solo a quien deba verla, con el plazo más corto que sirva, y anularlo al
  terminar. Si se reenvía, el otro también lo ve (las vistas lo delatan, pero no dicen quién).
- **Direcciones de prospectos por confirmar en la visita:** varios locales cargados desde el mapa no traen el número de
  la calle. Algunos se completaron con listados públicos (sus notas lo dicen); muchos no aparecen en internet y pueden
  haber cerrado o cambiado de nombre. Al visitarlos, «Estaba cerrado o ya no existe» los saca del recorrido y del mapa.

## Ronda 11 · El envío de la fábrica (10 de diciembre de 2026)

- **La migración `tabaco_11_envio_de_la_fabrica.sql` se aplicó el 10 de diciembre de 2026**: ya sale «Enlace para la
  fábrica» en las importaciones que no se están recibiendo. Sin ella la app no ofrece
  «Enlace para la fábrica» (pregunta `tabaco_capacidades`); lo demás de la ronda (cargar la hoja de la fábrica, «Vino
  otro», «Este bulto no llegó», «llegaron en otro bulto») funciona sin servidor nuevo.
- **El link es la llave:** quien lo tenga puede escribir la lista de ese envío. Mandarlo solo a quien empaca, con el
  plazo más corto que sirva, y anularlo cuando el envío salga.
- **Probar con la hoja de verdad:** la primera lista real seguramente traerá productos que no reconoce (nombres en
  blanco, medidas escritas distinto, capas mezcladas). Elegirlos una vez en «Productos»; si un nombre de la fábrica
  se repite siempre, conviene que el producto del catálogo lo lleve en su nombre o atributos.

## Ronda 12 · La cuenta de la fábrica (10 de diciembre de 2026)

- **La migración `tabaco_12_cuenta_de_la_fabrica.sql` se aplicó el 10 de diciembre de 2026**: en Usuarios → Invitar
  ya sale «Fábrica (solo llena las listas de empaque)». Para dar de alta a la gente de Nicaragua: Invitar → «Entra
  como: Fábrica» → «¿De qué proveedor?» (el nombre tal como está en el campo Proveedor de las importaciones) → nombre y
  correo → mandar el link. Pone su contraseña y entra a «Envíos a Miami».
- **El proveedor tiene que estar escrito igual** en la importación y en la cuenta (mayúsculas y espacios dan igual).
  Si una importación nueva se carga con otro nombre de proveedor, esa fábrica no la ve. Si se elige «De todos los
  proveedores», la cuenta ve todas las importaciones abiertas (solo el código, el estado y la fecha estimada).
- **Una contraseña olvidada** se arregla como con los demás: invitarla otra vez con el mismo correo.
- **El enlace de la Ronda 11 sigue** para quien no quiera cuenta (un envío suelto, alguien de paso).


## Revisión de seguridad (11 de diciembre de 2026)

Todo el detalle en `docs/SEGURIDAD.md`. Lo que queda en manos de Juan (son cosas del proyecto compartido o de
secretos, que no se tocan desde aquí):

- **Vercel no publica la tienda desde el 10/12** (el «Ignored Build Step» no encuentra la versión anterior en su clon
  corto): la política de contenido y las rondas 11 y 12 no están en línea. El comando que lo arregla está en
  `docs/SEGURIDAD.md`, punto 1 de la lista de Juan.
- **Supabase → Authentication**: protección de contraseñas filtradas, límites de intentos de inicio de sesión y,
  si se quiere, CAPTCHA. Afecta también a las otras apps del proyecto.
- **Tema de ntfy para las alertas** (`update tabaco.alertas set ntfy_tema = '…';` en la consola SQL). Sin tema, las
  alertas quedan anotadas en `tabaco.auditoria` y no le llegan a nadie.
- **Copia cifrada fuera de Supabase** (los esquemas `tabaco` y `tabaco_web`, y las fotos cuando haya), con un
  simulacro de restauración anotado en `docs/SEGURIDAD.md`.
- **`git config core.hooksPath .githooks`** en su copia del repo.
- **Si se empieza a cobrar en línea**: agregar el dominio del proveedor a la política de contenido de la tienda
  (`sitio-web/src/middleware.ts`) y verificar la firma de su webhook antes de marcar un pedido como pagado.
