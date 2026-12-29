// Lo que sabe el asistente de la app: cada pantalla, qué se hace, cómo, cuándo y qué no tocar, por rol.
//
// Una sola fuente para dos usos: la app busca aquí cuando no hay señal o la IA no contesta, y al compilar se publica
// como `asistente.json` para que la función del servidor (tabaco-asistente) conteste con lo mismo que ve la gente. Al
// cambiar un botón o una pantalla se cambia aquí: una prueba comprueba que los nombres entre «» existen en la app.
// Aquí no va ningún dato de la empresa: ni clientes, ni precios, ni correos.

export type RolAyuda = 'admin' | 'direccion' | 'seller' | 'store' | 'fabrica';

export interface Ficha {
  id: string;
  roles: RolAyuda[];
  tema: string;
  /** La ruta del menú a la que lleva («» = Inicio); `null` si no es una pantalla del menú. */
  ir: string | null;
  texto: string;
  /** Con qué otras palabras lo pregunta la gente. Solo ayudan a encontrar la ficha: no se publican. */
  claves?: string;
}

const A: RolAyuda[] = ['admin', 'direccion'];
const V: RolAyuda[] = ['seller'];
const AV: RolAyuda[] = ['admin', 'direccion', 'seller'];
const TODOS: RolAyuda[] = ['admin', 'direccion', 'seller', 'store', 'fabrica'];

export const FICHAS: Ficha[] = [
  // ---------- Entrar, el servidor y las copias ----------
  {
    id: 'entrar', roles: TODOS, tema: 'Entrar, salir y contraseña olvidada', ir: null,
    claves: 'se me perdió el teléfono, me robaron el teléfono, teléfono nuevo, cambié de teléfono',
    texto: `En la portada, «Entrar» con tu correo y tu contraseña, una sola vez en cada teléfono o computadora: la sesión queda guardada. Para salir: toca el aviso del servidor (arriba) y «Cerrar sesión».
No hay registro libre: hace falta una invitación de Administración. El link sirve una sola vez y vence en unos días; al abrirlo pones tu contraseña (8 caracteres o más).
Si olvidaste la contraseña, no se recupera sola: Administración te invita otra vez y con el link nuevo pones otra. Si pierdes el teléfono, avísale: en Usuarios, «Quitar acceso» frena esa cuenta mientras tanto. No compartas tu contraseña ni publiques el link.`,
  },
  {
    id: 'instalar', roles: TODOS, tema: 'Instalar la app en el teléfono', ir: null,
    texto: `En Android (Chrome): en la portada, «Instalar en el teléfono». En iPhone, desde Safari: botón Compartir y «Agregar a pantalla de inicio».
En iPhone es importante instalarla: Safari borra los datos de un sitio que no se abre en 7 días. Lo que ya subió al servidor no se pierde; lo que estaba sin subir, sí.`,
  },
  {
    id: 'servidor', roles: ['admin', 'direccion', 'seller', 'store'], tema: 'Sin señal y cambios por subir (sincronizar)', ir: null,
    texto: `La app guarda primero en el teléfono y después sube al servidor: sin señal se puede seguir trabajando. El aviso de arriba dice cómo va: «Al día», «3 por subir», «Sin señal», «Vuelve a entrar» o «No se pudo sincronizar» (en el teléfono es solo un ícono: tócalo para leerlo). Al tocarlo salen «Sincronizar ahora» y «Cerrar sesión».
No cierres sesión ni borres los datos del navegador si dice «por subir»: espera a que diga «Al día».
Si dos personas cambian lo mismo, queda el último cambio que llega. Si dice que el servidor no aceptó un registro, corrígelo y guárdalo otra vez.`,
  },
  {
    id: 'primera-conexion', roles: ['admin'], tema: 'Primera vez en un teléfono: «Subir lo de este teléfono» o «Usar lo del servidor»', ir: null,
    texto: `Si el teléfono ya tenía datos y el servidor también, la app pregunta qué hacer. «Subir lo de este teléfono»: solo en el teléfono donde se cargó todo. «Usar lo del servidor»: en cualquier otro. Antes, toca «Descargar copia de este teléfono» por si acaso.`,
  },
  {
    id: 'copias', roles: ['admin'], tema: 'Copias de seguridad, importar una copia y empezar en blanco', ir: 'ajustes',
    texto: `El servidor copia todo solo, cada madrugada, y guarda 30 días. En el Centro de mando dice cuándo fue la última. «Bajar una copia» guarda además una en tu teléfono: hazlo una vez al mes y guárdala fuera del teléfono, en un lugar privado.
En Ajustes, en el cuadro de los datos de Tabaco, están exportar, importar y empezar en blanco.
NO TOCAR sin estar seguro: «Importar copia» reemplaza todo lo que hay, en el servidor y en los teléfonos de todos (sirve para recuperar, no para juntar lo de dos personas). «Empezar en blanco» borra todo lo cargado y pide escribir el nombre para confirmar.`,
  },
  {
    id: 'tema-avisos', roles: ['admin', 'direccion', 'seller', 'store'], tema: 'Modo claro u oscuro, campana de avisos y menú', ir: null,
    texto: `Modo claro u oscuro: el sol o la luna de arriba; en el teléfono, «Más» → «Modo claro» o «Modo oscuro». El signo de pregunta de arriba abre esta ayuda. La campana abre los Avisos (pedidos nuevos, entregas, pagos, llegadas y mensajes) y ahí está «Marcar todo como leído».
En la computadora el menú está a la izquierda. En el teléfono, abajo salen cuatro pantallas y «Más» abre el resto.`,
  },
  // ---------- Rutina ----------
  {
    id: 'rutina-admin', roles: A, tema: 'Qué se hace cada día, cada semana y cada mes (Administración)', ir: '',
    texto: `Cada día: Centro de mando → «Por hacer» (locales por aprobar, entregas por preparar, pagos vencidos, pedidos de la web); Entregas → «Por preparar»; Web, si hay pedidos nuevos; Mensajes.
Cada vez que alguien compra en el almacén: Venta rápida, en el momento.
Cada semana: Cobros → «Generar liquidaciones pendientes» y registrar lo que pagaron; Ventas del almacén → «Por cobrar»; productos con stock bajo en Almacén.
Cuando los locales ya pagaron: Comisiones → «Comisiones por revisar» y después «Pagar comisiones».
Cada mes: contar el almacén, el reporte para la contadora, Rentabilidad y bajar una copia.
Cuando llega una importación: Almacén → Importaciones → confirmar los bultos el mismo día.`,
  },
  {
    id: 'rutina-vendedor', roles: V, tema: 'Qué hace el vendedor cada día', ir: '',
    texto: `1. Abre «Hoy»: Pendientes (pedidos de tus locales por confirmar, permisos por vencer) y tu ruta.
2. En cada local activo: «Registrar visita» y cuenta lo que queda; lo que falta es lo vendido.
3. Si necesita más: «Pedir producto» desde su ficha. Administración lo prepara.
4. Al entregar: Entregas → «Recibir con firma»; firma el dueño o encargado, no tú.
5. Prospectos: Recorridos → «Anotar visita» en cada parada.
6. Al final del día, mira que arriba diga «Al día».`,
  },
  {
    id: 'flujo-consignacion', roles: AV, tema: 'El camino completo de un local en consignación', ir: 'locales',
    texto: `1. Se registra la tienda (queda como prospecto).
2. Se prepara el contrato y lo firman el encargado y el vendedor en el teléfono.
3. Administración toca «Aprobar local»: pasa a activo.
4. El vendedor pide producto para el local; Administración aprueba y prepara.
5. El encargado firma al recibir. Ahí baja el almacén y sube la consignación. La mercancía sigue siendo de la empresa.
6. En cada visita se cuenta: lo que falta es venta reportada.
7. Cada cierto número de días se liquida lo vendido (Cobros) y el local paga.
8. Cuando el local paga, la comisión del vendedor queda lista para pagar.`,
  },
  {
    id: 'flujo-firme', roles: AV, tema: 'El camino de un local que compra en firme (mayoreo) y la diferencia con consignación', ir: 'locales',
    texto: `Consignación: la mercancía es de la empresa hasta que se vende y el local paga lo vendido en cada liquidación. Compra en firme: el local compra, la mercancía pasa a ser suya y cada entrega trae su factura.
Se elige en la ficha del local, «Cómo compra el local». En firme no hay contrato de consignación: Administración toca «Aprobar para comprar en firme». Después: pedido → preparar → el dueño firma al recibir → sale la factura → se registra el pago en Cobros. Puede ser de contado o a crédito, con sus días.`,
  },
  // ---------- Inicio ----------
  {
    id: 'centro-mando', roles: A, tema: 'Centro de mando (Inicio de Administración)', ir: '',
    texto: `Es la portada de Administración: el mapa de los locales por estado (los que laten tienen un pedido pendiente; el tamaño es lo que venden), ventas y margen del mes, por cobrar, comisiones por pagar, inventario al costo y locales activos. «Por cobrar» suma lo liquidado en consignación y las facturas sin pagar: es el mismo número de Contabilidad.
«Lo que más se vende»: los tabacos más vendidos de los últimos 30 días dibujados a escala, con cuánto queda en el almacén y para cuántos días da a ese ritmo. En amarillo, los que dan para una semana o menos; la silueta vacía es uno que se acabó. Toca un tabaco para abrir su ficha.
«Por hacer» es la lista de lo que espera: locales firmados por aprobar, entregas por preparar, pagos vencidos y pedidos de la web. Toca una línea para ir a resolverla. También están la tarjeta de Recorridos y el aviso de la última copia.`,
  },
  {
    id: 'hoy-vendedor', roles: V, tema: 'Hoy (Inicio del vendedor)', ir: '',
    texto: `Arriba: «Registrar tienda», «Registrar visita» y «Pedir producto». Debajo: Pendientes (pedidos de tus locales; «Confirmar pedido» los pasa al almacén), «Tu ruta de hoy» en el mapa, tus comisiones y lo que pide atención, como un permiso vencido.
Con el permiso de tabaco vencido no se le puede consignar a ese local: pide el nuevo y anótalo en su ficha.`,
  },
  // ---------- Catálogo ----------
  {
    id: 'catalogo-buscar', roles: ['admin', 'direccion', 'seller', 'store'], tema: 'Catálogo: buscar, filtrar, comparar y ver en 3D', ir: 'catalogo',
    texto: `Busca por nombre, medida, capa o código («toro», «maduro», «6x52»). Los filtros rápidos son de un toque y «Más filtros» abre el resto. Los tabacos salen por familia, con sus capas.
La ficha dice cuánto hay en el almacén, cuándo llega más y los precios que te tocan ver. «Comparar» pone de 2 a 4 tamaños de pie, a la misma escala. «Ver en 3D» gira el tabaco.
Si un producto no aparece, puede estar desactivado o sin precio base: solo Administración lo activa.`,
  },
  {
    id: 'producto-nuevo', roles: A, tema: 'Crear, editar, desactivar o borrar un producto', ir: 'catalogo',
    texto: `Catálogo → «Nuevo producto». Elige «De mazo» (sin marca) o «Premium», la vitola, la medida y la capa: el nombre se arma solo. Pon cómo se cuenta (mazo, tabaco, caja), el precio base, el PVP sugerido, el costo y el aviso de stock bajo. «Crear producto».
Para otra capa o medida de la misma familia: abre la ficha y toca «Otra variante».
Para cambiarlo: ficha → «Editar». Para que no lo vean vendedores ni locales: «Desactivar». Un producto no se borra ni se elimina: se desactiva.
Sin precio base queda desactivado. El costo solo lo ve Administración; si falta, el margen sale de más. No se registra tabaco de origen Cuba.`,
  },
  {
    id: 'precio-base', roles: AV, tema: 'Precio base, precio del local y PVP: qué es cada uno', ir: 'catalogo',
    claves: 'cómo cambio un precio, subir el precio, bajar el precio, cambiar precios',
    texto: `Precio base: lo mínimo que paga un local. Lo pone Administración en cada producto: Catálogo → el producto → «Editar».
Precio del local: el que se le pone a cada local en su ficha, «Precios de este local». Nunca menos que el base. Si no tiene uno propio, paga el base.
PVP sugerido: a cuánto lo vende el local al público. La diferencia con lo que paga es lo que gana el local.
Lo que ya está en consignación se cobra al precio con que se dejó; el precio nuevo vale para lo que se deje después. Si el contrato firmado tiene otros precios, hay que preparar una versión nueva para que la firmen.`,
  },
  {
    id: 'precio-medida', roles: A, tema: 'Regla de precio por medida para los tabacos de mazo', ir: 'ajustes',
    texto: `Ajustes → «Precio por mazo (tabaco de mazo)». Pones un precio para todas las medidas y, aparte, las medidas que valen distinto (por ejemplo «7 × 70»). Al crear un tabaco de mazo, su precio se llena con esta regla; lo puesto a mano manda.
Guardar la regla no cambia los productos que ya existen: para eso, «Aplicar a los productos de mazo», donde ves cuáles cambian y desmarcas los que no. Se puede «Deshacer».`,
  },
  {
    id: 'importar-productos', roles: A, tema: 'Importar productos desde Excel (Odoo) y fotos en lote', ir: 'catalogo',
    texto: `Catálogo → «Importar». Sirve el Excel que exporta Odoo o cualquier .xlsx o .csv con una fila de encabezados. Pasos: elegir el archivo → revisar qué columna es cada cosa → vista previa (nuevos, los que se actualizan, con avisos, con errores) → crear. Las filas con errores no se cargan.
Ojo: si el archivo trae cantidades, el almacén queda con ellas. Si no trae precios o costos, revísalos después en cada producto.
Fotos: Catálogo → «Fotos en lote». Cada foto va al producto cuyo SKU o código es el nombre del archivo («ABC-101.jpg» la principal, «ABC-101-2.jpg» la segunda). Hasta 3 por producto.`,
  },
  {
    id: 'etiquetas', roles: A, tema: 'Imprimir etiquetas con código de barras y QR', ir: 'catalogo',
    texto: `Catálogo o la ficha de un producto → «Imprimir etiquetas». Elige el formato: hoja carta de 30 etiquetas (tipo Avery 5160; imprime al 100 %, sin ajustar a la página) o térmica de 2 × 1 pulgadas. Pon cuántas de cada una y «Crear PDF». Cada etiqueta lleva el nombre, el código de barras y un QR que abre la ficha.`,
  },
  // ---------- Almacén ----------
  {
    id: 'almacen', roles: A, tema: 'Almacén: existencias, lotes, ajustes, mermas y libro de movimientos', ir: 'almacen',
    claves: 'cuánto queda, cuánto hay, se dañó, se dañó una caja, se rompió, se mojó, no cuadra, broken',
    texto: `Existencias dice cuánto hay, cuánto está apartado para entregas, cuánto queda disponible y cuánto hay en los locales. También están los lotes con su costo, las importaciones y el libro de movimientos.
Nadie escribe las existencias a mano: salen del libro. Si algo no cuadra, haz un ajuste con su motivo (después de contar) o registra una merma si se dañó o se perdió: sale del inventario y su costo va a la contabilidad. El libro no se edita: una corrección es otro movimiento.
«Apartado» es lo ya preparado para una entrega que todavía no se firmó.`,
  },
  {
    id: 'por-medida', roles: A, tema: 'Reporte del almacén por medida: exportar e imprimir', ir: 'almacen',
    claves: 'reporte de existencias, cantidades por medida, cuánto hay de cada medida, imprimir el almacén, exportar inventario, excel del almacén, inventory report by size',
    texto: `Almacén → «Por medida»: lo que hay hoy de cada medida, con su total y el total general.
1. Elige «Con productos» o «Solo totales». Si quieres, filtra por marca o incluye los que están en cero.
2. «Excel (CSV)» o «PDF» para bajarlo, o «Imprimir» para sacarlo en papel.
Sale lo mismo que ves en la pantalla. No lleva costos ni precios.`,
  },
  {
    id: 'se-acabo', roles: A, tema: 'Se acabó un producto o queda poco', ir: 'almacen',
    claves: 'se me acabó, se acabó un producto, agotado, queda poco, no hay más, no hay, falta producto, reponer, comprar más, out of stock',
    texto: `Las existencias bajan solas con cada venta y cada entrega: si se acabó, no hay nada que ajustar ni dar de merma.
1. Almacén → Existencias: busca el producto y mira «Disponible» y si viene más en camino.
2. Para reponer: Almacén → Importaciones → «Nueva importación», con la llegada estimada. Así los vendedores ven cuándo llega.
3. Mientras tanto se puede seguir pidiendo: lo que falte queda anotado como demanda no atendida y sale en Rentabilidad.
La app avisa sola cuando queda poco: el número de aviso se pone en cada producto (Catálogo → el producto → «Editar»).
Solo si en el estante hay otra cantidad que en la app, cuenta ese producto con «Contar».`,
  },
  {
    id: 'contar', roles: A, tema: 'Contar el almacén (inventario físico)', ir: 'almacen',
    texto: `Cuándo: una vez al mes, o si algo no cuadra. Almacén → «Contar».
1. «Escanear» con la cámara o una pistola lectora, o busca el producto por su nombre (puedes marcar varios).
2. Anota cuántos hay. Cuenta también lo apartado para entregas.
3. Se guarda en ese teléfono: puedes dejarlo y seguir después.
4. «Revisar y guardar»: ves lo que decía el libro, lo contado y la diferencia. Al guardar, cada diferencia queda como un ajuste.
Si aparece un código que la app no conoce, asígnalo a un producto ahí mismo.`,
  },
  {
    id: 'importacion', roles: A, tema: 'Importaciones: registrar una y sus estados', ir: 'almacen',
    texto: `Almacén → Importaciones → «Nueva importación»: proveedor, país (nunca Cuba), llegada estimada y cantidades. Después va pasando de producción a tránsito y a aduana con «Pasar a…». Los vendedores ven en el catálogo cuándo llega más, pero no la importación.
Dentro de la importación está la lista de empaque: cárgala con el Excel de la fábrica («Cargar lista de empaque»), escríbela a mano o pídesela a la fábrica. Con la lista se recibe bulto por bulto; sin lista, todo de una vez.`,
  },
  {
    id: 'recibir-bultos', roles: A, tema: 'Recibir una importación: confirmar bultos y diferencias', ir: 'almacen',
    texto: `Cuando esté en aduana y llegue: Almacén → Importaciones → abre la importación → «Confirmar bultos».
En cada bulto: «Bien» si trae lo que dice la lista. Si no, «Contar» y anota lo que vino de verdad (también un producto que no estaba en la lista); si llegó dañado, una nota y una foto; si no llegó, «Este bulto no llegó». Puedes parar y seguir después.
Al final, «Recibir en almacén»: entra lo contado, un lote por producto con su costo. Antes de eso el almacén no cambia.
«Diferencias de la importación» queda en PDF y CSV para reclamarle a la fábrica.`,
  },
  {
    id: 'lista-fabrica', roles: A, tema: 'Pedirle la lista de empaque a la fábrica (cuenta o enlace)', ir: 'almacen',
    texto: `Dos formas. Con su cuenta: Usuarios → «Invitar» → «Fábrica (solo llena las listas de empaque)» y, si quieres, atada a un proveedor. Sin cuenta: en la importación, «Enlace para la fábrica», eliges para quién y cuántos días vale, y lo mandas por WhatsApp (se muestra una sola vez; si se pierde, anúlalo y crea otro).
La fábrica escribe bulto por bulto o sube su Excel, y toca «Listo: avisar a Miami». Tú tocas «Usar esta lista». Solo ve el código del envío y su lista: ni precios, ni costos, ni clientes. La puede corregir hasta que empieces a confirmar bultos.`,
  },
  {
    id: 'cajas', roles: A, tema: 'Cajas con trazabilidad y «Buscar código»', ir: 'codigos',
    texto: `Opcional, al recibir una importación: «Registrar cajas» le da a cada caja su número, con la fábrica, quién la torció y quién la empacó. Al preparar una entrega, escanear la caja la liga al local.
«Buscar código» (en el menú) lee cualquier código: un producto, una caja, una entrega, una factura o una importación, con la cámara o escrito. De una caja muestra todo el camino. Si el código no es de ningún producto, ahí mismo lo asignas.`,
  },
  // ---------- Locales ----------
  {
    id: 'registrar-tienda', roles: AV, tema: 'Registrar una tienda nueva (prospecto)', ir: 'locales',
    texto: `Locales → «Registrar tienda». Escribe el nombre, el tipo, el estado, la ciudad y la dirección, y «Buscar en el mapa»; si no aparece, toca el mapa donde está. Elige la zona: el vendedor responsable sale de ahí (si la ciudad es nueva, «Sin zona asignada» y se elige el vendedor).
El encargado, el teléfono, el horario y el permiso de tabaco pueden quedar vacíos: se piden antes del contrato. Elige cómo compra: consignación o en firme.
Queda como prospecto. La ficha dice «Antes del contrato falta…» con lo que hay que completar.`,
  },
  {
    id: 'ficha-local', roles: AV, tema: 'La ficha de un local: qué se hace desde ahí', ir: 'locales',
    texto: `Locales → toca el local. Desde ahí: preparar o firmar el contrato, registrar una visita, pedir producto, reportar ventas, ponerle precios, «Devolución o merma», ver entregas, visitas y cuentas, «Cómo llegar» y «Escribir al local».
Administración además aprueba, pausa, cierra o reabre el local y edita todos sus datos fiscales. Si un local no quiere seguir: devolución de todo y «Cerrar local».
Un local pausado no recibe entregas. Para cerrarlo, primero hay que registrar como devolución todo lo que tenga en consignación.
Se filtra la lista por estado del local, estado de EE. UU., ciudad y vendedor.`,
  },
  {
    id: 'contrato', roles: AV, tema: 'Contrato de consignación: preparar, firmar y aprobar', ir: 'locales',
    texto: `En la ficha del local, con los datos completos: «Preparar contrato» y después «Firmar contrato». Firman los dos en el mismo teléfono: primero el encargado del local y después el vendedor. Los dos aceptan la firma electrónica.
Administración recibe el aviso y toca «Aprobar local». Hasta ese momento no se le puede entregar producto.
Si cambian los precios o la plantilla: abre el contrato y «Nueva versión» o «Preparar de nuevo», y se firma otra vez. Lo ya firmado no cambia.
Todo lo firmado está en Contratos, con su PDF.`,
  },
  {
    id: 'plantillas', roles: A, tema: 'Plantillas de contrato y de nota de entrega', ir: 'contratos',
    texto: `Contratos → Plantillas. Puedes usar el texto de Ajustes («Contrato de consignación») o subir tu PDF y «Ubicar firmas»: eliges qué dato va y tocas la página donde va. Se guarda como versión nueva; lo ya firmado guarda la versión con que se firmó.
La plantilla que trae la app es un ejemplo: que la revise un abogado antes de usarla con locales reales.`,
  },
  {
    id: 'precios-local', roles: AV, tema: 'Ponerle precios a un local y cuánto gana el vendedor', ir: 'locales',
    texto: `Ficha del local → «Precios de este local» → «Ponerle precios» o «Cambiar precios». Producto por producto; nunca menos que el base. Vacío, paga el base. Si pones más que el PVP sugerido, la app avisa: el local perdería.
Con la comisión por diferencia, el vendedor gana lo que cobre por encima del precio base. Lo que ya está en consignación sigue con el precio con que se dejó.`,
  },
  {
    id: 'permiso-fiscal', roles: AV, tema: 'Permiso de tabaco, certificado de reventa y Tax ID', ir: 'locales',
    texto: `Van en la ficha del local. El permiso de venta de tabaco lo da en Florida el DBPR, en Texas el Comptroller y en otro estado su autoridad. Sin permiso vigente no se le puede consignar.
El certificado de reventa (en Florida, el Annual Resale Certificate) y el Tax ID los pide la contadora. Sin certificado vigente, las ventas salen marcadas «sin certificado». Se puede subir la foto o el PDF. La app avisa antes de que venzan.
Nunca se vende tabaco a menores de 21 años.`,
  },
  {
    id: 'recorridos', roles: AV, tema: 'Recorridos: visitar prospectos en orden', ir: 'recorridos',
    texto: `Los prospectos salen por zona y en orden de cercanía, desde el centro o con «Ordenar desde donde estoy». «Abrir el recorrido en Google Maps» arma la ruta; Google Maps abre hasta 4 paradas por vez, así que las zonas grandes salen por tramos.
En cada parada: «Anotar visita», qué pasó (le interesa, lo va a pensar, no le interesa, no estaba el encargado, cerrado) y los datos que dio. Lo que dejes vacío no borra lo anotado.
Después de la visita sale del recorrido, salvo si no estaba el encargado. Con los datos completos ya se puede preparar el contrato.`,
  },
  {
    id: 'compartir-mapa', roles: A, tema: 'Compartir el mapa de recorridos con alguien de afuera', ir: 'recorridos',
    texto: `Recorridos → «Compartir mapa»: para quién es, qué mercado y cuántos días vale. Sale un link para WhatsApp que se muestra una sola vez. Quien lo abre ve solo los locales por visitar (nombre, tipo, dirección y punto), sin entrar al programa: ni teléfonos, ni notas, ni ventas. Para cortarlo, «Anular» en la misma hoja.`,
  },
  {
    id: 'visita', roles: AV, tema: 'Registrar la visita a un local con conteo', ir: 'locales',
    texto: `Cuándo: cada vez que pasas por un local activo. Ficha del local → «Registrar visita» (también desde el inicio del vendedor).
Cuenta lo que QUEDA en el local, a mano o con «Contar escaneando». Lo que falta contra lo que había es venta reportada: si no cuentas un producto, no lo dejes en cero, porque quedaría como vendido. Puedes sumar notas, una foto y la ubicación. «Guardar visita».
Si el local te dice lo que vendió sin contar: «Reportar ventas». Las dos entran en la próxima liquidación.`,
  },
  {
    id: 'devolucion', roles: AV, tema: 'Devolución o merma de un local', ir: 'locales',
    texto: `Ficha del local → «Devolución o merma». Devolución: el producto está bueno y vuelve al almacén por el mismo lote (por ejemplo, no rota en ese local). Merma: está dañado o vencido; sale del inventario y su costo cuenta como pérdida. Pon la cantidad, el motivo y, si puedes, una foto.`,
  },
  // ---------- Pedidos y entregas ----------
  {
    id: 'pedir-producto', roles: AV, tema: 'Pedir producto para un local', ir: 'locales',
    texto: `Ficha del local → «Pedir producto» (si compra en firme, «Tomar pedido»). Elige cantidades; ves cuánto hay y cuándo llega más. Al enviarlo le llega a Administración, que lo aprueba y prepara.
Se puede pedir más de lo que hay: lo que falte queda anotado como demanda no atendida.
No se puede si el local no está aprobado, está pausado o tiene el permiso vencido.`,
  },
  {
    id: 'pedidos', roles: AV, tema: 'Pedidos de los locales: confirmar o cancelar', ir: 'pedidos',
    texto: `En Pedidos está lo que piden los locales: Enviado → Confirmado → Preparado → Entregado. «Confirmar pedido» lo pasa al almacén; «Cancelar» lo cierra. Desde ahí se llega a la entrega.
No es lo mismo que Web: los pedidos de la tienda en línea están en Web y los ve solo Administración.`,
  },
  {
    id: 'pedido-telefono', roles: A, tema: 'Pedido por teléfono y pegar un pedido de WhatsApp', ir: 'pedidos',
    claves: 'el local quiere más tabaco, quiere más producto, me llamaron para pedir, un cliente pidió por WhatsApp, reponer',
    texto: `Entregas o Pedidos → «Pedido por teléfono»: quién llama (local, persona o almacén), qué pide y cómo paga → «Crear pedido». Pasa directo al almacén para preparar.
«Pegar pedido»: copia el mensaje de WhatsApp («10 toro maduro, 5 robusto habano, 2 cajas torpedo») y «Leer pedido». La app propone las líneas; revisa las dudosas antes de crearlo.
La venta nace al entregar, no al pedir.`,
  },
  {
    id: 'preparar-entrega', roles: A, tema: 'Preparar una entrega (y con escáner)', ir: 'entregas',
    texto: `Entregas → «Por preparar». «Aprobar y preparar» aparta lo que hay; lo que falta queda como demanda no atendida. «Preparar escaneando» junta mazo por mazo o caja por caja con la cámara o una pistola lectora. «Rechazar» pide el motivo.
Preparada, queda en «Listas para entregar». El almacén no baja todavía: baja cuando el local firma. En un local en firme, el precio queda fijado al preparar.`,
  },
  {
    id: 'recibir-entrega', roles: AV, tema: 'Entregar y firmar (recibir con firma)', ir: 'entregas',
    texto: `Entregas → «Listas para entregar» → «Recibir con firma». Se le da el teléfono al dueño o encargado: revisa lo que llegó, marca que lo recibió todo y firma. El vendedor no firma ahí.
Al firmar baja el almacén. En consignación sube lo que el local tiene; en firme la mercancía es suya y sale la factura. Pide un documento con foto: nadie menor de 21 recibe tabaco.
«Nota de entrega» la imprime o la guarda en PDF. Si falta algo, no firmes: que Administración prepare la entrega otra vez con lo que hay.`,
  },
  {
    id: 'repartos', roles: A, tema: 'Repartos: la ruta del camión y lo que cuesta', ir: 'repartos',
    texto: `Repartos → «Armar reparto»: fecha, chofer, vehículo y las entregas listas. Ordena las paradas, anota los kilómetros («Usar el estimado»), el costo por km, el chofer y los peajes → «Guardar costos». «Salir a ruta» cuando arranque y «Terminar reparto» al volver.
Al terminar, el costo entra en Rentabilidad repartido entre lo entregado. «Borrar reparto» no borra las entregas: vuelven a estar listas. El costo por km de siempre se cambia en Ajustes.`,
  },
  // ---------- Ventas ----------
  {
    id: 'venta-rapida', roles: A, tema: 'Venta rápida: registrar una venta en el almacén', ir: 'venta-rapida',
    texto: `Cuándo: alguien viene al almacén y se lleva algo en el momento.
1. ¿Quién compra?: «Local», «Persona» (escribe el nombre; si ya compró, aparece) o «Almacén» (mostrador, sin nombre).
2. Toca los productos o escanéalos, y ajusta las cantidades.
3. ¿Cómo paga?: «Pagado ahora» (efectivo, tarjeta, Zelle, transferencia o cheque) o «Pendiente de pago», con el día en que paga y un abono si deja algo. En el mostrador no se deja pendiente.
4. Marca que tiene 21 años o más, con su documento a la vista, y «Cobrar».
Baja el almacén y sale la factura para compartir. La tarjeta se cobra aparte, en el datáfono: nunca escribas su número.`,
  },
  {
    id: 'ventas-almacen', roles: A, tema: 'Ventas del almacén: el registro, exportar y anular', ir: 'ventas-almacen',
    texto: `Ahí está cada venta hecha con Venta rápida. Filtra por hoy, semana, mes o fechas, y con «Más filtros» por cliente, producto, vendedor, forma de pago, estado y ciudad. Abajo, el resumen por producto. «Exportar CSV» (para Excel) o «Exportar PDF».
«Por cobrar» junta lo que quedó pendiente, de lo más viejo a lo más nuevo.
Si una venta se hizo mal: ábrela → «Anular venta» con el motivo. No se borra: queda marcada, lo vendido vuelve al almacén y deja de contar. Una venta no se edita: se anula y se hace de nuevo.`,
  },
  {
    id: 'ventas-almacen-vendedor', roles: V, tema: 'Ventas del almacén (lo que compraron tus locales)', ir: 'ventas-almacen',
    texto: `Muestra lo que tus locales compraron directamente en el almacén. Filtra por fechas y toca una para ver el detalle y la factura. En «Por cobrar» está lo que deben. Puedes anotar el pago de las ventas de tus locales con «Registrar pago»; anular una venta o un pago lo hace Administración.`,
  },
  {
    id: 'clientes', roles: A, tema: 'Clientes: personas, locales y mostrador', ir: 'clientes',
    texto: `Clientes junta lo que compró en firme cada local, cada persona y el mostrador, con su total y lo que debe. Toca uno para ver su historial y, si es una persona, «Cambiar nombre o teléfono».
Las personas no se crean aquí: se crean al hacer una venta o un pedido eligiendo «Persona».`,
  },
  {
    id: 'listas-precios', roles: A, tema: 'Listas de precios para los que compran en firme', ir: 'ajustes',
    texto: `Ajustes → «Listas de precios» → «Nueva lista»: precio escrito o porcentaje sobre el costo, por unidad y por caja, y «desde N cajas». Después se elige la lista en la ficha del local, «Editar» → «Lista de precios».
Lo que no está en la lista va al precio base. El precio que se le pone a un local en su ficha manda sobre su lista. La app avisa si un precio queda por debajo del costo. Los vendedores no ven las listas.`,
  },
  {
    id: 'web', roles: A, tema: 'Web: pedidos de la tienda en línea y solicitudes del sitio', ir: 'web',
    texto: `Llegan solos desde el sitio: pedidos, mayoristas, consultas y contacto, con un aviso. Toca uno para ver los datos, «Escribir» o «Llamar», cambiar el estado y dejar una nota interna (el cliente no la ve).
En un pedido, el cliente sí ve el estado en la página de su pedido. Pide la identificación al entregar: 21 años o más. Un pedido de la web no baja el almacén solo: la venta se registra con Venta rápida o con un pedido.`,
  },
  // ---------- Dinero ----------
  {
    id: 'cobros', roles: A, tema: 'Cobros: liquidaciones, facturas y registrar un pago', ir: 'cobros',
    claves: 'quién me debe, cuánto me deben, me pagaron',
    texto: `Ahí está lo que debe cada local: facturas (en firme) y liquidaciones (consignación), con su antigüedad.
Liquidar: lo vendido en consignación se junta cada cierto número de días. «Generar liquidaciones pendientes» hace las que ya tocan; «Liquidar ahora», la de un solo local.
Cobrar: abre la factura o la liquidación → «Registrar pago»: monto (si es menos, queda como abono), cómo pagó, el día y la referencia.
La app solo anota: no cobra, no se conecta a bancos y no mueve dinero. Nunca escribas el número de una tarjeta.
Pago mal anotado: ábrelo → «Anular», con el motivo. Queda tachado y la deuda vuelve.`,
  },
  {
    id: 'no-paga', roles: A, tema: 'Un local o un cliente no paga o está atrasado', ir: 'cobros',
    claves: 'no me ha pagado, no me quieren pagar, se fue sin pagar, atrasado con el pago, pago vencido, moroso, deuda vieja, factura vencida, late payment, overdue',
    texto: `1. Cobros → «Vencidas» (en facturas y en liquidaciones): ahí está quién se atrasó, cuánto debe y desde cuándo. Lo de Venta rápida que quedó pendiente está en Ventas del almacén → «Por cobrar».
2. Escríbele a su vendedor por Mensajes para que lo visite, o llama al local. La app no cobra sola ni le avisa por WhatsApp.
3. Si paga una parte, «Registrar pago» con ese monto: queda como abono y el resto sigue pendiente.
4. Si sigue sin pagar, puedes «Pausar» el local desde su ficha: mientras esté pausado no se le deja más producto. «Reactivar» lo devuelve.
Que no pague no se arregla anulando la venta: solo se anula si se registró mal. La comisión del vendedor de esa venta espera hasta que el local pague.`,
  },
  {
    id: 'pagos-vendedor', roles: V, tema: 'Cuánto debe un local y anotar un pago (vendedor)', ir: 'locales',
    texto: `En la ficha del local, «Cuentas» dice qué debe y cuándo vence. Si te paga una venta en firme, abre la factura → «Registrar pago»: monto, cómo pagó y la referencia. Es solo el apunte: la app no mueve dinero.
Los pagos de las liquidaciones de consignación los anota Administración. Si anotaste mal un pago, avísale: solo Administración lo anula.`,
  },
  {
    id: 'comisiones-admin', roles: A, tema: 'Comisiones: revisar y pagar', ir: 'comisiones',
    texto: `Devengada: el local reportó la venta. Por cobrar: el local ya pagó y se le puede pagar al vendedor. Pagada: ya se le pagó.
Antes de pagar, mira «Comisiones por revisar»: las que no cuadran con su venta. Después «Pagar comisiones», cómo se pagó y la referencia → «Marcar como pagadas». Solo queda anotado: el dinero se manda aparte.
En Ajustes se elige si se pagan cuando el local paga (lo prudente) o en cuanto se reporta la venta.`,
  },
  {
    id: 'comisiones-reglas', roles: A, tema: 'Cómo gana cada vendedor: diferencia, progresiva o especial', ir: 'usuarios',
    texto: `Se elige en Usuarios → el vendedor → «Comisión»:
- La diferencia sobre el precio base (la de los nuevos): le pone el precio a cada local y gana lo que cobre por encima del base.
- Según cada producto: la que tenga puesta cada producto o la progresiva de la línea.
- Especial: un porcentaje o un monto fijo para todo.
La progresiva está en Ajustes → «Comisión progresiva»: sube por escalones con los locales activos o con lo vendido en el mes, hasta un tope; ahí hay un simulador. Lo que ya se devengó no cambia al cambiar la regla.`,
  },
  {
    id: 'comisiones-vendedor', roles: V, tema: 'Mis comisiones: cuánto gano y cuándo cobro', ir: 'comisiones',
    texto: `Ganas según la forma que te puso Administración. Lo normal es la diferencia: lo que le cobres al local por encima del precio base.
Devengada: se reportó la venta y se espera que el local pague. Por cobrar: el local ya pagó, te toca. Pagada: ya te la pagaron. Se ven por mes, por producto y por local.
Para ganar más: ponle precio a cada local en su ficha, visita seguido para que las ventas queden reportadas y ayuda a que los locales paguen a tiempo.`,
  },
  {
    id: 'contabilidad', roles: A, tema: 'Contabilidad y reporte para la contadora', ir: 'contabilidad',
    claves: 'cuánto gané, cuánto gané este mes, ganancia del mes, utilidad, profit',
    texto: `Contabilidad tiene el estado de resultados por mes (en firme y en consignación), el inventario valorado, lo que se debe por cobrar y las comisiones por pagar. Todo se exporta en CSV.
«Reporte para la contadora»: elige el mes, el trimestre o el año y descarga CSV o PDF con las ventas por local, su Tax ID, su permiso y su certificado de reventa. La app no calcula impuestos, salvo que pongas un porcentaje en Ajustes.
Si un producto no tiene costo, cuenta como 0 y el margen sale de más: complétalo en el catálogo.`,
  },
  {
    id: 'reportes', roles: A, tema: 'Rentabilidad: lo más vendido, quién compró más, lo que no rota y el margen', ir: 'reportes',
    claves: 'cuándo se vendió más, fechas más fuertes, quién compra más, mejor cliente, best day, top customer',
    texto: `Elige 30, 60 o 90 días. Muestra lo más vendido, lo que más piden los locales, la rotación, la rentabilidad por producto, cliente, tipo de cliente, vendedor o zona, los locales que no rotan y los productos agotados con la demanda sin atender.
«El mes, día por día»: elige el mes y verás cuáles hicieron la mayor parte de las ventas. Toca una barra para ver qué se vendió y a quién. «Repetir la semana» recorre esa semana sola. Debajo, «Quién compró más» en ese mes, con monto, cantidad y parte del total; la venta de mostrador va aparte.
Margen = ventas a precio al local menos costo, comisiones y reparto. Sirve para decidir qué importar, qué mover de local y a quién visitar.`,
  },
  // ---------- Equipo, mapa, mensajes ----------
  {
    id: 'mapa', roles: A, tema: 'Mapa de locales', ir: 'mapa',
    texto: `Todos los locales por estado y por ventas, los vendedores en su última visita y el almacén. Filtra por vendedor, producto, estado y mercado (Miami, Houston). El que late tiene un pedido pendiente. Toca uno para ver lo que tiene, lo que debe, su última visita y «Cómo llegar».
No hay seguimiento del vendedor: solo se guarda la ubicación de una visita o una firma si se acepta.`,
  },
  {
    id: 'mi-ruta', roles: V, tema: 'Mi ruta de hoy', ir: 'mapa',
    texto: `Tus locales que más necesitan visita, en orden de cercanía desde el almacén, con «Cómo llegar» y «Registrar visita» en cada parada. Son los activos y los que tienen el contrato por firmar; los prospectos nuevos están en Recorridos.`,
  },
  {
    id: 'equipo', roles: A, tema: 'Equipo: vendedores, zonas y ciudades', ir: 'equipo',
    texto: `Por vendedor: sus zonas, locales, visitas de la semana, ventas del mes y lo que le deben. Por zona: quién es el responsable; al cambiarlo, los locales de esa zona pasan con él (salvo los puestos a mano a otro). Por ciudad: cuántos locales y quién los atiende. Avisa si una zona no tiene responsable o si un local quedó con un vendedor inactivo.`,
  },
  {
    id: 'usuarios', roles: ['admin'], tema: 'Usuarios: dar de alta un vendedor, invitar y quitar el acceso', ir: 'usuarios',
    texto: `Vendedor nuevo, en este orden: 1) Usuarios → «Alta de vendedor», con sus zonas y su comisión; 2) «Acceso con contraseña» → «Invitar» → Vendedor → elige cuál es; 3) manda el link por WhatsApp. Sin zonas entra y no ve ningún local.
También se invita a Administración (carga y cambia todo), Dirección (solo mira) y Fábrica (solo listas de empaque). El link sirve una sola vez.
Olvidó la contraseña: invítalo otra vez. Se fue del equipo: «Quitar acceso», y dale sus zonas a otro.
Las cuentas de los locales se crean al aprobarlos, pero todavía no entran desde su teléfono.
Cuidado: no des Administración a quien solo tiene que mirar.`,
  },
  {
    id: 'mensajes', roles: AV, tema: 'Mensajes y comunicados', ir: 'mensajes',
    texto: `Conversaciones entre Administración y vendedores, y entre cada vendedor y sus locales, con foto o un producto adjunto. Administración ve las de vendedor y local para estar al tanto, pero no escribe ahí. Un local le escribe a Administración solo si su vendedor no contestó en 24 horas.
Administración manda un aviso a todo el equipo con «Nuevo comunicado». Es dentro de la app: no sale por WhatsApp.`,
  },
  {
    id: 'ajustes', roles: ['admin'], tema: 'Ajustes: qué se cambia ahí', ir: 'ajustes',
    texto: `Razón social y nombre del almacén; cada cuántos días se liquida y cuántos hay para pagar; cuándo se puede pagar la comisión y la de por defecto; stock bajo y días sin ventas; texto del contrato; precio por mazo; listas de precios; impuesto de venta; comisión progresiva; mercados; costo por km y los datos (copias). Al final, «Guardar ajustes».
Los cambios valen para lo que viene: lo ya liquidado, firmado o devengado no cambia. Si tienes dudas con los días de liquidación, la comisión o el contrato, decide antes con la empresa.`,
  },
  {
    id: 'auditoria', roles: A, tema: 'Auditoría: quién hizo qué', ir: 'auditoria',
    texto: `Cada cambio queda anotado con la persona, la fecha y la hora. Busca por persona, acción o local. Nadie lo puede editar ni borrar. Sirve para saber quién anuló una venta, una factura o un pago, quién cambió un precio y quién aprobó un local.`,
  },
  {
    id: 'ver-como', roles: ['admin', 'direccion'], tema: '«Ver como…»: mirar con los ojos de otro', ir: null,
    texto: `Arriba (o en «Más», en el teléfono): «Ver como…» muestra la app como la ve un vendedor o un local. Es solo para mirar: no se puede cambiar nada. Para volver: «Volver a mi cuenta», en la franja de arriba.
Si un botón no aparece o no deja guardar, mira primero si estás en ese modo.`,
  },
  {
    id: 've-el-local', roles: ['admin', 'direccion', 'seller', 'store'], tema: 'Lo que ve la cuenta de un local', ir: null,
    texto: `Mi tienda (lo que tiene en consignación, lo que gana y lo que debe), Pedir, Cuentas, Mensajes, Catálogo con su precio, Mis pedidos y Mis contratos. Nunca ve el precio base, los costos ni a otros locales.
Los locales todavía no entran desde su teléfono: por ahora el vendedor o Administración hace los pedidos y muestra las cuentas. Para ver cómo queda, Administración usa «Ver como…».`,
  },
  {
    id: 'que-no-ve', roles: V, tema: 'Lo que un vendedor no puede hacer', ir: null,
    texto: `Ves solo tus locales y lo de ellos, y nunca los costos. Esto lo hace Administración: aprobar, pausar o cerrar un local, preparar entregas, cambiar el catálogo, anotar pagos de liquidaciones, anular ventas o pagos y cambiar tus zonas o tu comisión. Si necesitas algo de eso, Mensajes → «Escribir a administración».
Si no ves un local que era tuyo, pudo pasar a otro vendedor. Si no ves ninguno, faltan tus zonas: pídelas.`,
  },
  {
    id: 'direccion', roles: ['direccion'], tema: 'Dirección: qué ves y cómo entrar al detalle', ir: null,
    texto: `Dirección solo mira: ventas y margen de 30 días, lo que se debe, comisiones, inventario al costo, pedidos pendientes y la gráfica por mes. Se puede ver un solo mercado.
Para el detalle, toca «Abrir» en Tabaco: entras como Administración. Se ven todas las pantallas, sin poder cambiar nada. Para volver: «Volver a Dirección».`,
  },
  {
    id: 'fabrica', roles: ['fabrica'], tema: 'La fábrica: llenar la lista de empaque de un envío', ir: null,
    texto: `Al entrar ves los «Envíos a Miami» abiertos: «Por llenar», «A medias» o «Enviada». Toca «Llenar la lista».
1. Escribe cada bulto: número, nombre, medida, capa, mazos, tabacos y para quién. O «Subir el Excel» de siempre, con las columnas Bulto, Nombre o Medida, Capa y Mazos.
2. Pon la fecha en que salió de la fábrica.
3. «Guardar» para seguir más tarde. Cuando esté completa: «Listo: avisar a Miami».
La puedes corregir hasta que Miami empiece a recibir; después ya no se cambia. Si no aparece un envío, Miami todavía no lo creó o ya lo recibió: pregúntales.`,
  },
  // ---------- Problemas ----------
  {
    id: 'problemas', roles: ['admin', 'direccion', 'seller', 'store'], tema: 'Problemas comunes: algo no aparece, no guarda o no cuadra', ir: null,
    texto: `No me deja guardar: mira si arriba dice «Solo mirar» (estás en «Ver como…») o «Vuelve a entrar».
Lo que cargué en un teléfono no sale en otro: en los dos tiene que decir «Al día»; toca el aviso de arriba y «Sincronizar ahora».
No aparece un producto: está desactivado, sin precio base, o hay un filtro puesto.
No puedo entregarle a un local: no está aprobado, está pausado, o su permiso está vencido.
La cámara o la pistola no escanea (no lee el código): dale permiso de cámara al navegador, usa una foto del código o escríbelo a mano.
El almacén no cuadra: haz un conteo; no corrijas de memoria.
La app se ve vieja: ciérrala y ábrela con señal; se actualiza sola.`,
  },
  {
    id: 'no-tocar', roles: ['admin'], tema: 'Qué no tocar o tocar con cuidado', ir: null,
    texto: `Con mucho cuidado: «Importar copia» y «Empezar en blanco» (cambian lo de todos), «Anular venta» y «Anular» un pago (quedan registrados con tu nombre), «Cerrar local», «Quitar acceso», «Aplicar a los productos de mazo» y los días de liquidación en Ajustes.
Sin miedo: buscar, filtrar, abrir fichas, exportar CSV o PDF y «Ver como…». No cambian nada.`,
  },
];

/** Lo que sale en la red como `asistente.json`. */
export const PUBLICADO = { v: 1, fichas: FICHAS.map(({ id, roles, tema, ir, texto }) => ({ id, roles, tema, ir, texto })) };

export const fichasDe = (rol: string | null | undefined): Ficha[] => FICHAS.filter((f) => f.roles.includes(rol as RolAyuda));
