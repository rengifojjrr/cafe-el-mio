-- Prueba de la migración 13 (docs/SEGURIDAD.md, puntos 9, 12 y 15).
-- · Punto 9: «Consultar un pedido» con freno en la base: 20 fallos con una referencia la bloquean (ni el par
--   correcto la abre), igual con un correo, y muchos fallos de todos paran la consulta. Se cuenta antes de comprobar.
-- · Punto 12: el depósito solo acepta WebP, JPEG, PNG y PDF de hasta 10 MB (nada de SVG ni HTML).
-- · Punto 15: cada evento queda en la auditoría del servidor, que nadie puede tocar desde fuera, y las alertas
--   salen por ntfy solo cuando hay tema.
-- Datos inventados (PRB-…, zz-…, @example.com). La corre `correr.sh` dentro de una transacción que se deshace.

insert into tabaco_web.productos (sku, nombre, presentacion, precio_centavos, activo)
values ('PRB-FRENO', 'Puro de prueba', 'Caja de 10', 4000, true);
update tabaco_web.ajustes set estados = '{FL}', envio_centavos = 0, pedidos_abiertos = true, edad_minima = 21;
insert into tabaco.registros (tabla, id, datos) values ('users', 'zz-admin', '{"role": "admin", "name": "Admin de prueba"}');

do $$
declare
  v_datos jsonb := jsonb_build_object('name', 'Cliente de Prueba', 'phone', '', 'line1', '100 Test St', 'line2', '',
                                      'city', 'Miami', 'state', 'FL', 'zip', '33101', 'ageConfirm', true);
  v_acceso text := repeat('d', 64);
  v_ref1 text;
  v_ref2 text;
  v_ref3 text;
  r jsonb;
  i integer;
begin
  -- Tres pedidos de tres clientes (como los hace el sitio: con anon).
  set local role anon;
  perform set_config('request.jwt.claims', '{}', true);
  perform public.tabaco_web_cesta_cambiar('cesta_freno_000000000000001', 'add', 'PRB-FRENO', 1);
  v_ref1 := public.tabaco_web_pedido('cesta_freno_000000000000001', 'clave-freno-0000000001', 'es', v_datos || '{"email":"uno.freno@example.com"}', 4000, v_acceso) ->> 'ref';
  perform public.tabaco_web_cesta_cambiar('cesta_freno_000000000000002', 'add', 'PRB-FRENO', 1);
  v_ref2 := public.tabaco_web_pedido('cesta_freno_000000000000002', 'clave-freno-0000000002', 'es', v_datos || '{"email":"dos.freno@example.com"}', 4000, v_acceso) ->> 'ref';
  perform public.tabaco_web_cesta_cambiar('cesta_freno_000000000000003', 'add', 'PRB-FRENO', 1);
  v_ref3 := public.tabaco_web_pedido('cesta_freno_000000000000003', 'clave-freno-0000000003', 'es', v_datos || '{"email":"tres.freno@example.com"}', 4000, v_acceso) ->> 'ref';
  perform prueba.ok(v_ref1 is not null and v_ref2 is not null and v_ref3 is not null, 'freno: tres pedidos de prueba');

  -- ---------- Punto 9: fuerza bruta ----------
  perform prueba.ok(public.tabaco_web_pedido_buscar(v_ref1, 'Uno.Freno@example.com ', v_acceso) ->> 'ref' = v_ref1, 'freno: sin fallos, referencia + correo abren el pedido');
  for i in 1..5 loop
    perform public.tabaco_web_pedido_buscar(v_ref1, format('malo%s@example.com', i), v_acceso);
  end loop;
  perform prueba.ok(public.tabaco_web_pedido_buscar(v_ref1, 'uno.freno@example.com', v_acceso) ->> 'ref' = v_ref1, 'freno: 5 fallos no bloquean a quien se equivocó un par de veces');
  for i in 6..20 loop
    perform prueba.ok(public.tabaco_web_pedido_buscar(v_ref1, format('malo%s@example.com', i), v_acceso) is null, format('freno: fallo %s con la referencia uno', i));
  end loop;
  perform prueba.ok(public.tabaco_web_pedido_buscar(v_ref1, 'uno.freno@example.com', v_acceso) is null,
    'freno: tras 20 fallos con una referencia, ni el correo correcto la abre (responde igual que «no existe»)');
  perform prueba.ok(public.tabaco_web_pedido_buscar(v_ref2, 'dos.freno@example.com', v_acceso) ->> 'ref' = v_ref2, 'freno: el bloqueo de una referencia no toca a las demás');
  -- El mismo correo probado contra muchas referencias inventadas.
  for i in 1..12 loop
    perform public.tabaco_web_pedido_buscar(format('TNC-ZZZZ%s', lpad(i::text, 2, '0')), 'tres.freno@example.com', v_acceso);
  end loop;
  perform prueba.ok(public.tabaco_web_pedido_buscar(v_ref3, 'tres.freno@example.com', v_acceso) is null, 'freno: más de 10 fallos con un correo bloquean ese correo');
  reset role;
  perform prueba.ok(not exists (select 1 from tabaco_web.intentos where correo like '%@%') and (select count(*) from tabaco_web.intentos) >= 30,
    'freno: cada intento quedó contado, y del correo solo se guarda su huella');
  perform prueba.ok((select count(*) from tabaco_web.intentos where ok) = 3, 'freno: las consultas buenas no cuentan como fallo');
  perform prueba.ok((select count(*) from tabaco.auditoria where accion = 'consulta_pedido.bloqueada') = 2, 'freno: cada bloqueo queda anotado una vez');
  -- Pasados 15 minutos se vuelve a poder; con más de 30 fallos en el día, no.
  update tabaco_web.intentos set en = now() - interval '16 minutes';
  set local role anon;
  perform prueba.ok(public.tabaco_web_pedido_buscar(v_ref1, 'uno.freno@example.com', v_acceso) ->> 'ref' = v_ref1, 'freno: a los 15 minutos la referencia se abre otra vez');
  for i in 21..32 loop
    perform public.tabaco_web_pedido_buscar(v_ref1, format('malo%s@example.com', i), v_acceso);
  end loop;
  reset role;
  update tabaco_web.intentos set en = now() - interval '16 minutes';
  set local role anon;
  perform prueba.ok(public.tabaco_web_pedido_buscar(v_ref1, 'uno.freno@example.com', v_acceso) is null, 'freno: más de 30 fallos en el día la dejan bloqueada hasta que pase el día');
  -- Muchos fallos de todos en 10 minutos: se para la consulta.
  reset role;
  delete from tabaco_web.intentos;
  set local role anon;
  for i in 1..101 loop
    perform public.tabaco_web_pedido_buscar(format('TNC-Q%s', lpad(i::text, 5, '0')), format('q%s@example.com', i), v_acceso);
  end loop;
  perform prueba.ok(public.tabaco_web_pedido_buscar(v_ref2, 'dos.freno@example.com', v_acceso) is null, 'freno: más de 100 fallos de todos en 10 minutos paran la consulta');
  reset role;
  perform prueba.ok((select count(*) from tabaco.auditoria where accion = 'alerta' and detalle ->> 'titulo' like 'muchos intentos%') >= 3,
    'freno: cada bloqueo deja su alerta');
  delete from tabaco_web.intentos;

  -- ---------- Punto 12: el depósito ----------
  perform prueba.ok((select allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png', 'application/pdf'] and file_size_limit = 10485760
                       from storage.buckets where id = 'tabaco-archivos'),
    'depósito: solo WebP, JPEG, PNG y PDF (nada de SVG, HTML ni scripts), hasta 10 MB');
end $$;

-- ---------- Punto 15: auditoría y alertas ----------
do $$
declare
  v_admin uuid := gen_random_uuid();
  v_v1 uuid := gen_random_uuid();
  v_nuevo uuid := gen_random_uuid();
  r jsonb;
  st text;
  v_inv uuid;
  v_n integer;
begin
  delete from tabaco.auditoria;
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
  select '00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated', e, '', now(), now(), now(), '{"programa":"tabaco"}', '{}'
    from (values (v_admin, 'aud.admin@example.com'), (v_v1, 'aud.v1@example.com'), (v_nuevo, 'aud.nuevo@example.com')) t(u, e);
  insert into tabaco.cuentas (usuario, rol, usuario_app, nombre) values (v_admin, 'admin', 'zz-admin', 'Admin aud'), (v_v1, 'seller', 'zz-v1', 'Vendedor aud');
  insert into tabaco.registros (tabla, id, datos) values ('users', 'zz-v1', '{"role":"seller","name":"Vendedor aud","active":true}');
  perform prueba.ok((select count(*) from tabaco.auditoria where accion = 'cuenta.alta') = 2, 'auditoría: las cuentas nuevas quedan anotadas');
  perform prueba.ok((select count(*) from tabaco.auditoria where accion = 'alerta' and detalle ->> 'titulo' = 'cuenta nueva de Administración') = 1
    and (select count(*) from net.prueba_envios) = 0, 'alerta: una cuenta nueva de Administración se anota; sin tema, no sale nada');

  -- Con tema de ntfy, la alerta sale (y sin datos de personas).
  update tabaco.alertas set ntfy_tema = 'tema-de-prueba-0123456789';
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  r := public.tabaco_invitar('aud.nuevo@example.com', 'Nuevo', 'admin', null, 7);
  reset role;
  perform prueba.ok((select count(*) from tabaco.auditoria where accion = 'invitacion.creada' and quien = v_admin and rol = 'admin' and detalle ->> 'rol' = 'admin') = 1,
    'auditoría: la invitación, con quién la hizo y su rol');
  perform prueba.ok((select count(*) from tabaco.auditoria where detalle::text like '%' || (r ->> 'token') || '%') = 0, 'auditoría: nunca guarda el código de la invitación');
  v_inv := (r ->> 'id')::uuid;
  set local role anon;
  perform set_config('request.jwt.claims', '{}', true);
  perform public.tabaco_invitacion_aceptar(r ->> 'token', 'clave-de-prueba-13');
  reset role;
  perform prueba.ok((select count(*) from tabaco.auditoria where accion = 'invitacion.usada' and entidad_id = v_inv::text) = 1, 'auditoría: la invitación usada');
  perform prueba.ok((select count(*) from net.prueba_envios where url = 'https://ntfy.sh' and body ->> 'topic' = 'tema-de-prueba-0123456789'
                       and body ->> 'title' like 'Tabaco: cuenta nueva de Administración%' and body::text not like '%aud.nuevo%' and body::text not like '%Nuevo%') = 1,
    'alerta: con tema, la cuenta nueva de Administración sale por ntfy, sin nombre ni correo');

  -- Cambios de rol y de acceso.
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform public.tabaco_cuenta_activa(v_v1, false);
  reset role;
  perform prueba.ok((select count(*) from tabaco.auditoria where accion = 'cuenta.desactivada' and entidad_id = v_v1::text and quien = v_admin) = 1,
    'auditoría: quitar un acceso, con quién lo quitó');
  update tabaco.cuentas set rol = 'admin', activa = true where usuario = v_v1;
  perform prueba.ok((select count(*) from tabaco.auditoria where accion = 'cuenta.rol' and detalle = '{"antes":"seller","ahora":"admin"}'::jsonb) = 1,
    'auditoría: el cambio de rol, con el antes y el después');
  perform prueba.ok((select count(*) from net.prueba_envios where body ->> 'title' like '%pasó a Administración%') = 1, 'alerta: una cuenta que pasa a Administración avisa');

  -- Enlaces del mapa y de la fábrica.
  insert into tabaco.registros (tabla, id, datos) values ('arrivals', 'zz-imp', '{"id":"zz-imp","kind":"import","code":"IMP-ZZ-13","status":"transito","items":[]}');
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  r := public.tabaco_envio_crear('zz-imp', 'Fábrica', 7);
  perform public.tabaco_envio_anular((r ->> 'id')::uuid);
  reset role;
  perform prueba.ok((select count(*) from tabaco.auditoria where accion in ('enlace_fabrica.creado', 'enlace_fabrica.anulado') and quien = v_admin) = 2
    and not exists (select 1 from tabaco.auditoria where detalle ? 'token_hash'), 'auditoría: enlace de la fábrica creado y anulado (sin su código)');
  insert into tabaco.enlaces_mapa (token_hash, nombre, mercado, creado_por, vence_en) values (tabaco.huella('x-0123456789-mapa'), 'Mapa', 'houston', v_admin, now() + interval '7 days');
  perform prueba.ok((select count(*) from tabaco.auditoria where accion = 'enlace_mapa.creado' and detalle ->> 'mercado' = 'houston') = 1, 'auditoría: enlace del mapa creado');

  -- Dinero: cobros y facturas; usuarios de la app; pedidos web.
  insert into tabaco.registros (tabla, id, datos) values
    ('invoices', 'zz-f1', '{"code":"F-1","status":"pendiente","paid":0,"total":100}'),
    ('payments', 'zz-c1', '{"invoiceId":"zz-f1","amount":40,"method":"efectivo","at":"2026-12-11"}');
  update tabaco.registros set datos = datos || '{"amount": 4}' where tabla = 'payments' and id = 'zz-c1';
  update tabaco.registros set datos = datos || '{"note": "solo una nota"}' where tabla = 'invoices' and id = 'zz-f1';
  update tabaco.registros set datos = datos || '{"status": "pagada", "paid": 100}' where tabla = 'invoices' and id = 'zz-f1';
  update tabaco.registros set borrado = true, datos = '{}' where tabla = 'payments' and id = 'zz-c1';
  perform prueba.ok((select count(*) from tabaco.auditoria where entidad = 'payments' and entidad_id = 'zz-c1') = 3
    and (select detalle from tabaco.auditoria where accion = 'payments.cambio') = '{"antes":{"at":"2026-12-11","amount":40,"method":"efectivo","invoiceId":"zz-f1"},"ahora":{"at":"2026-12-11","amount":4,"method":"efectivo","invoiceId":"zz-f1"}}'::jsonb
    and exists (select 1 from tabaco.auditoria where accion = 'payments.borrado'),
    'auditoría: un cobro nuevo, cambiado (de 40 a 4) y borrado');
  perform prueba.ok((select count(*) from tabaco.auditoria where entidad = 'invoices') = 2
    and exists (select 1 from tabaco.auditoria where accion = 'invoices.cambio' and detalle -> 'ahora' ->> 'status' = 'pagada'),
    'auditoría: la factura al crearse y al pasar a pagada (una nota sola no se anota)');
  update tabaco.registros set datos = datos || '{"role": "admin"}' where tabla = 'users' and id = 'zz-v1';
  perform prueba.ok(exists (select 1 from tabaco.auditoria where accion = 'users.cambio' and detalle -> 'ahora' ->> 'role' = 'admin'), 'auditoría: el rol de un usuario de la app');

  -- Copias: la diaria se anota; restaurar avisa.
  perform tabaco.hacer_copia('diaria');
  perform tabaco.restaurar_copia((select max(id) from tabaco.copias));
  perform prueba.ok(exists (select 1 from tabaco.auditoria where accion = 'copia.hecha' and detalle ->> 'motivo' = 'diaria')
    and exists (select 1 from tabaco.auditoria where accion = 'copia.restaurada'), 'auditoría: copias hechas y la restauración');
  perform prueba.ok(exists (select 1 from net.prueba_envios where body ->> 'title' like '%restauró una copia%'), 'alerta: restaurar una copia avisa');

  -- Nadie la toca desde fuera; Administración la lee.
  for st in select unnest(array['anon', 'authenticated']) loop
    execute format('set local role %I', st);
    perform set_config('request.jwt.claims', json_build_object('sub', v_v1, 'role', 'authenticated')::text, true);
    begin
      delete from tabaco.auditoria;
      r := '"borró"';
    exception when others then r := to_jsonb(sqlstate); end;
    reset role;
    perform prueba.ok(r = '"42501"', format('auditoría: %s no la puede borrar', st));
  end loop;
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  r := public.tabaco_auditoria(null, 5);
  perform prueba.ok(jsonb_array_length(r) = 5 and (r -> 0 ->> 'id')::bigint > (r -> 4 ->> 'id')::bigint, 'auditoría: Administración la lee, de la más nueva a la más vieja');
  reset role;

  -- Una alerta que no puede salir no frena lo que la disparó.
  update tabaco.alertas set ntfy_servidor = 'https://no-existe.example.com';
  alter function net.http_post(text, jsonb, jsonb, jsonb, integer) rename to http_post_apagada;
  update tabaco.cuentas set rol = 'direccion' where usuario = v_v1;
  update tabaco.cuentas set rol = 'admin' where usuario = v_v1;
  alter function net.http_post_apagada(text, jsonb, jsonb, jsonb, integer) rename to http_post;
  perform prueba.ok((select rol from tabaco.cuentas where usuario = v_v1) = 'admin' and exists (select 1 from tabaco.auditoria where accion = 'alerta.no_salio'),
    'alerta: si ntfy falla, el cambio se guarda igual y queda anotado que no salió');

  -- La limpieza: lo de más de 400 días se va.
  update tabaco.auditoria set en = now() - interval '401 days' where id = (select min(id) from tabaco.auditoria);
  v_n := (select count(*) from tabaco.auditoria);
  perform tabaco.limpiar_seguridad();
  perform prueba.ok((select count(*) from tabaco.auditoria) = v_n - 1, 'auditoría: se guarda 400 días');
  perform prueba.ok(exists (select 1 from cron.job where jobname = 'tabaco-limpieza-seguridad'), 'auditoría: la limpieza queda programada');
end $$;
