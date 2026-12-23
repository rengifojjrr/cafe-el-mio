# Seguridad (revisión del 11 de diciembre de 2026)

Revisión de los 16 puntos del «prompt maestro de seguridad» sobre lo de este repo que es del programa de Tabaco:
la app de gestión (`app-gestion/`, publicada en GitHub Pages bajo `/gestion/`), su parte del servidor (esquemas
`tabaco` y `tabaco_web` y funciones `public.tabaco_*` en el proyecto de Supabase compartido) y la tienda
(`sitio-web/`, en Vercel). La web de marca de la raíz y el programa del Café (en espera) no se tocaron.

Reglas que se siguieron:

- **Cada arreglo con su prueba**, que falla antes del arreglo y pasa después.
- **En Supabase**, solo lo del prefijo `tabaco`, y siempre como migración con su prueba.
- **Las pruebas** van contra un Postgres local desechable (`app-gestion/supabase/pruebas/correr.sh`) o contra
  servidores de prueba. Con producción solo hubo consultas de lectura, más la migración 13 aplicada.
- **El repo es público**, y la app también: todo lo que llega al navegador lo puede ver cualquiera.

Estados de la tabla:

- **bien**: ya estaba bien, y hay una prueba que lo demuestra.
- **arreglado**: fallaba, se arregló en esta revisión y tiene prueba.
- **falta algo de Juan**: lo que queda es configuración del proyecto compartido o de cuentas que solo Juan puede tocar.

## Los 16 puntos

| # | Punto | Estado | Prueba que lo demuestra | Qué falta |
|---|---|---|---|---|
| 1 | **IDOR** (ver lo de otro cambiando un id) | bien | `app-gestion/supabase/pruebas/tabaco_seguridad_acceso.sql`, «punto 1»: un vendedor no abre las fotos ni los archivos de otro, ni los suyos por la ruta del depósito; el local de otro le llega como «borrado» y sin datos; códigos de mapa y de envío inventados no abren nada. En la tienda: `sitio-web/tests/unit/commerce.test.ts` («nadie abre un pedido ajeno sin su enlace») y `tests/e2e/f-compra.spec.ts` («el pedido de otra persona no se puede ver»). | — |
| 2 | **Subir de rango** (`role: admin` en los datos de la cuenta) | bien | `tabaco_seguridad_acceso.sql`, «punto 2»: con `role: admin` en los metadatos sigue siendo vendedor; no puede escribir en `tabaco.cuentas` ni invitarse; la invitación de otro correo no vale; un admin desactivado deja de serlo. El rol sale solo de `tabaco.cuentas`, nunca del token. | — |
| 3 | **Pantallas de administración** sin validar en el servidor | bien | `tabaco_seguridad_acceso.sql`, «punto 3»: 13 operaciones de Administración rechazadas (42501) para sin sesión, cuenta de otra app, vendedor, Dirección, fábrica y vendedor con metadatos de admin; `traer`, `aplicar` y `copias`, igual. La app es estática: las pantallas se pueden abrir, pero los datos solo salen de funciones que miran el rol. | — |
| 4 | **Llaves de API** en el código que llega al navegador | bien (más una barrera nueva) | En el navegador solo está la llave pública (`sb_publishable_…`), que no abre nada sola. La tienda no manda ninguna (`NEXT_PUBLIC_` no se usa; revisado en su build). Nuevo: `app-gestion/scripts/revisar-secretos.mjs` (`npm run seguridad:secretos`) con su prueba `tests/unit/revisar-secretos.test.ts` (detecta cada tipo de llave y pasa con las permitidas), el aviso antes de cada commit (`.githooks/pre-commit`) y gitleaks en GitHub (`.github/workflows/seguridad.yml`, en verde). | Activar el aviso en su copia del repo (abajo). |
| 5 | **`.env` en el historial** de git | arreglado | Revisados los 54+ commits con gitleaks 8.21.2 y con el escáner propio (`--historial`): **nunca se subió un secreto**, nada que rotar. Lo que fallaba: el `.gitignore` de la raíz no ignoraba `.env`. Arreglado (commit `63032bc`); la prueba de `revisar-secretos.test.ts` falla sin esa línea. | — |
| 6 | **Precio que pone el cliente** | bien | `tabaco_seguridad_acceso.sql`, «punto 6»: un pedido que dice costar 1 centavo vuelve como «el precio cambió» con el total de verdad (8000); sin total, se guarda al precio del servidor. En la tienda: `commerce.test.ts` («importes del servidor», «precio cambiado»). | — |
| 7 | **Webhook de pago falsificado** | bien | Hoy la tienda no cobra en línea (pago «manual»): el webhook no existe en producción (responde 404). El de prueba pide firma HMAC comparada en tiempo constante, no repite un evento y rechaza un importe distinto: `commerce.test.ts`, «el webhook exige firma y no repite eventos». | Si un día se cobra con Stripe o Square: firma del proveedor y sus dominios en la política de contenido (está anotado en `sitio-web/src/middleware.ts`). |
| 8 | **Carreras** (50 a la vez → 1 éxito) | bien | `app-gestion/supabase/pruebas/paralelo.sh`: 50 pedidos a la vez con la misma clave dan 1 pedido y la misma referencia; 50 aceptaciones a la vez de una invitación dan 1 cuenta y 49 «ya no vale». | — |
| 9 | **Fuerza bruta** (20 fallos → bloqueo, contar antes de comprobar) | arreglado (lo nuestro y las contraseñas filtradas) / falta algo de Juan (opcional: el límite del inicio de sesión) | «Consultar un pedido» no tenía freno en el servidor. Migración `tabaco_13_seguridad.sql`: cada intento se anota antes de comprobar. Bloquea con más de 10 fallos en 15 minutos por referencia o por correo, más de 30 en un día o más de 100 de todos en 10 minutos, y avisa una sola vez. Prueba: `tabaco_13_seguridad.sql` (20 fallos bloquean hasta el par correcto, otras referencias siguen, ventanas de tiempo, freno general); falla sin la migración. Los enlaces (invitación, mapa, envío) llevan 24 bytes al azar: no se adivinan. **Contraseñas filtradas** (arreglado el 11/12): al aceptar una invitación, la app pregunta a Pwned Passwords si la contraseña nueva salió en alguna filtración (viajan solo 5 caracteres de su huella SHA-1, nunca la contraseña) y, si salió, no la manda al servidor. Prueba: `app-gestion/tests/unit/clave-filtrada.test.ts`, `servidor-sync.test.ts` («una contraseña de las filtradas no llega al servidor») y `tests/e2e/servidor.spec.ts` (la pantalla la rechaza con la política de contenido puesta); fallaban antes. | El inicio de sesión con contraseña lo frena Supabase Auth (30 intentos cada 5 minutos por conexión, si sigue lo de fábrica): no tiene bloqueo por cuenta y el plan gratis no permite agregarlo. Ver «Supabase Auth» abajo. |
| 10 | **Inyección de instrucciones a una IA** | bien (23/12) | Desde el 23/12 la app tiene un asistente («Ayuda»). No ve datos de la empresa ni tiene herramientas: solo la guía publicada, así que convencerlo no da acceso a nada. El rol sale de la base (`tabaco_asistente_turno`), no del teléfono; las fichas de otro rol se descartan; sin cuenta activa no contesta; 40 preguntas al día por persona y 200 entre todos; correos y tiras de 8 cifras o más se tapan antes de salir; la pantalla a la que manda se valida contra las de ese rol; la respuesta se pinta como texto. Pruebas: `asistente-servidor.test.ts`, `asistente-conocimiento.test.ts`, `tabaco_14_asistente.sql`. | Lo que la gente escribe pasa por Groq (plan gratis): no escribir datos privados; la hoja lo avisa. |
| 11 | **XSS guardado** | arreglado | El marcador del mapa metía el estado y el tamaño del local en el HTML sin escapar: `app-gestion/tests/unit/mapa-marcadores.test.ts` prueba 5 ataques en cada dato (fallaba en los locales). Política de contenido (CSP) **sin scripts en línea ni eval**: en la app, al compilar (`vite.config.ts`); en la tienda, con un nonce nuevo por página (`sitio-web/src/middleware.ts`, sin `'strict-dynamic'`, que dejaba correr un script armado con `createElement`). Pruebas: `app-gestion/tests/e2e/seguridad.spec.ts` (la política está; un script metido no corre; un local llamado `<img onerror=…><script>…` se ve como texto en la ficha, la lista y el mapa; la app no choca con su política) y `sitio-web/tests/unit/seguridad-csp.test.ts` más `tests/e2e/g-seguridad.spec.ts` (todas las páginas con la política; la cesta funciona; un script metido no corre). | Ver «Lo que no se pudo cerrar» (marcos). |
| 12 | **Subir un web-shell** | arreglado | El depósito aceptaba SVG (puede llevar código) y no tenía tope. Ahora: solo WebP, JPEG, PNG y PDF, hasta 10 MB (migración 13), y la app mira los **bytes** del archivo, no su nombre ni el tipo que dice traer. `app-gestion/tests/unit/archivos.test.ts`: `.php`, `.html`, `.svg` (y uno con espacios delante) renombrados a `.jpg` se rechazan sin salir del teléfono; lo bueno sube con su tipo real. `tests/unit/red-fiscal.test.ts`: lo mismo en los documentos del local. `tabaco_13_seguridad.sql`: los tipos del depósito. | — |
| 13 | **Inyección SQL** | bien | `tabaco_seguridad_acceso.sql`, «punto 13»: 7 textos de ataque en cada filtro público; las tablas siguen intactas; ninguna función arma SQL con texto (`EXECUTE` dinámico). En la tienda local, las consultas van con parámetros (`?`). | — |
| 14 | **Copias** (programadas, cifradas, fuera del proveedor, simulacro) | bien (dentro de Supabase) / falta algo de Juan (fuera) | Copia diaria a las 08:17 UTC (pg_cron), 30 días; hoy hay 32 copias (desde el 12/11). **Simulacro del 11 de diciembre de 2026**: en la base local, `tabaco_copias_simulacro.sql` (copia → desastre → restauración idéntica, auditoría intacta, deshacer posible); en producción, solo lectura: la copia 35 (11/12, 08:17 UTC) guarda los 1585 registros y su huella (md5) es igual a la de los 1585 que no cambiaron desde entonces; 10 son posteriores. | Las copias viven en el mismo proyecto y sin cifrar aparte: una copia **cifrada y fuera de Supabase** (abajo). |
| 15 | **Registros y alertas** | arreglado / falta algo de Juan (el tema de las alertas) | No había auditoría en el servidor. Migración 13: tabla `tabaco.auditoria`, que nadie toca desde fuera. Anota altas, roles, accesos y bajas de cuentas, invitaciones, enlaces (sin el token), copias y restauraciones, cobros, facturas, roles de usuarios y pedidos de la tienda. Alertas por ntfy (cuenta admin nueva, restauración, bloqueo por intentos) sin nombres ni correos. Retención: 400 días la auditoría y 2 días los intentos (tarea diaria). Prueba: `tabaco_13_seguridad.sql`. Los inicios de sesión quedan en los registros de Supabase Auth. | Poner el tema de ntfy (abajo); sin tema, las alertas quedan anotadas pero no salen. |
| 16 | **Asesor de Supabase** (filtrado a lo nuestro) | bien | 0 errores. Los avisos que quedan son a propósito: 14 «RLS sin políticas» (se entra solo por funciones); 12 funciones que responden sin sesión (las puertas públicas: invitación, mapa, envío, tienda; cada una valida su token o las reglas de la tienda); 32 con sesión que miran el rol dentro. No se escondieron con envoltorios: la prueba es la lista exacta de `tabaco_seguridad_acceso.sql` (anon ejecuta exactamente esas 12; ninguna tabla abierta; RLS en todas; `search_path` fijo en todas; depósito privado). | El aviso de contraseñas filtradas es del proyecto entero y en el plan gratis no se puede apagar; a Tabaco no le aplica (ver «Supabase Auth» abajo). |

## Lo que tiene que hacer Juan a mano

1. **Supabase → Authentication (opcional)**: si quiere, bajar en *Rate Limits* «sign ups and sign ins» de 30 a 15
   cada 5 minutos. Es del proyecto compartido (vale para todas las apps) y gana poco. **No** encender CAPTCHA:
   deja sin entrar a todas las apps del proyecto, esta incluida. La protección de contraseñas filtradas pide el plan
   Pro y a Tabaco no le serviría: se resolvió en la app (ver «Supabase Auth» abajo).
2. **Alertas**: elegir un tema de ntfy largo y difícil de adivinar (quien lo sepa ve las alertas), suscribirse en el
   teléfono con la app ntfy y ponerlo en la consola SQL del proyecto:
   `update tabaco.alertas set ntfy_tema = '<el tema>';`
3. **Copia fuera de Supabase, cifrada**: por ejemplo, una vez por semana un `pg_dump` de los esquemas `tabaco` y
   `tabaco_web`, cifrado (age o gpg) y guardado fuera del proveedor (su computadora, Drive, Backblaze). La cadena de
   conexión es un secreto: nunca en este repo, que es público. Después, restaurarla una vez en una base de prueba y
   anotar la fecha aquí. Hasta entonces, una copia al mes desde la app («Bajar una copia») es lo mínimo.
4. **En su copia del repo**: `git config core.hooksPath .githooks`, para que el aviso de secretos corra antes de
   cada commit (en GitHub ya corre solo).
5. **Nada que rotar**: no se encontró ningún secreto expuesto, ni hoy ni en el historial.
6. **Lo compartido que no se tocó**: los permisos por omisión de `public` (Supabase da ejecutar a `anon` en cada
   función nueva; las nuestras se lo quitan una por una) y extensiones instaladas en `public` por otras apps. Si un día
   el proyecto es solo de Tabaco (`docs/MUDANZA.md`), conviene cerrarlos.

## Supabase Auth (revisado el 11/12, con permiso de Juan)

Lo que pedía la lista: contraseñas filtradas, límites de intentos y CAPTCHA. Lo que se encontró:

- **Contraseñas filtradas**: el ajuste de Supabase («leaked password protection») es solo del plan Pro, y la
  organización está en el gratis. Pero además **no cubriría a Tabaco**: las contraseñas del programa no pasan por
  Supabase Auth, las guarda nuestra función `tabaco_invitacion_aceptar` (con su mínimo de 8 caracteres). Por eso se
  arregló en la app: antes de aceptar una invitación pregunta a Pwned Passwords con 5 caracteres de la huella SHA-1
  de la contraseña (k-anonimato: la contraseña no sale del teléfono) y, si salió en filtraciones, pide otra sin
  llamar al servidor. Si no hay red o el servicio no contesta en 4 segundos, deja pasar: no frena una invitación.
  Quien se saltara la revisión a propósito solo debilitaría su propia cuenta. El aviso del asesor de Supabase
  seguirá saliendo: es del proyecto entero y no se puede apagar sin pagar el plan Pro.
- **Límites de intentos**: el inicio de sesión va directo a Supabase Auth, que limita por conexión (de fábrica, 30
  intentos cada 5 minutos) y no bloquea por cuenta. No hay cómo poner nuestro freno delante sin un servidor propio,
  y el «hook» de intentos de contraseña es de planes pagos. Desde esta sesión no se pueden leer ni cambiar esos
  límites: no hay herramienta para la configuración de Auth y la API de administración pide un token que da
  control de toda la cuenta de Supabase. Bajarlos a la mitad gana poco (un ataque desde muchas conexiones no se
  entera) y afecta a todas las apps del proyecto: queda como opcional para Juan.
- **CAPTCHA**: no conviene. En Supabase es todo o nada para el proyecto: una vez encendido, todo inicio de sesión,
  alta y recuperación sin la ficha del CAPTCHA se rechaza, así que dejaría sin entrar a las otras apps del proyecto
  y a esta misma hasta cambiarlas todas, y pide una cuenta en Cloudflare Turnstile o hCaptcha. Para un programa
  con unas pocas cuentas, invitadas una por una, no compensa.

## La tienda en Vercel no se publicaba (arreglado el 11/12)

Desde el 10 de diciembre todas las publicaciones de la tienda salían en ERROR antes de compilar: el «Ignored Build
Step» (`git diff --quiet ${VERCEL_GIT_PREVIOUS_SHA:-HEAD^} HEAD -- .`) comparaba con la última versión publicada,
que quedó 25 commits atrás y ya no entraba en el clon corto de Vercel (`fatal: bad object`). Seguía en línea la
versión vieja. Ahora el paso es
`P=${VERCEL_GIT_PREVIOUS_SHA:-HEAD^}; git cat-file -e "$P^{commit}" 2>/dev/null || exit 1; git diff --quiet "$P" HEAD -- .`
(si no encuentra la versión anterior, compila), con permiso de Juan. Se volvió a publicar `main` (994f914): en
producción, `/es`, `/es/catalogo`, `/en/catalog`, `/es/marcas` y `/es/empresa` responden con la política de contenido
y un nonce, cargan en Chrome sin ningún bloqueo de la política ni errores de consola (revisado solo mirando: sin
cestas ni pedidos). Con esto también quedaron en línea las rondas 11 y 12 de la tienda.

## Lo que no se pudo cerrar (y por qué)

- **La app en un marco ajeno (clickjacking)**: GitHub Pages no deja poner cabeceras, y `frame-ancestors` no funciona
  desde un `<meta>`. La tienda sí lo tiene (`frame-ancestors 'self'`). En la app el riesgo es bajo: la sesión vive en
  el almacenamiento del navegador, y Chrome, Safari y Firefox le dan a una página metida en el marco de otro sitio un
  almacenamiento aparte, así que ahí no hay sesión que aprovechar. Se cierra del todo con la mudanza a un sitio que
  permita cabeceras.
- **Las fotos y los PDF no entran en la copia diaria**: no se borran nunca del depósito (así un registro restaurado
  encuentra su archivo), pero si se pierde el proyecto se pierden con él. Hoy el depósito tiene 0 archivos. La copia
  de Juan (punto 3) debería incluirlos cuando haya.
- **El freno de «Consultar un pedido» es por referencia y por correo, no por persona**: alguien que intente mucho con
  la referencia de otro puede dejarla bloqueada 15 minutos para su dueño, que igual recibe el enlace del pedido por
  correo. Se prefirió eso a dejarla abierta a que la adivinen.
- **Vercel en sus vistas previas** muestra una barra propia que la política de la tienda bloquea. En producción no
  aparece; no se agregó su dominio a propósito.

## Cómo volver a comprobarlo

```bash
cd app-gestion
npm run seguridad:secretos      # secretos en el repo y en todo el historial
bash supabase/pruebas/correr.sh # migraciones desde cero + pruebas SQL (acceso, freno, auditoría, carreras, simulacro)
npm test                        # pruebas de la app (archivos, mapa, escáner)
npm run build && npx playwright test tests/e2e/seguridad.spec.ts --trace off
cd ../sitio-web && npm test && npx playwright test tests/e2e/g-seguridad.spec.ts
```

## Commits de esta revisión

Puntos 5 (`63032bc`), 4 (`1782709`, `04fc23e`, `a2e7010`), 16, 3, 2, 1, 6 y 13 (`e71f853`), 8 (`13949dc`), 9, 12 y 15
en el servidor (`c36e147`), 12 en la app (`668001d`), 14 (`46a29b5`) y 11 (el commit de la política de contenido).
