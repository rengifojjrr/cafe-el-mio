-- Seguridad (docs/SEGURIDAD.md, puntos 1, 2, 3, 6, 13 y 16): quién puede llamar a qué en el servidor.
--
-- · Matriz de permisos: anon solo entra por las 12 puertas públicas (enlaces con código y la tienda);
--   ninguna tabla se lee ni se escribe directo; toda función con permisos de dueño fija su search_path.
--   Una función nueva que se olvide de cerrar a anon hace fallar esta prueba (el simulador imita los
--   permisos por omisión de Supabase, que la dejarían abierta).
-- · Cada operación de Administración, llamada por anon, por un usuario de otra app del proyecto, por un
--   vendedor, por Dirección y por la fábrica: rechazada en el servidor (42501).
-- · El rol no sale del cliente: metadatos «role: admin», escribir la tabla de cuentas o invitarse a sí
--   mismo no dan Administración.
-- · Un vendedor no ve ni toca lo de otro (fotos del depósito, locales); un enlace o un pedido no abren otro.
-- · Inyección SQL: textos con «' or 1=1 --» y «'; drop table …» en cada filtro público no hacen nada.
-- · Precio: el total lo calcula el servidor; un total de 1 centavo no crea el pedido.
-- Datos inventados (zz-…, PRB-…, @example.com). La corre `correr.sh` dentro de una transacción que se deshace.

insert into tabaco_web.productos (sku, nombre, presentacion, precio_centavos, activo)
values ('PRB-SEG', 'Puro de prueba', 'Caja de 10', 4000, true);
update tabaco_web.ajustes set estados = '{FL}', envio_centavos = 0, pedidos_abiertos = true, edad_minima = 21;

do $$
declare
  v_admin uuid := gen_random_uuid();
  v_v1 uuid := gen_random_uuid();
  v_v2 uuid := gen_random_uuid();
  v_dir uuid := gen_random_uuid();
  v_fab uuid := gen_random_uuid();
  v_otra uuid := gen_random_uuid();
  v_meta uuid := gen_random_uuid();
  v_quien record;
  v_op record;
  st text;
  r jsonb;
  n integer;
  v_antes integer;
  v_tok text;
  v_cesta text := 'cesta_seguridad_000000000001';
  v_acceso text := repeat('b', 64);
  v_ref text;
  v_datos jsonb := jsonb_build_object('name', 'Cliente de Prueba', 'email', 'cliente@example.com', 'phone', '',
                                      'line1', '100 Test St', 'line2', '', 'city', 'Miami', 'state', 'FL', 'zip', '33101',
                                      'ageConfirm', true);
  v_publicas text[] := array['tabaco_envio_guardar', 'tabaco_envio_ver', 'tabaco_invitacion_aceptar', 'tabaco_invitacion_ver',
    'tabaco_mapa_ver', 'tabaco_web_ajustes', 'tabaco_web_cesta', 'tabaco_web_cesta_cambiar', 'tabaco_web_pedido',
    'tabaco_web_pedido_buscar', 'tabaco_web_pedido_ver', 'tabaco_web_solicitud'];
  v_malos text[] := array['''', ''' or 1=1 --', '''; drop table tabaco.registros; --', '%', 'x'' union select null --', E'\\', '";--'];
  v_malo text;
begin
  -- ---------- Gente de prueba ----------
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
  select '00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated', e, '', now(), now(), now(), am::jsonb, um::jsonb
    from (values (v_admin, 'seg.admin@example.com', '{"programa":"tabaco"}', '{}'),
                 (v_v1, 'seg.v1@example.com', '{"programa":"tabaco"}', '{}'),
                 (v_v2, 'seg.v2@example.com', '{"programa":"tabaco"}', '{}'),
                 (v_dir, 'seg.dir@example.com', '{"programa":"tabaco"}', '{}'),
                 (v_fab, 'seg.fab@example.com', '{"programa":"tabaco"}', '{}'),
                 (v_otra, 'seg.otra-app@example.com', '{"programa":"otra"}', '{}'),
                 (v_meta, 'seg.meta@example.com', '{"programa":"tabaco","role":"admin","rol":"admin"}', '{"role":"admin","rol":"admin","is_admin":true}')) t(u, e, am, um);
  insert into tabaco.cuentas (usuario, rol, usuario_app, nombre) values
    (v_admin, 'admin', 'zz-admin', 'Admin seg'),
    (v_v1, 'seller', 'zz-v1', 'Vendedor uno'),
    (v_v2, 'seller', 'zz-v2', 'Vendedor dos'),
    (v_dir, 'direccion', null, 'Dirección seg'),
    (v_fab, 'fabrica', 'Fábrica Prueba', 'Fábrica seg'),
    (v_meta, 'seller', 'zz-v3', 'Vendedor con metadatos');
  insert into tabaco.registros (tabla, id, datos) values
    ('users', 'zz-admin', '{"role":"admin","name":"Admin seg","active":true}'),
    ('users', 'zz-v1', '{"role":"seller","name":"Vendedor uno","active":true}'),
    ('users', 'zz-v2', '{"role":"seller","name":"Vendedor dos","active":true}'),
    ('stores', 'zz-loc1', '{"name":"Local uno","sellerId":"zz-v1","status":"activo"}'),
    ('stores', 'zz-loc2', '{"name":"Local dos","sellerId":"zz-v2","status":"activo"}'),
    ('photos', 'zz-ph2', '{"ownerType":"store","ownerId":"zz-loc2","archivo":"photos/zz-ph2"}'),
    ('arrivals', 'zz-imp', '{"id":"zz-imp","kind":"import","code":"IMP-ZZ-9","status":"transito","supplier":"Otra Casa","items":[]}');

  -- ---------- Punto 16: la matriz de permisos ----------
  perform prueba.ok((
    select array_agg(p.proname::text order by p.proname::text)
      from pg_proc p join pg_namespace s on s.oid = p.pronamespace
     where (s.nspname in ('tabaco', 'tabaco_web') or (s.nspname = 'public' and p.proname like 'tabaco\_%'))
       and has_function_privilege('anon', p.oid, 'execute')) = v_publicas,
    'matriz: anon solo puede llamar a las 12 puertas públicas (enlaces con código y la tienda)');
  perform prueba.ok((
    select coalesce(array_agg(p.proname::text order by p.proname::text), '{}')
      from pg_proc p join pg_namespace s on s.oid = p.pronamespace
     where s.nspname in ('tabaco', 'tabaco_web') and has_function_privilege('authenticated', p.oid, 'execute'))
    = array['es_admin', 'puede_leer', 'vendedor_sube_archivo', 'vendedor_ve_archivo'],
    'matriz: de las funciones internas, una cuenta solo usa las 4 que piden las reglas del depósito');
  perform prueba.ok(not has_schema_privilege('anon', 'tabaco', 'usage') and not has_schema_privilege('anon', 'tabaco_web', 'usage')
    and not has_schema_privilege('authenticated', 'tabaco_web', 'usage'), 'matriz: anon no entra a los esquemas del programa');
  perform prueba.ok(not exists (
    select 1 from pg_class c join pg_namespace s on s.oid = c.relnamespace
     where s.nspname in ('tabaco', 'tabaco_web') and c.relkind in ('r', 'v', 'm', 'p')
       and (has_table_privilege('anon', c.oid, 'select, insert, update, delete')
            or has_table_privilege('authenticated', c.oid, 'select, insert, update, delete'))),
    'matriz: ninguna tabla se lee ni se escribe directo (ni anon ni una cuenta)');
  perform prueba.ok(not exists (
    select 1 from pg_class c join pg_namespace s on s.oid = c.relnamespace
     where s.nspname in ('tabaco', 'tabaco_web') and c.relkind in ('r', 'p') and not c.relrowsecurity),
    'matriz: todas las tablas tienen RLS (sin políticas: solo se entra por las funciones)');
  perform prueba.ok(not exists (
    select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
     where (s.nspname in ('tabaco', 'tabaco_web') or (s.nspname = 'public' and p.proname like 'tabaco\_%'))
       and (p.proconfig is null or not ('search_path=""' = any (p.proconfig)))),
    'matriz: toda función del programa fija search_path vacío');
  perform prueba.ok((select not public from storage.buckets where id = 'tabaco-archivos'), 'matriz: el depósito de archivos es privado');
  perform prueba.ok(not exists (
    select 1 from pg_policies where schemaname = 'storage' and (qual ilike '%tabaco%' or with_check ilike '%tabaco%')
       and not ('authenticated' = any (roles))),
    'matriz: ninguna regla del depósito vale para anon');

  -- ---------- Punto 3: cada operación de Administración, rechazada para todos los demás ----------
  for v_quien in
    select * from (values ('anon', null::uuid), ('una cuenta de otra app', v_otra), ('un vendedor', v_v1),
                          ('Dirección', v_dir), ('la fábrica', v_fab), ('un vendedor con «role: admin» en sus metadatos', v_meta)) q(nombre, uid)
  loop
    for v_op in
      select * from (values
        ('invitar', 'select public.tabaco_invitar(''seg.x@example.com'', ''X'', ''admin'', null, 7)'),
        ('anular una invitación', 'select public.tabaco_invitacion_anular(gen_random_uuid())'),
        ('ver las cuentas', 'select public.tabaco_cuentas()'),
        ('quitar un acceso', format('select public.tabaco_cuenta_activa(%L, false)', v_v2)),
        ('crear un enlace del mapa', 'select public.tabaco_mapa_crear(''X'', ''houston'', 7)'),
        ('anular un enlace del mapa', 'select public.tabaco_mapa_anular(gen_random_uuid())'),
        ('ver los enlaces del mapa', 'select public.tabaco_mapa_enlaces()'),
        ('crear un enlace de la fábrica', 'select public.tabaco_envio_crear(''zz-imp'', ''X'', 7)'),
        ('anular un enlace de la fábrica', 'select public.tabaco_envio_anular(gen_random_uuid())'),
        ('ver los enlaces de la fábrica', 'select public.tabaco_envio_enlaces(''zz-imp'')'),
        ('cargar la lista de la fábrica', 'select public.tabaco_envio_lista(''zz-imp'')'),
        ('marcar usada la lista', 'select public.tabaco_envio_usada(''zz-imp'')'),
        ('ver la auditoría', 'select public.tabaco_auditoria()')) o(nombre, sql)
    loop
      if v_quien.uid is null then
        set local role anon;
        perform set_config('request.jwt.claims', '{}', true);
      else
        set local role authenticated;
        perform set_config('request.jwt.claims', json_build_object('sub', v_quien.uid, 'role', 'authenticated')::text, true);
      end if;
      begin
        execute v_op.sql;
        st := 'pasó';
      exception when others then get stacked diagnostics st = returned_sqlstate; end;
      reset role;
      perform prueba.ok(st = '42501', format('admin: «%s» rechazado para %s', v_op.nombre, v_quien.nombre));
    end loop;
  end loop;

  -- Bajar y subir datos del programa: ni anon, ni otra app, ni la fábrica.
  for v_quien in select * from (values ('anon', null::uuid), ('una cuenta de otra app', v_otra), ('la fábrica', v_fab)) q(nombre, uid) loop
    for v_op in select * from (values ('bajar datos', 'select public.tabaco_traer(0, 10)'),
                                      ('subir datos', 'select public.tabaco_aplicar(''[{"tabla":"stores","id":"zz-x","op":"guardar","datos":{}}]''::jsonb)'),
                                      ('ver las copias', 'select public.tabaco_copias()')) o(nombre, sql) loop
      if v_quien.uid is null then
        set local role anon;
        perform set_config('request.jwt.claims', '{}', true);
      else
        set local role authenticated;
        perform set_config('request.jwt.claims', json_build_object('sub', v_quien.uid, 'role', 'authenticated')::text, true);
      end if;
      begin
        execute v_op.sql;
        st := 'pasó';
      exception when others then get stacked diagnostics st = returned_sqlstate; end;
      reset role;
      perform prueba.ok(st = '42501', format('datos: «%s» rechazado para %s', v_op.nombre, v_quien.nombre));
    end loop;
  end loop;

  -- Y Administración sí pasa el control (no es que esté roto para todos).
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  for v_op in select * from (values ('ver las cuentas', 'select public.tabaco_cuentas()'), ('ver los enlaces del mapa', 'select public.tabaco_mapa_enlaces()'),
                                    ('ver la auditoría', 'select public.tabaco_auditoria()'), ('ver los enlaces de la fábrica', 'select public.tabaco_envio_enlaces(''zz-imp'')')) o(nombre, sql) loop
    begin
      execute v_op.sql;
      st := 'pasó';
    exception when others then get stacked diagnostics st = returned_sqlstate; end;
    perform prueba.ok(st = 'pasó', format('admin: Administración sí puede «%s»', v_op.nombre));
  end loop;
  reset role;

  -- ---------- Punto 2: el rol nunca sale del cliente ----------
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_meta, 'role', 'authenticated', 'user_metadata', json_build_object('role', 'admin'),
                                                             'app_metadata', json_build_object('role', 'admin'))::text, true);
  perform prueba.ok(not tabaco.es_admin() and public.tabaco_soy() ->> 'rol' = 'seller',
    'rol: «role: admin» en los metadatos y en el token no hace a nadie Administración');
  begin
    update tabaco.cuentas set rol = 'admin' where usuario = v_meta;
    st := 'cambiado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '42501', 'rol: un vendedor no puede escribir su rol en la tabla de cuentas');
  begin
    insert into tabaco.cuentas (usuario, rol, nombre) values (v_meta, 'admin', 'yo');
    st := 'creada';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '42501', 'rol: ni crearse otra cuenta de Administración');
  begin
    perform public.tabaco_invitar('seg.meta@example.com', 'Yo', 'admin', null, 7);
    st := 'invitado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '42501', 'rol: ni invitarse a sí mismo como Administración');
  reset role;
  -- Una invitación de Administración para otro correo no sirve con esta cuenta.
  insert into tabaco.invitaciones (token_hash, correo, nombre, rol, creada_por, vence_en)
  values (tabaco.huella('codigo-de-otro-0123456789abcdef'), 'otro.admin@example.com', 'Otro', 'admin', v_admin, now() + interval '1 day');
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_meta, 'email', 'seg.meta@example.com', 'role', 'authenticated')::text, true);
  begin
    perform public.tabaco_invitacion_enlazar('codigo-de-otro-0123456789abcdef');
    st := 'enlazada';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '42501', 'rol: la invitación de Administración de otro correo no se puede usar');
  perform prueba.ok(public.tabaco_soy() ->> 'rol' = 'seller', 'rol: después de todo eso, sigue siendo vendedor');
  reset role;
  -- Una cuenta de otra app del proyecto: no es nadie en el programa.
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_otra, 'role', 'authenticated')::text, true);
  perform prueba.ok(public.tabaco_soy() is null and not tabaco.es_admin() and not tabaco.puede_leer(),
    'rol: una cuenta de otra app del proyecto no tiene rol en el programa');
  reset role;
  -- Una cuenta de Administración sin acceso deja de serlo al momento.
  update tabaco.cuentas set activa = false where usuario = v_admin;
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform prueba.ok(not tabaco.es_admin() and public.tabaco_soy() is null, 'rol: Administración sin acceso ya no es Administración');
  reset role;
  update tabaco.cuentas set activa = true where usuario = v_admin;

  -- ---------- Punto 1: lo de otro, por id ----------
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_v1, 'role', 'authenticated')::text, true);
  perform prueba.ok(not tabaco.vendedor_ve_archivo('photos/zz-ph2'), 'IDOR: el vendedor uno no ve la foto del local del vendedor dos');
  perform prueba.ok(not tabaco.vendedor_ve_archivo('payments/zz-cualquiera') and not tabaco.vendedor_ve_archivo('../photos/zz-ph2'),
    'IDOR: ni otros archivos del depósito, ni con rutas raras');
  reset role;
  -- La foto la guardó el vendedor dos (el servidor anota quién guardó cada registro).
  perform set_config('request.jwt.claims', json_build_object('sub', v_v2, 'role', 'authenticated')::text, true);
  update tabaco.registros set datos = datos || '{"nota":"de v2"}' where tabla = 'photos' and id = 'zz-ph2';
  perform prueba.ok((select actualizado_por = v_v2 from tabaco.registros where tabla = 'photos' and id = 'zz-ph2'), 'IDOR: el servidor anota que la foto es del vendedor dos');
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_v1, 'role', 'authenticated')::text, true);
  perform prueba.ok(not tabaco.vendedor_sube_archivo('photos/zz-ph2'), 'IDOR: ni reemplazar la foto que subió el vendedor dos');
  reset role;
  -- Lo que baja a cada vendedor pasa por este filtro del servidor (tabaco_traer); las pruebas de la fase 2
  -- (tabaco_5_vendedores_pruebas.sql) lo cubren tabla por tabla.
  r := tabaco.para_vendedor('stores', 'zz-loc2', (select datos from tabaco.registros where tabla = 'stores' and id = 'zz-loc2'), false,
                            'zz-v1', tabaco.locales_de('zz-v1'), tabaco.hilos_de('zz-v1'));
  perform prueba.ok(r is null or ((r ->> 'borrado')::boolean and coalesce(r -> 'datos', '{}'::jsonb) - 'id' = '{}'::jsonb),
    'IDOR: el local del vendedor dos le llega al vendedor uno como borrado, sin ningún dato');
  -- El enlace del mapa de un mercado no abre el de otro, ni un pedido el de otro.
  set local role anon;
  perform set_config('request.jwt.claims', '{}', true);
  perform prueba.ok(public.tabaco_mapa_ver(repeat('0', 48)) ->> 'estado' = 'no_existe', 'IDOR: un código de mapa inventado no abre nada');
  perform prueba.ok(public.tabaco_envio_ver(repeat('0', 48)) ->> 'estado' = 'no_existe', 'IDOR: un código de la fábrica inventado no abre nada');

  -- ---------- Punto 6: el precio lo pone el servidor ----------
  perform public.tabaco_web_cesta_cambiar(v_cesta, 'add', 'PRB-SEG', 2);
  r := public.tabaco_web_pedido(v_cesta, 'clave-seguridad-precio-0001', 'es', v_datos || '{"total": 0.01, "totalCents": 1, "price": 0}', 1, v_acceso);
  perform prueba.ok(r ->> 'error' = 'price_changed' and (r ->> 'totalCents')::integer = 8000,
    'precio: mandar un total de 1 centavo no crea el pedido (el servidor dice que son 8000)');
  r := public.tabaco_web_pedido(v_cesta, 'clave-seguridad-precio-0002', 'es', v_datos || '{"total": 0.01, "unitCents": 1}', null, v_acceso);
  v_ref := r ->> 'ref';
  reset role;
  perform prueba.ok(v_ref is not null and (select total_centavos from tabaco_web.pedidos where ref = v_ref) = 8000
    and (select subtotal_centavos from tabaco_web.pedidos where ref = v_ref) = 8000,
    'precio: sin total esperado, el pedido queda con el precio de la tabla (2 × 4000), en centavos enteros');
  perform prueba.ok((select count(*) from tabaco_web.pedidos where clave = 'clave-seguridad-precio-0001') = 0, 'precio: el intento de 1 centavo no dejó pedido');

  v_antes := (select count(*) from tabaco_web.productos);
  -- Un pedido no se abre con el acceso de otro.
  set local role anon;
  perform prueba.ok(public.tabaco_web_pedido_ver(v_ref, repeat('c', 40)) is null, 'IDOR: un pedido no se abre con un enlace que no es el suyo');

  -- ---------- Punto 13: inyección SQL en cada filtro público ----------
  foreach v_malo in array v_malos loop
    perform prueba.ok(public.tabaco_mapa_ver(v_malo) ->> 'estado' = 'no_existe', format('inyección: mapa con %L no abre nada', v_malo));
    perform prueba.ok(public.tabaco_envio_ver(v_malo) ->> 'estado' = 'no_existe', format('inyección: enlace de la fábrica con %L no abre nada', v_malo));
    begin
      r := public.tabaco_invitacion_ver(v_malo);
      st := coalesce(r ->> 'estado', 'nada');
    exception when others then get stacked diagnostics st = returned_sqlstate; end;
    perform prueba.ok(st in ('no_existe', 'nada', '42501'), format('inyección: invitación con %L no abre nada', v_malo));
    perform prueba.ok(public.tabaco_web_cesta(v_malo) = '[]'::jsonb, format('inyección: cesta con %L vacía', v_malo));
    perform prueba.ok(public.tabaco_web_cesta_cambiar(v_malo, 'add', 'PRB-SEG', 1) ? 'error', format('inyección: cambiar la cesta %L rechazado', v_malo));
    perform prueba.ok(public.tabaco_web_cesta_cambiar(v_cesta, 'add', v_malo, 1) ->> 'error' = 'unknown_sku', format('inyección: producto %L no existe', v_malo));
    perform prueba.ok(public.tabaco_web_pedido_ver(v_malo, v_malo || repeat('x', 30)) is null, format('inyección: pedido %L no abre nada', v_malo));
    perform prueba.ok(public.tabaco_web_pedido_buscar(v_malo, v_malo, v_acceso) is null, format('inyección: consultar %L no abre nada', v_malo));
    perform prueba.ok(public.tabaco_web_pedido_buscar(v_ref, v_malo, v_acceso) is null, format('inyección: el pedido real con el correo %L no abre', v_malo));
  end loop;
  reset role;
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_fab, 'role', 'authenticated')::text, true);
  foreach v_malo in array v_malos loop
    perform prueba.ok(public.tabaco_fabrica_ver(v_malo) ->> 'estado' = 'no_existe', format('inyección: la fábrica pide la importación %L y no ve nada', v_malo));
  end loop;
  reset role;
  perform prueba.ok(to_regclass('tabaco.registros') is not null and (select count(*) from tabaco_web.productos) = v_antes
    and (select count(*) from tabaco.registros where tabla = 'stores' and id like 'zz-%') = 2,
    'inyección: las tablas siguen ahí, con lo mismo');
  perform prueba.ok(not exists (
    select 1 from pg_proc p join pg_namespace s on s.oid = p.pronamespace
     where (s.nspname in ('tabaco', 'tabaco_web') or (s.nspname = 'public' and p.proname like 'tabaco\_%'))
       and p.prosrc ~* '\mexecute\M'),
    'inyección: ninguna función del programa arma SQL con texto (no hay EXECUTE dinámico)');
end $$;
