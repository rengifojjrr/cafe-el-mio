-- Prueba de la migración 11: Administración crea, desde una importación, el enlace para la fábrica; quien lo
-- abre, sin cuenta, ve solo el código del envío y su propia lista, la guarda a medias y la marca lista; la
-- importación no cambia hasta que Administración la carga; cuando Miami empieza a recibir ya no se cambia.
-- Datos inventados (zz-…, @example.com). La corre `correr.sh` dentro de una transacción que se deshace.
do $$
declare
  v_admin uuid := gen_random_uuid();
  v_v1 uuid := gen_random_uuid();
  r jsonb;
  st text;
  v_token text;
  v_id uuid;
  v_antes jsonb;
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
  select '00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated', e, '', now(), now(), now(), '{"programa":"tabaco"}', '{}'
    from (values (v_admin, 'prueba11.admin@example.com'), (v_v1, 'prueba11.v1@example.com')) t(u, e);
  insert into tabaco.cuentas (usuario, rol, usuario_app, nombre) values
    (v_admin, 'admin', 'zz-admin', 'Admin prueba'),
    (v_v1, 'seller', 'zz-v1', 'Vendedor uno');
  insert into tabaco.registros (tabla, id, datos) values
    ('arrivals', 'zz-imp', '{"id":"zz-imp","kind":"import","code":"IMP-ZZ-001","status":"transito","supplier":"Fábrica Prueba","items":[],"bales":[]}'),
    ('arrivals', 'zz-tost', '{"id":"zz-tost","kind":"roast","code":"TOS-ZZ-001","status":"produccion","items":[]}'),
    ('arrivals', 'zz-rec', '{"id":"zz-rec","kind":"import","code":"IMP-ZZ-002","status":"recibida","items":[]}');
  v_antes := (select datos from tabaco.registros where tabla = 'arrivals' and id = 'zz-imp');

  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform prueba.ok((public.tabaco_capacidades() ->> 'envioFabrica')::boolean, 'capacidades: el servidor acepta el enlace de la fábrica');
  perform prueba.ok((public.tabaco_capacidades() ->> 'mapaCompartido')::boolean, 'capacidades: sigue diciendo lo de la migración 10');

  -- Administración crea el enlace de la importación en tránsito.
  r := public.tabaco_envio_crear('zz-imp', '  Para Empaque Prueba ', 30);
  v_token := r ->> 'token';
  v_id := (r ->> 'id')::uuid;
  perform prueba.ok(char_length(v_token) = 48, 'crear: devuelve el código del link (48 letras)');
  -- Lo que no se puede crear: un tostado de café, una importación ya recibida, sin nombre, 400 días.
  begin
    perform public.tabaco_envio_crear('zz-tost', 'Para nadie', 30);
    st := 'creado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '22023', 'crear: un tostado de café no tiene enlace de fábrica');
  begin
    perform public.tabaco_envio_crear('zz-rec', 'Para nadie', 30);
    st := 'creado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '22023', 'crear: una importación ya recibida, rechazada');
  begin
    perform public.tabaco_envio_crear('zz-imp', '  ', 30);
    st := 'creado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '22023', 'crear: sin para quién, rechazado');
  begin
    perform public.tabaco_envio_crear('zz-imp', 'Para nadie', 400);
    st := 'creado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '22023', 'crear: más de 365 días, rechazado');
  reset role;
  perform prueba.ok(not exists (select 1 from tabaco.enlaces_envio where token_hash = v_token), 'el código no se guarda, solo su huella');

  -- Un vendedor no crea, no ve ni carga.
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_v1, 'role', 'authenticated')::text, true);
  begin
    perform public.tabaco_envio_crear('zz-imp', 'Para nadie', 30);
    st := 'creado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '42501', 'un vendedor no crea enlaces de la fábrica');
  begin
    perform public.tabaco_envio_lista('zz-imp');
    st := 'leído';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '42501', 'un vendedor no lee la lista de la fábrica');
  reset role;

  -- La fábrica abre el link sin cuenta: el código del envío y nada más.
  set local role anon;
  perform set_config('request.jwt.claims', '{}', true);
  r := public.tabaco_envio_ver(v_token);
  perform prueba.ok(r ->> 'estado' = 'vigente' and r ->> 'codigo' = 'IMP-ZZ-001' and r ->> 'para' = 'Para Empaque Prueba' and (r ->> 'abierta')::boolean and r -> 'lista' = 'null'::jsonb,
    'ver: el código del envío, para quién es y que todavía no hay lista');
  perform prueba.ok(not (r ? 'supplier') and not (r ? 'items') and not (r ? 'bales') and r::text not like '%Fábrica Prueba%', 'ver: nada más de la importación');
  perform prueba.ok(public.tabaco_envio_ver('cd' || repeat('0', 46)) ->> 'estado' = 'no_existe', 'un código inventado no abre nada');

  -- Guarda a medias, con lo que escribe como en su Excel (y la limpia).
  r := public.tabaco_envio_guardar(v_token,
    '[{"bulto":" 1 ","nombre":"TORO","medida":"6*52","capa":"HAB","mazos":52,"tabacos":1300,"para":"Alfa"},
      {"bulto":"1","nombre":"TORPEDO","medida":"6 1/8*52","capa":"MAD","mazos":10,"tabacos":250,"para":"Alfa"},
      {"bulto":"2","medida":"5*50","capa":"MAD","mazos":20,"para":"Beta"}]'::jsonb,
    '2026-12-05', 'Sale el viernes', false);
  perform prueba.ok((r ->> 'bultos')::int = 2 and (r ->> 'mazos')::int = 82 and (r ->> 'tabacos')::int = 1550 and r -> 'lista_en' = 'null'::jsonb,
    'guardar a medias: 2 bultos, 82 mazos, 1,550 tabacos, todavía sin avisar');
  r := public.tabaco_envio_ver(v_token);
  perform prueba.ok(r -> 'lista' -> 'filas' -> 0 ->> 'bulto' = '1' and r -> 'lista' -> 'filas' -> 2 -> 'nombre' is null and r -> 'lista' ->> 'fecha_envio' = '2026-12-05',
    'al volver a abrir ve su lista (el bulto recortado, sin campos vacíos)');
  -- Lo que no se guarda.
  begin
    perform public.tabaco_envio_guardar(v_token, '[{"bulto":"1","nombre":"TORO","mazos":0}]'::jsonb);
    st := 'guardado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '22023', 'guardar: cero mazos, rechazado');
  begin
    perform public.tabaco_envio_guardar(v_token, '[{"bulto":"1","nombre":"TORO","mazos":2.5}]'::jsonb);
    st := 'guardado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '22023', 'guardar: mazos con decimales, rechazado');
  begin
    perform public.tabaco_envio_guardar(v_token, '[{"bulto":"","nombre":"TORO","mazos":2}]'::jsonb);
    st := 'guardado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '22023', 'guardar: sin bulto, rechazado');
  begin
    perform public.tabaco_envio_guardar(v_token, '[{"bulto":"1","nombre":"TORO","mazos":2,"costo":9}]'::jsonb);
    st := 'guardado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '22023', 'guardar: una columna que no conoce (costo), rechazada');
  begin
    perform public.tabaco_envio_guardar(v_token, '[]'::jsonb, null, null, true);
    st := 'guardado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '22023', 'avisar que está lista sin ningún bulto, rechazado');
  -- La marca lista.
  r := public.tabaco_envio_guardar(v_token,
    '[{"bulto":"1","nombre":"TORO","medida":"6*52","capa":"HAB","mazos":52,"tabacos":1300,"para":"Alfa"},
      {"bulto":"2","nombre":"ROBUSTO","medida":"5*50","capa":"MAD","mazos":20,"tabacos":500,"para":"Beta"}]'::jsonb,
    '2026-12-05', null, true);
  perform prueba.ok(r -> 'lista_en' <> 'null'::jsonb and (r ->> 'mazos')::int = 72, 'lista: queda marcada para Miami');
  begin
    perform 1 from tabaco.listas_fabrica;
    st := 'leído';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '42501', 'sin cuenta no se lee la tabla de listas');
  reset role;
  perform prueba.ok((select datos from tabaco.registros where tabla = 'arrivals' and id = 'zz-imp') = v_antes, 'la importación no cambia hasta que Administración carga la lista');

  -- Administración ve el resumen, la lista entera y la marca usada.
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  r := public.tabaco_envio_enlaces('zz-imp');
  perform prueba.ok(r -> 'enlaces' -> 0 ->> 'nombre' = 'Para Empaque Prueba' and (r -> 'enlaces' -> 0 ->> 'vistas')::int = 2 and r -> 'enlaces' -> 0 -> 'token' is null
    and (r -> 'lista' ->> 'bultos')::int = 2 and r -> 'lista' -> 'lista_en' <> 'null'::jsonb,
    'Administración: el enlace (sin el código), cuántas veces se abrió y el resumen de la lista');
  r := public.tabaco_envio_lista('zz-imp');
  perform prueba.ok(jsonb_array_length(r -> 'filas') = 2 and r ->> 'fecha_envio' = '2026-12-05' and r -> 'usada_en' = 'null'::jsonb, 'Administración: la lista entera para cargarla');
  perform public.tabaco_envio_usada('zz-imp');
  perform prueba.ok(public.tabaco_envio_lista('zz-imp') -> 'usada_en' <> 'null'::jsonb, 'Administración: queda marcada como cargada');
  reset role;

  -- Miami empieza a confirmar bultos: la fábrica ya no la cambia (pero la sigue viendo).
  update tabaco.registros set datos = jsonb_set(datos, '{status}', '"confirmando"') where tabla = 'arrivals' and id = 'zz-imp';
  set local role anon;
  perform prueba.ok(not (public.tabaco_envio_ver(v_token) ->> 'abierta')::boolean, 'confirmando: la fábrica ve que ya no se cambia');
  begin
    perform public.tabaco_envio_guardar(v_token, '[{"bulto":"1","nombre":"TORO","mazos":2}]'::jsonb);
    st := 'guardado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '22023', 'confirmando: guardar, rechazado');
  reset role;

  -- Anulado y vencido: ya no abre ni guarda.
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform public.tabaco_envio_anular(v_id);
  reset role;
  set local role anon;
  perform prueba.ok(public.tabaco_envio_ver(v_token) ->> 'estado' = 'anulado', 'anulado: ya no abre');
  begin
    perform public.tabaco_envio_guardar(v_token, '[{"bulto":"1","nombre":"TORO","mazos":2}]'::jsonb);
    st := 'guardado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '42501', 'anulado: guardar, rechazado');
  reset role;
  update tabaco.enlaces_envio set anulado_en = null, vence_en = now() - interval '1 minute' where id = v_id;
  set local role anon;
  perform prueba.ok(public.tabaco_envio_ver(v_token) ->> 'estado' = 'vencido', 'vencido: ya no abre');
  reset role;
end $$;
