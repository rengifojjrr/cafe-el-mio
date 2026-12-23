# Servidor (Supabase)

**Estado (19 de noviembre de 2026): fase 2 conectada (vendedores).** La app entra con correo y contraseña y sincroniza
con el servidor. Entran Administración (carga y cambia), Dirección (solo mira) y **cada vendedor con su cuenta: ve solo
lo suyo y nunca los costos** (ver «Vendedores», más abajo). Las cuentas de los locales, en la fase 3.

## Dónde vive

En un proyecto de Supabase del dueño que comparte con otras apps (plan gratis, por ahora). Todo lo del tabaco está
**separado en el esquema `tabaco`**; el café, cuando se active, va en su propio esquema `cafe` (ya reservado y vacío).
Cuando el cliente pague, el tabaco pasa a su propio proyecto en plan Pro: es una mudanza preparada paso a paso en
`MUDANZA.md` (esquema, depósito, cuentas y un script para las fotos). Las migraciones están en
`app-gestion/supabase/migrations/` y la dirección del servidor, en un solo archivo:
`app-gestion/src/servidor/config.ts`.

**Qué se separa:** los datos (esquema propio), el acceso (hace falta una cuenta activa en `tabaco.cuentas`: tener sesión
en el proyecto no alcanza), los archivos (depósito privado propio), las funciones (con prefijo `tabaco_`) y la sesión
guardada en el teléfono (con un nombre propio). **Qué no se separa dentro de un mismo proyecto:** la lista de usuarios
y contraseñas, la clave maestra, la configuración de correos, el espacio del plan y las copias de seguridad de Supabase
(el plan gratis no tiene). Por eso el programa hace las suyas: ver «Copias de seguridad», más abajo.

## Cómo está armado

- **`tabaco.registros`**: una fila por registro de la app (`tabla`, `id`, `datos` en JSON). Borrar deja la fila marcada
  y vacía para que los demás teléfonos se enteren. Cada fila guarda la transacción que la escribió (`tx`), que ordena
  los cambios para sincronizar sin perder ninguno.
- **`tabaco.cuentas`**: quién entra y con qué rol (`admin`, `seller`, `store`, `direccion`), ligado al usuario de
  Supabase. La de un vendedor, además, a su usuario de la app (`usuario_app`): así el servidor sabe qué locales son suyos. **`tabaco.invitaciones`**: las invitaciones (se guarda la huella del código, nunca el código). Las tres
  tablas tienen la seguridad por fila encendida y **ninguna regla**: nadie las lee ni las escribe directo.
- **Las puertas** en `public` revisan la cuenta por dentro:
  - `tabaco_soy()`: la cuenta de quien llama, o nada.
  - `tabaco_traer(desde, límite)`: los cambios ya confirmados desde el cursor anterior, por tandas que nunca parten
    una transacción, y el cursor nuevo. Un cambio lento nunca queda atrás del cursor. A un vendedor, solo lo suyo y
    sin costos (`tabaco.para_vendedor`).
  - `tabaco_aplicar(cambios)`: una tanda de cambios (`guardar`, `borrar`, `vaciar`), todo o nada. Administración y
    vendedores; cada cambio de un vendedor se revisa antes (`tabaco.revisar_vendedor`). Dirección no guarda.
  - `tabaco_invitar`, `tabaco_cuentas`, `tabaco_cuenta_activa`, `tabaco_invitacion_anular`: Administración invita, ve
    quién entra y quita o devuelve el acceso (no puede quitarse el suyo ni dejar el programa sin Administración).
  - `tabaco_invitacion_ver` y `tabaco_invitacion_aceptar` (sin sesión: las usa quien abre el link) y
    `tabaco_invitacion_enlazar` (para quien ya tenía cuenta en el proyecto).
  - `tabaco_copias`: cuándo fue la última copia automática y cuántas hay (Administración y Dirección).
- **La auditoría solo se agrega**: no se cambia ni se borra (lo frenan las funciones y además la tabla). Un reintento de
  algo ya guardado se ignora.
- **Lo que llega del sitio web**: una función del servidor escribe en `tabaco.registros` los pedidos y las solicitudes (`webRequests`) y un aviso (`notifications`, tipo `web_nueva`) para cada Administración; la app los baja con la sincronización de siempre y sube solo el estado, su historial y la nota interna.
- **Depósito `tabaco-archivos`**: privado, hasta 10 MB por archivo, solo fotos y PDF. Rutas `<tabla>/<id>`.
  Administración sube y borra; Administración y Dirección ven. Un vendedor ve las fotos del catálogo, las plantillas y
  los archivos de lo suyo, y sube sus fotos (de sus locales, visitas, devoluciones y mensajes); nunca cambia la de otro.

## Cómo se conecta la app

- **Entrar.** La portada pide correo y contraseña (`/auth/v1/token`). Sin cuenta activa en el programa no se entra.
  La sesión dura una hora y se renueva sola (una sola pestaña a la vez renueva). «Entrar como…» y «Cambiar de rol»
  quedan solo para las pruebas automáticas con datos de ejemplo.
- **Invitar.** Administración, en Usuarios → «Acceso con contraseña», invita con nombre, correo y rol. Para un
  vendedor elige además **qué vendedor es** (tiene que estar dado de alta y activo en Usuarios; la app sincroniza antes
  de invitar para que el servidor ya lo tenga). El link
  (`#/acceso/<código>`) sirve una vez y vence en los días elegidos. Quien lo abre pone su contraseña y entra. Si su
  correo ya tenía cuenta en otra app del proyecto, entra con esa contraseña y la invitación solo le da acceso (una
  invitación nunca cambia la contraseña de una cuenta ajena al programa). Si alguien olvida su contraseña, se le
  invita otra vez.
- **Sincronizar.** La app guarda primero en el teléfono, como siempre: funciona sin señal. Cada cambio deja su clave en
  la tabla local `pendientes`, en el mismo todo-o-nada que el cambio. Por detrás, un momento después de cada cambio, al
  volver la señal, al volver a la app y cada minuto: sube lo pendiente con `tabaco_aplicar` (las fotos y los PDF van
  antes al depósito) y baja lo de los demás con `tabaco_traer`. Si dos personas cambian el mismo registro, queda el
  último que llega al servidor; lo que un teléfono tiene sin subir nunca se pisa con lo que baja. Lo que el servidor
  no acepta (por ejemplo, un archivo de un tipo que no es foto ni PDF) queda anotado y no frena lo demás.
- **La primera vez de cada teléfono.** Si el servidor está vacío, ese teléfono lo llena. Si el teléfono no tiene nada
  propio, toma lo del servidor. Si los dos tienen datos distintos, la app pregunta («Subir lo de este teléfono» o
  «Usar lo del servidor») y antes deja bajar una copia.
- **Otra cuenta en el mismo teléfono.** Si entra alguien distinto del que entró la última vez, la app borra del
  teléfono los datos de la cuenta anterior y baja los de la nueva (un vendedor nunca hereda lo que vio Administración).
  Si quedaban cambios sin subir, no deja entrar y lo dice: primero esa persona entra, espera «Al día» y cierra su
  sesión.
- **El aviso del servidor** (arriba, en cada pantalla): «Al día», «N por subir», «Sin señal», «Vuelve a entrar». Al
  tocarlo: detalles, «Sincronizar ahora» y «Cerrar sesión».

## Vendedores (fase 2)

Las reglas están en `supabase/migrations/tabaco_5_vendedores.sql` y, copiadas, en el servidor de mentira de las pruebas
(`tests/servidor-falso-vendedor.ts`).

- **Lo que le baja.** Sus locales (los que tienen su nombre) y lo de ellos: contratos, entregas, visitas, pedidos,
  ventas, liquidaciones, cobros y devoluciones. Sus comisiones y sus pagos, sus conversaciones y sus avisos. El
  catálogo, las zonas, las plantillas y los comunicados. **Sin costos**: ni el del producto, ni el de los lotes, ni el de
  lo vendido. Del almacén, lo que entra y sale para otros locales, sin decir para cuál (así su stock del almacén cuadra).
  De Administración y de los locales suyos, solo el nombre. **Nunca**: la auditoría, las listas de precios, las
  importaciones, los otros vendedores ni sus locales (un local que no es suyo, o que dejó de serlo, le llega como
  borrado y desaparece de su teléfono).
- **Lo que guarda.** Prospectos nuevos a su nombre, sus visitas, conteos, pedidos y ventas, la recepción de una entrega
  ya preparada, sus mensajes y sus fotos, y el precio de cada producto en sus locales (nunca menos que el base). **No**
  borra nada; no aprueba, pausa ni cierra un local; no cambia condiciones de compra (crédito, venta en firme, lista de
  precios); no prepara entregas ni cambia lo preparado; no anota pagos; no toca el catálogo ni a otro vendedor. Lo que el
  servidor le rechaza llega como error de datos (22023): la app lo anota (en el aviso del servidor: «El servidor no
  aceptó…») y sigue con lo demás.
- **Los costos los pone el servidor.** El teléfono del vendedor no los tiene, así que manda sus ventas con costo 0 y el
  servidor les pone el de cada lote (Administración ve la rentabilidad bien; al vendedor le vuelven sin costo).
- **Venta en firme.** El precio de cada línea queda fijado cuando Administración prepara la entrega; al recibirla, el
  teléfono del vendedor factura con esos precios (no necesita las listas de precios).
- **Comisiones.** Las calcula el teléfono de quien hace la venta, con el mismo motor de siempre. El servidor revisa que
  sean del vendedor, de un local suyo y no pagadas, pero **no recalcula el monto** (copiar a SQL los escalones del mes y
  la regla por diferencia sería frágil: un cambio de regla mientras un vendedor está sin señal haría rechazar comisiones
  bien hechas). En su lugar, el teléfono de Administración compara cada comisión sin pagar con su venta y con las reglas
  posibles y la muestra en **«Comisiones por revisar»** y al pagar. Solo marca: no bloquea.

## Copias de seguridad

- **Cada madrugada** la tarea `tabaco-copia-diaria` (pg_cron, 08:17 UTC: 2:17 a. m. en Houston, 3:17 a. m. en Miami)
  copia todo `tabaco.registros` en `tabaco.copias` y `tabaco.copias_registros`. Se guardan 30 días, y siempre las 7
  últimas aunque sean más viejas.
- **Antes de vaciar una tabla** (por ejemplo, al importar una copia que reemplaza todo) `tabaco_aplicar` hace una copia
  de lo que había, una sola cada 10 minutos.
- **La app la muestra**: con sesión, el inicio y «Datos» dicen cuándo fue la última. Si pasa un día y medio sin copia,
  el aviso se pone amarillo. «Bajar una copia» guarda además una en el teléfono.
- **Las fotos y los PDF no se borran nunca del depósito** (la app dejó de borrarlos): un registro que vuelve de una
  copia encuentra su archivo. No entran en la copia porque no hace falta.
- **Simulacro del 11 de diciembre de 2026**: en la base local, copia → desastre → restauración idéntica
  (`tabaco_copias_simulacro.sql`); en el servidor de verdad, solo leyendo, la copia de ese día guarda los 1585
  registros y su huella es igual a la de los datos que no cambiaron desde entonces.
- **Volver a una copia** no se puede desde la app, a propósito. En la consola SQL del proyecto:

  ```sql
  select id, hecha_en, motivo, registros from tabaco.copias order by id desc;
  select tabaco.restaurar_copia(<id>);  -- antes copia lo de ahora; la auditoría no se toca
  ```

  Lo que se creó después de esa copia queda marcado como borrado y los teléfonos se enteran al sincronizar. Antes de
  restaurar, conviene que todos estén «Al día»: lo que un teléfono tenga sin subir se sube después.
- **Lo que no cubre**: las copias viven en el mismo proyecto. Protegen de errores (algo borrado, una importación
  equivocada), no de perder el proyecto. Para eso: una copia al mes en el teléfono («Bajar una copia») hasta la mudanza
  al plan Pro, que tiene copias diarias propias.

## Sitio web (`tabaco_6_sitio_web.sql`, `tabaco_7_precios_del_sitio.sql`, `tabaco_8_sin_fecha_de_nacimiento.sql`)

**En vivo:** https://tobacco-national-company.vercel.app (proyecto `tobacco-national-company` en Vercel, carpeta
raíz `sitio-web/`, Node 22, región iad1). Un push a `main` que toca `sitio-web/` lo vuelve a publicar; uno que solo
toca la app no. Variables: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SITE_URL` y `ALLOW_INDEXING=false` (no se
indexa en buscadores hasta cambiarla a `true`). Comprobar en vivo: `npm run smoke:servidor -- <url>` desde `sitio-web/`
(usa correos `@example.com`: nada llega a la app).

El sitio público (carpeta `sitio-web/` de este repositorio, publicado en Vercel) no tiene base propia ni llaves
secretas: llama con la llave pública a funciones `tabaco_web_*` que guardan todo en el esquema **`tabaco_web`**
(cerrado: sin permisos ni políticas, solo se entra por esas funciones). Cada una pone sus propias reglas:

- `tabaco_web_ajustes()`: estados a los que se entrega, edad mínima (la que dice la casilla 21+), envío, si se aceptan pedidos y el precio vigente
  de cada referencia activa (el sitio los guarda un minuto).
- `tabaco_web_cesta(id)` y `tabaco_web_cesta_cambiar(id, acción, sku, cantidad)`: la cesta del visitante. Su id es
  aleatorio y vive en una cookie; sin el id no se ve.
- `tabaco_web_pedido(...)`: valida datos, la casilla «tengo 21 años o más» (no pide fecha de nacimiento desde
  la 8; la identificación se pide al entregar) y destino, calcula el total con
  `tabaco_web.productos` (nunca con lo que manda el navegador), rechaza si el total esperado no coincide, vacía la
  cesta y guarda el pedido **por confirmar**. No cobra nada. Mismo intento (clave) → mismo pedido.
- `tabaco_web_pedido_ver(ref, enlace)`: un pedido solo se abre con su enlace de acceso; aquí se guarda el SHA-256,
  nunca el enlace. Devuelve también el estado que el equipo le dio en la app.
- `tabaco_web_pedido_buscar(ref, correo, acceso)`: «consultar un pedido» con referencia + correo; agrega un acceso
  nuevo (como mucho 20 por pedido).
- `tabaco_web_solicitud(...)`: mayorista, consulta de producto o contacto, validada en el servidor.

**El puente a la app** es `tabaco.web_a_la_app` (no se puede llamar desde afuera): cada pedido o solicitud real se
escribe en `tabaco.registros` como `webRequests` (id `web-<REF>`) y un aviso `web_nueva` para cada Administración. La app
los baja con la sincronización de siempre; lo que el equipo marque (por confirmar → confirmado → entregado, o
cancelado) es lo que el cliente ve en la página de su pedido. A un vendedor no le bajan ni se le aceptan.

**Frenos:** como mucho 40 pedidos y 40 solicitudes por ventana de 10 minutos (`freno_10_minutos`); pasado eso el sitio
pide intentar más tarde. Un correo de dominio reservado para pruebas (`example.com/.org/.net`, `.test`, `.example`,
`.invalid`) crea un pedido o una solicitud **de prueba**: no llega a la app y se borra al día siguiente.

Cambios que se hacen en la consola SQL (todavía no hay pantalla para esto):

```sql
update tabaco_web.ajustes set pedidos_abiertos = false;          -- deja de aceptar pedidos (la cesta se conserva)
update tabaco_web.ajustes set estados = '{FL,GA}';               -- estados a los que se entrega
update tabaco_web.productos set precio_centavos = 4200 where sku = 'CIG-053';
update tabaco_web.productos set activo = false where sku = 'CIG-053';   -- deja de venderse (el sitio lo muestra agotado)
```

## El asistente («Ayuda», `tabaco_14_asistente.sql` y la función de borde `tabaco-asistente`)

El botón de ayuda (el signo de pregunta de arriba) contesta cómo se usa la app, según el rol. Nunca ve datos de la
empresa ni cambia nada.

- **Lo que sabe** está en `app-gestion/src/asistente/conocimiento.ts`: una ficha por pantalla o tarea, con los roles que
  la ven. Al compilar sale como `gestion/asistente.json`, público, y la función del servidor lo lee de ahí: publicar la
  app pone al día al asistente. Una prueba falla si una ficha nombra un botón que ya no existe o si falta una pantalla.
- **Cada pregunta**: la app busca las fichas que tocan y llama a `tabaco-asistente` con la sesión de la persona. La
  función pide turno a la base (`tabaco_asistente_turno`: rol y tope) y le pasa a la IA solo las fichas de ese rol.
- **Topes**: 40 al día por persona y 200 entre todos. Se guarda cuántas, nunca qué preguntaron (30 días).
- **La IA** es la de Groq, plan gratis: secreto `TABACO_GROQ_KEY` si existe; si no, `GROQ_API_KEY`, el que usan los
  asistentes de las otras apps del proyecto (comparten cupo).
- **Sin señal, sin cupo o si la IA falla**, contesta la guía guardada en el teléfono y lo dice.
- La función se publica sin la comprobación de sesión de la puerta (`verify_jwt: false`): la hace la base.

## Lo que falta

1. **Fase 3 · locales:** que cada local entre con su cuenta (pedir, ver sus cuentas y sus contratos). Hasta entonces,
   la invitación de un local no se muestra.
2. **Probar con dos teléfonos de verdad**, uno de Administración y uno de un vendedor (la app y el servidor ya están
   probados con un servidor de mentira y con pruebas SQL en el de verdad).
3. **Mudanza** al proyecto propio cuando el cliente pague (`MUDANZA.md`).
4. Lo demás de la fase 2 que quedó afuera está en `docs/PENDIENTES.md` («Vendedores con cuenta»).
5. ~~Aplicar `tabaco_9` y `tabaco_10`~~: **aplicadas el 9 de diciembre de 2026** (pagos de vendedor y mapa
   compartido), junto con una corrección de datos de 10 locales (dejó 10 líneas en la auditoría, «Corrección de datos»).
6. ~~Aplicar `tabaco_11`~~: **aplicada el 10 de diciembre de 2026** (el enlace de la fábrica, Ronda 11); se comprobó
   después que solo `tabaco_envio_ver` y `tabaco_envio_guardar` responden sin sesión y que las tablas nuevas no se leen.
7. ~~Aplicar `tabaco_12`~~: **aplicada el 10 de diciembre de 2026** (la cuenta de la fábrica, Ronda 12); se comprobó
   después que las reglas de rol aceptan «fabrica», que las funciones internas no las llama nadie desde fuera, que
   `tabaco_fabrica_*` piden sesión y que no cambió ninguna cuenta ni lista.
8. ~~Aplicar `tabaco_13`~~: **aplicada el 11 de diciembre de 2026** (revisión de seguridad, `docs/SEGURIDAD.md`):
   depósito solo con WebP, JPEG, PNG y PDF de hasta 10 MB, freno de intentos en «Consultar un pedido», auditoría del
   servidor (`tabaco.auditoria`) y alertas por ntfy (sin tema todavía: lo pone Juan). Se comprobó después, leyendo:
   las mismas 12 funciones sin sesión, ninguna tabla abierta, RLS y `search_path` fijo en todas, las 7 anotaciones
   puestas y las dos tareas diarias (copia y limpieza).

## Riesgos que conviene tener presentes

- **El mapa compartido no pide contraseña** (`tabaco_mapa_ver` responde a `anon`): el código del link es la llave. Con
  él se ve nombre, tipo, dirección, punto y zona de los locales por visitar de un mercado, nada más. Vence (30 días si
  no se elige otra cosa) y se anula desde la app.
- **El enlace de la fábrica tampoco pide contraseña** (`tabaco_envio_ver` y `tabaco_envio_guardar` responden a `anon`):
  quien tenga el link ve el código del envío y la lista que escribió la fábrica, y la puede cambiar mientras la
  importación no se esté recibiendo. No ve productos, precios, costos, clientes ni otros envíos, y lo que escribe queda
  aparte (`tabaco.listas_fabrica`): no toca la importación hasta que Administración la revisa y la guarda. Hasta 5,000
  filas y 1 MB por guardada; vence (30 días si no se elige otra cosa) y se anula desde la app.

- **La dirección del servidor y su llave pública van dentro de la app publicada.** Es así en toda app web con
  Supabase y no abre nada por sí sola: lo que protege los datos son las cuentas y las funciones `tabaco_*`.
- **Mismo sitio, mismo almacenamiento.** Todas las páginas de `rengifojjrr.github.io` comparten el almacenamiento del
  navegador, también la sesión guardada. Con un dominio propio para el programa eso se cierra.
- **Las copias automáticas viven en el mismo proyecto**: cubren errores, no la pérdida del proyecto. Hasta que Juan arme
  la copia cifrada fuera de Supabase (`docs/SEGURIDAD.md`, punto 14), una copia al mes en el teléfono («Bajar una
  copia»).
- **El freno de «Consultar un pedido» es por referencia y por correo**: quien insista con la referencia de otro la deja
  bloqueada 15 minutos para su dueño (que igual tiene el enlace del pedido en su correo). Se prefirió a dejarla
  abierta a que la adivinen.
- **Un vendedor manda cifras de sus propias ventas.** El servidor le impide ver o tocar lo ajeno, los costos, los pagos
  y las condiciones de sus locales, pero las cantidades y precios de lo que él reporta, y sus comisiones, salen de su
  teléfono. Alguien con conocimientos técnicos podría mandarlas cambiadas. Los controles: «Comisiones por revisar» antes
  de pagar, el local que paga su liquidación (si se le cobra de más, reclama) y que cada registro guarda en el servidor
  quién lo escribió (`actualizado_por`).
- **Las funciones del sitio web las puede llamar cualquiera**, igual que el sitio. Por eso cada una valida todo y no
  devuelve nada ajeno, y el freno de 10 minutos limita cuántos avisos puede generar una avalancha. Lo que no evita:
  que alguien mande pedidos con datos inventados. Por eso son «por confirmar» y nadie despacha sin hablar con el
  cliente.
- **Un vendedor sabe cuántos locales hay.** Los locales que no son suyos le llegan como borrados: sin nombre ni datos,
  solo su código al azar (`loc…`). No sabe cuáles son ni dónde están, pero sí cuántos.

## Cómo se cambia el servidor (desde el 3 de diciembre de 2026)

1. Todo cambio de estructura o de datos es un archivo nuevo en `app-gestion/supabase/migrations/`
   (`tabaco_<n>_<qué>.sql`), con su prueba en `app-gestion/supabase/pruebas/` (mismo nombre).
2. Se prueba en un **Postgres local desechable**, sin tocar Supabase: `npm run db:probar` (desde `app-gestion/`).
   Crea un Postgres vacío, le pone lo mínimo de Supabase que usan las migraciones (`00_supabase_simulado.sql`: roles
   `anon`/`authenticated`, `auth`, `storage`, `cron`, `extensions`), aplica **todas** las migraciones desde cero y corre
   cada prueba dentro de una transacción que se deshace. Las pruebas usan `prueba.ok(condición, «qué»)`: la primera que
   no se cumple detiene todo. Necesita Postgres instalado (el contenedor de Claude ya lo trae).
3. Al terminar la tarea se aplica al servidor **sin esperar confirmación** (lo pidió el dueño el 9 de diciembre de
   2026; antes se esperaba «aplica»), en las menos llamadas posibles, y se avisa qué cambió. Si se tocan o borran datos
   reales, o cobros, liquidaciones o comisiones, el aviso dice exactamente qué filas, en el mismo mensaje.

Lo que el Postgres local no imita: las políticas internas de Supabase (`storage` es una tabla simple), la API y
pg_cron de verdad (la tarea solo queda anotada en `cron.job`). Para eso sigue haciendo falta mirar el servidor.

## Pruebas hechas

- **Revisión de seguridad, en el Postgres local** (11/12; detalle en `docs/SEGURIDAD.md`):
  `tabaco_seguridad_acceso.sql` (quién ejecuta qué, exacto; 13 operaciones de Administración rechazadas para cada
  otro rol; `role: admin` en los metadatos no sirve; nada ajeno por id; el precio lo pone el servidor; textos de
  inyección SQL en cada filtro público), `tabaco_13_seguridad.sql` (freno de intentos, depósito, auditoría, alertas y
  retención; falla sin la migración), `paralelo.sh` (50 pedidos o aceptaciones a la vez: uno solo) y
  `tabaco_copias_simulacro.sql` (copia, desastre y restauración idéntica).

- **En el Postgres local** (`npm run db:probar`): las 8 migraciones entran desde cero; `tabaco_5_vendedores_pruebas.sql`
  (36 comprobaciones, las mismas que en el servidor de verdad) y `tabaco_8_sin_fecha_de_nacimiento.sql` (23: sin la
  casilla 21+ no hay pedido; con ella y sin fecha, sí; no se guarda ni se pasa a la app ninguna fecha; la fecha que
  mande un sitio viejo se ignora; doble clic, destino, total cambiado, correo de prueba y permisos de `anon`). Se
  comprobó que la del 8 falla con la función anterior.
- **Ronda 8, en el Postgres local** (`tabaco_9_pagos_de_vendedor.sql`, 18 comprobaciones; aplicada el 9/12 en el servidor de
  verdad): el servidor dice que acepta pagos de vendedor; un abono de su venta deja la factura en «parcial» y le
  devuelve el costo a las líneas; la factura antes que el pago también cuadra; si dice «pagada» con un pago de 10,
  queda en lo que dicen los pagos; se rechazan el pago de más, el de la venta de otro vendedor, el de una venta rápida,
  el anotado a nombre de otro, cambiar o anular un pago, borrarlo, el de una venta anulada y cambiar el total; pagar lo
  que falta la deja «pagada» con su día; un pago anulado por Administración deja de contar y no se borra; una factura
  nueva que llega pagada se sigue rechazando. La migración entra limpia también si se corre dos veces.
- **Mapa compartido, en el Postgres local** (`tabaco_10_mapa_compartido.sql`, 27 comprobaciones; aplicada el 9/12 en el
  servidor de verdad): el servidor dice que lo sabe hacer; Administración crea un link (el nombre recortado, un código
  de 48 letras) y se guarda la huella, nunca el código; se rechazan un mercado que no existe, 400 días y un nombre
  vacío; un vendedor no crea, no lista ni anula; sin sesión, `ver` devuelve solo los locales por visitar de ese mercado
  con solo nombre, tipo, dirección, punto y zona, y solo las zonas de ese mercado; un código inventado no abre; sin
  sesión no se listan ni se crean links ni se lee la tabla; las vistas se cuentan; la lista no trae el código; un link
  anulado o vencido ya no abre.
- **El enlace de la fábrica, en Postgres** (`tabaco_11_envio_de_la_fabrica.sql`, 31 comprobaciones; corridas el 10/12
  en PGlite —Postgres en WebAssembly— con todas las migraciones desde cero y las pruebas 5, 8, 9 y 10 también en verde,
  porque la Mac no tiene Postgres para `correr.sh`): el servidor dice que lo sabe hacer; Administración crea el link de
  una importación en tránsito (código de 48 letras, solo su huella guardada); se rechazan un tostado de café, una
  importación ya recibida, un nombre vacío y 400 días; un vendedor no crea ni lee; sin sesión, `ver` da el código del
  envío y para quién, y nada más de la importación; un código inventado no abre; guardar a medias suma bien y limpia
  el texto; se rechazan cero mazos, mazos con decimales, una fila sin bulto, una columna que no conoce (costo) y avisar
  sin bultos; marcarla lista; sin sesión no se lee la tabla; la importación no cambia; Administración ve el resumen, la
  lista entera y la marca cargada; al confirmar bultos ya no se guarda; anulado y vencido no abren ni guardan.
- **La cuenta de la fábrica, en Postgres** (`tabaco_12_cuenta_de_la_fabrica.sql`, 36 comprobaciones; corridas el
  10/12 en PGlite con todas las migraciones y las pruebas 5, 8, 9, 10 y 11 también en verde): el servidor dice que la
  acepta; Administración invita a la fábrica atada a un proveedor (y se rechazan un proveedor de más de 120 letras y
  un rol que no existe); al aceptar, la cuenta queda con su proveedor; con su cuenta ve solo la importación abierta de
  su proveedor (ni el café, ni la recibida, ni la de otro proveedor) y nada de costos, productos ni proveedores;
  guarda a medias y la marca lista; no guarda en la de otro proveedor ni con columnas que no conoce; no baja ni sube
  nada del programa, no usa lo de Administración, no ve las cuentas ni lee la tabla; sin proveedor ve todas las
  abiertas; un vendedor no entra a lo de la fábrica; Administración ve quién la llenó; el enlace sigue guardando y
  entonces la firma el enlace; al confirmar ya no la cambia; una cuenta apagada no entra.
- **En el servidor de verdad** (con usuarios simulados y todo deshecho al final): alguien con sesión de otra app no ve ni
  escribe nada y no puede leer las tablas directo; sin sesión, solo responden «ver» y «aceptar» una invitación; el
  vendedor queda afuera en la fase 1; Administración guarda y lee; Dirección solo lee, no invita ni sube; la auditoría
  no se cambia ni se borra; una tanda con un error no deja nada a medias; lo no confirmado no sale al traer; la bajada
  por tandas devuelve cada transacción entera y no repite nada; una invitación crea la cuenta (marcada como del
  programa) con su contraseña, no se usa dos veces, no acepta contraseñas cortas, no sirve para otro correo y no toca
  una cuenta de otra app; en el depósito, alguien de otra app no sube ni ve archivos y Administración sí.
- **Copias** (en el servidor de verdad, dentro de una transacción que se deshizo al final): restaurar devuelve un local
  cambiado y una zona borrada, y marca como borrado lo creado después; dos «vaciar» seguidos hacen una sola copia
  previa; nadie de afuera ni con sesión de la app puede hacer ni restaurar copias, y la app solo puede ver la última.
- **Vendedores** (`supabase/pruebas/tabaco_5_vendedores_pruebas.sql`, 36 comprobaciones en el servidor de verdad, todo
  deshecho al final; corrida el 19 de noviembre de 2026, todas bien): lo que ve un vendedor (su local entero, el de otro
  como borrado, productos y lotes sin costo, su movimiento entero y el del almacén a otro local sin decir cuál, nada de
  las ventas de otro, solo su comisión y su conversación, Administración sin correo, el otro vendedor nada, sin
  auditoría ni listas, solo las fotos que le tocan); lo que guarda y lo que se le rechaza (visita a su local sí y al de
  otro no; pausar su local, bajar el precio del base, cambiar el crédito, un prospecto ajeno, un producto, borrar, un
  movimiento de otro local y una comisión pagada: no); el servidor le pone el costo del lote a su venta y a él le vuelve
  sin costo; Dirección no guarda; invitar a un vendedor (y no a uno que no existe); y con los datos de verdad ya
  guardados, que un vendedor baja solo locales borrados, ningún costo, ni auditoría ni otros vendedores, y que
  Administración sigue bajando todo con costos.
- **En la app, sin internet** (`tests/servidor-falso.ts`, un servidor de mentira con las mismas reglas):
  `tests/unit/servidor-sync.test.ts` (entrar, primera conexión en sus tres casos, subir y bajar con fotos, borrar,
  quién gana, sin señal, token vencido, cuenta quitada, rechazos, tandas, vaciar e invitaciones) y
  `tests/e2e/servidor.spec.ts` (tres navegadores: entrar, cargar, que el otro lo vea, invitar a Dirección, la primera
  conexión con datos propios y cerrar sesión). Vendedores: `tests/unit/servidor-vendedor.test.ts` (entra y ve solo lo
  suyo sin costos; su venta se costea en el servidor; un rechazo no frena lo demás; un local reasignado llega con sus
  visitas y uno quitado se borra; cambiar de cuenta con cambios sin subir no deja; Administración invita y el vendedor
  acepta), `tests/unit/revisar-comisiones.test.ts` (comisiones por revisar) y `tests/e2e/vendedor-servidor.spec.ts`
  (un vendedor entra en el navegador: ve sus locales, el de otro no se abre, y en la base del teléfono no hay ni un
  local ajeno ni un costo).
