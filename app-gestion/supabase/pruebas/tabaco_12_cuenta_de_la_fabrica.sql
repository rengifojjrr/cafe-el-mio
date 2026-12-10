-- Prueba de la migración 12: la fábrica entra con su cuenta. Administración la invita (atada a un proveedor o
-- no); con su cuenta ve solo las importaciones abiertas de su proveedor y escribe su lista de empaque, la misma
-- que ve Miami; no baja ni sube nada del programa. El enlace de la migración 11 sigue guardando igual.
-- Datos inventados (zz-…, @example.com). La corre `correr.sh` dentro de una transacción que se deshace.
do $$
declare
  v_admin uuid := gen_random_uuid();
  v_v1 uuid := gen_random_uuid();
  v_fab uuid := gen_random_uuid();
  v_fab2 uuid := gen_random_uuid();
  r jsonb;
  st text;
  v_token text;
  v_antes jsonb;
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
  select '00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated', e, '', now(), now(), now(), '{"programa":"tabaco"}', '{}'
    from (values (v_admin, 'prueba12.admin@example.com'), (v_v1, 'prueba12.v1@example.com'),
                 (v_fab, 'prueba12.fab@example.com'), (v_fab2, 'prueba12.fab2@example.com')) t(u, e);
  insert into tabaco.cuentas (usuario, rol, usuario_app, nombre) values
    (v_admin, 'admin', 'zz-admin', 'Admin prueba'),
    (v_v1, 'seller', 'zz-v1', 'Vendedor uno');
  insert into tabaco.registros (tabla, id, datos) values
    ('arrivals', 'zz-imp', '{"id":"zz-imp","kind":"import","code":"IMP-ZZ-001","status":"transito","eta":"2026-12-20","supplier":"Fábrica Prueba","items":[{"productId":"p1","qty":5,"unitCost":3.5}],"bales":[]}'),
    ('arrivals', 'zz-otra', '{"id":"zz-otra","kind":"import","code":"IMP-ZZ-003","status":"produccion","eta":"2027-01-10","supplier":"Otra Casa","items":[]}'),
    ('arrivals', 'zz-tost', '{"id":"zz-tost","kind":"roast","code":"TOS-ZZ-001","status":"produccion","supplier":"Fábrica Prueba","items":[]}'),
    ('arrivals', 'zz-rec', '{"id":"zz-rec","kind":"import","code":"IMP-ZZ-002","status":"recibida","supplier":"Fábrica Prueba","items":[]}'),
    ('products', 'p1', '{"id":"p1","name":"Producto secreto","cost":3.5}');
  v_antes := (select datos from tabaco.registros where tabla = 'arrivals' and id = 'zz-imp');

  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform prueba.ok((public.tabaco_capacidades() ->> 'cuentaFabrica')::boolean, 'capacidades: el servidor acepta la cuenta de la fábrica');
  perform prueba.ok((public.tabaco_capacidades() ->> 'envioFabrica')::boolean, 'capacidades: sigue aceptando el enlace');

  -- Administración invita a la fábrica, atada a «Fábrica Prueba» (y la otra, sin proveedor).
  r := public.tabaco_invitar('Prueba12.Fab@example.com', 'Empaque Prueba', 'fabrica', ' fábrica prueba ', 7);
  perform prueba.ok(char_length(r ->> 'token') = 48, 'invitar: la fábrica se invita como los demás');
  begin
    perform public.tabaco_invitar('prueba12.x@example.com', 'X', 'fabrica', repeat('x', 121), 7);
    st := 'invitado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '22023', 'invitar: un proveedor de más de 120 letras, rechazado');
  begin
    perform public.tabaco_invitar('prueba12.x@example.com', 'X', 'jefe', null, 7);
    st := 'invitado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '22023', 'invitar: un rol que no existe, rechazado');
  reset role;
  perform prueba.ok((select rol = 'fabrica' and usuario_app = 'fábrica prueba' from tabaco.invitaciones where correo = 'prueba12.fab@example.com'),
    'invitar: queda con el rol de la fábrica y su proveedor');
  -- Acepta la invitación con su contraseña (la cuenta queda con el proveedor).
  set local role anon;
  perform set_config('request.jwt.claims', '{}', true);
  perform public.tabaco_invitacion_aceptar(r ->> 'token', 'clave-de-prueba-12');
  reset role;
  perform prueba.ok((select c.rol = 'fabrica' and c.usuario_app = 'fábrica prueba' from tabaco.cuentas c join auth.users u on u.id = c.usuario
                      where u.email = 'prueba12.fab@example.com'), 'aceptar: la cuenta de la fábrica queda con su proveedor');
  select c.usuario into v_fab from tabaco.cuentas c join auth.users u on u.id = c.usuario where u.email = 'prueba12.fab@example.com';
  insert into tabaco.cuentas (usuario, rol, usuario_app, nombre) values (v_fab2, 'fabrica', null, 'Empaque Todas');

  -- Con su cuenta: quién es, y solo las importaciones abiertas de su proveedor.
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_fab, 'role', 'authenticated')::text, true);
  perform prueba.ok(public.tabaco_soy() ->> 'rol' = 'fabrica', 'soy: la cuenta dice que es de la fábrica');
  r := public.tabaco_fabrica_envios();
  perform prueba.ok(jsonb_array_length(r) = 1 and r -> 0 ->> 'llegada' = 'zz-imp' and r -> 0 ->> 'codigo' = 'IMP-ZZ-001'
    and r -> 0 ->> 'estado' = 'transito' and r -> 0 ->> 'eta' = '2026-12-20' and r -> 0 -> 'lista' = 'null'::jsonb,
    'envíos: solo la importación abierta de su proveedor (ni el café, ni la recibida, ni la de otra casa)');
  perform prueba.ok(r::text not like '%unitCost%' and r::text not like '%Producto secreto%' and r::text not like '%supplier%', 'envíos: nada de costos, productos ni proveedores');
  r := public.tabaco_fabrica_ver('zz-imp');
  perform prueba.ok(r ->> 'estado' = 'vigente' and r ->> 'codigo' = 'IMP-ZZ-001' and (r ->> 'abierta')::boolean and r -> 'lista' = 'null'::jsonb
    and not (r ? 'items') and not (r ? 'supplier'), 'ver: el código, que está abierta y nada más de la importación');
  perform prueba.ok(public.tabaco_fabrica_ver('zz-otra') ->> 'estado' = 'no_existe', 'ver: la importación de otro proveedor no existe para ella');
  perform prueba.ok(public.tabaco_fabrica_ver('zz-tost') ->> 'estado' = 'no_existe', 'ver: un tostado de café no existe para ella');
  -- Guarda a medias y luego la marca lista.
  r := public.tabaco_fabrica_guardar('zz-imp',
    '[{"bulto":"1","nombre":"TORO","medida":"6*52","capa":"HAB","mazos":10,"tabacos":250,"para":"Alfa"},
      {"bulto":"2","nombre":"LANCERO","capa":"Natural","mazos":6,"para":"Beta"}]'::jsonb, '2026-12-05', null, false);
  perform prueba.ok((r ->> 'bultos')::int = 2 and (r ->> 'mazos')::int = 16 and r -> 'lista_en' = 'null'::jsonb, 'guardar a medias con su cuenta');
  r := public.tabaco_fabrica_envios();
  perform prueba.ok((r -> 0 -> 'lista' ->> 'mazos')::int = 16, 'envíos: ya muestra el resumen de su lista');
  begin
    perform public.tabaco_fabrica_guardar('zz-otra', '[{"bulto":"1","nombre":"TORO","mazos":2}]'::jsonb);
    st := 'guardado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '22023', 'guardar: en la importación de otro proveedor, rechazado');
  begin
    perform public.tabaco_fabrica_guardar('zz-imp', '[{"bulto":"1","nombre":"TORO","mazos":2,"costo":9}]'::jsonb);
    st := 'guardado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '22023', 'guardar: una columna que no conoce, rechazada');
  r := public.tabaco_fabrica_guardar('zz-imp',
    '[{"bulto":"1","nombre":"TORO","medida":"6*52","capa":"HAB","mazos":10,"tabacos":250,"para":"Alfa"},
      {"bulto":"2","nombre":"LANCERO","capa":"Natural","mazos":6,"para":"Beta"}]'::jsonb, '2026-12-05', 'Sale el viernes', true);
  perform prueba.ok(r -> 'lista_en' <> 'null'::jsonb, 'lista: queda marcada para Miami');
  -- Nada más del programa.
  begin
    perform public.tabaco_traer(0, 100);
    st := 'bajado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '42501', 'la fábrica no baja los datos del programa');
  begin
    perform public.tabaco_aplicar('[{"tabla":"products","id":"p1","op":"put","datos":{"id":"p1","name":"X"}}]'::jsonb);
    st := 'subido';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '42501', 'la fábrica no sube cambios al programa');
  begin
    perform public.tabaco_envio_lista('zz-imp');
    st := 'leído';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '42501', 'la fábrica no usa lo de Administración');
  begin
    perform public.tabaco_cuentas();
    st := 'leído';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '42501', 'la fábrica no ve las cuentas');
  begin
    perform 1 from tabaco.listas_fabrica;
    st := 'leído';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '42501', 'la fábrica no lee la tabla directamente');
  reset role;
  perform prueba.ok((select datos from tabaco.registros where tabla = 'arrivals' and id = 'zz-imp') = v_antes, 'la importación no cambia hasta que Administración carga la lista');

  -- La cuenta sin proveedor ve todas las importaciones abiertas.
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_fab2, 'role', 'authenticated')::text, true);
  perform prueba.ok(jsonb_array_length(public.tabaco_fabrica_envios()) = 2, 'sin proveedor: ve las dos importaciones abiertas');
  -- Un vendedor no entra a lo de la fábrica.
  perform set_config('request.jwt.claims', json_build_object('sub', v_v1, 'role', 'authenticated')::text, true);
  begin
    perform public.tabaco_fabrica_envios();
    st := 'leído';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '42501', 'un vendedor no ve los envíos de la fábrica');
  begin
    perform public.tabaco_fabrica_guardar('zz-imp', '[{"bulto":"1","nombre":"TORO","mazos":2}]'::jsonb);
    st := 'guardado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '42501', 'un vendedor no guarda la lista de la fábrica');

  -- Administración ve quién la llenó y la carga.
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  r := public.tabaco_envio_enlaces('zz-imp');
  perform prueba.ok(r -> 'lista' ->> 'por' = 'Empaque Prueba' and (r -> 'lista' ->> 'mazos')::int = 16, 'Administración: el resumen dice quién la llenó');
  r := public.tabaco_envio_lista('zz-imp');
  perform prueba.ok(jsonb_array_length(r -> 'filas') = 2 and r ->> 'por' = 'Empaque Prueba' and r ->> 'nota' = 'Sale el viernes', 'Administración: la lista entera');
  -- El enlace sigue guardando igual (y entonces la firma el enlace).
  r := public.tabaco_envio_crear('zz-imp', 'Por el enlace', 30);
  v_token := r ->> 'token';
  reset role;
  set local role anon;
  perform set_config('request.jwt.claims', '{}', true);
  r := public.tabaco_envio_guardar(v_token, '[{"bulto":"1","nombre":"TORO","mazos":3}]'::jsonb);
  perform prueba.ok((r ->> 'mazos')::int = 3, 'el enlace sigue guardando');
  reset role;
  perform prueba.ok((select enlace is not null and guardada_por is null from tabaco.listas_fabrica where llegada = 'zz-imp'), 'guardada por el enlace: sin cuenta');
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform prueba.ok(public.tabaco_envio_lista('zz-imp') ->> 'por' = 'Por el enlace', 'Administración: ahora la firma el enlace');
  reset role;

  -- Miami empieza a confirmar: la cuenta ya no la cambia; una cuenta apagada no entra.
  update tabaco.registros set datos = jsonb_set(datos, '{status}', '"confirmando"') where tabla = 'arrivals' and id = 'zz-imp';
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_fab, 'role', 'authenticated')::text, true);
  perform prueba.ok(jsonb_array_length(public.tabaco_fabrica_envios()) = 0, 'confirmando: ya no sale en sus envíos');
  perform prueba.ok(not (public.tabaco_fabrica_ver('zz-imp') ->> 'abierta')::boolean, 'confirmando: la ve, pero cerrada');
  begin
    perform public.tabaco_fabrica_guardar('zz-imp', '[{"bulto":"1","nombre":"TORO","mazos":2}]'::jsonb);
    st := 'guardado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '22023', 'confirmando: guardar, rechazado');
  reset role;
  update tabaco.cuentas set activa = false where usuario = v_fab;
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_fab, 'role', 'authenticated')::text, true);
  begin
    perform public.tabaco_fabrica_envios();
    st := 'leído';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '42501', 'una cuenta de la fábrica apagada ya no entra');
  reset role;
end $$;
