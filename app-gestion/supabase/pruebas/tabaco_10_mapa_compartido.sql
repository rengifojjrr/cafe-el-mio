-- Prueba de la migración 10: Administración crea un enlace de solo lectura al mapa de un mercado;
-- quien lo abre, sin cuenta, ve solo los locales por visitar de ese mercado y solo nombre, tipo,
-- dirección, punto y zona. Datos inventados (zz-…, @example.com). La corre `correr.sh` dentro de una
-- transacción que se deshace: no deja nada.
do $$
declare
  v_admin uuid := gen_random_uuid();
  v_v1 uuid := gen_random_uuid();
  r jsonb;
  m jsonb;
  st text;
  v_token text;
  v_id uuid;
  v_ids text[];
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
  select '00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated', e, '', now(), now(), now(), '{"programa":"tabaco"}', '{}'
    from (values (v_admin, 'prueba10.admin@example.com'), (v_v1, 'prueba10.v1@example.com')) t(u, e);
  insert into tabaco.cuentas (usuario, rol, usuario_app, nombre) values
    (v_admin, 'admin', 'zz-admin', 'Admin prueba'),
    (v_v1, 'seller', 'zz-v1', 'Vendedor uno');
  delete from tabaco.registros where tabla = 'settings' and id = 'settings';
  insert into tabaco.registros (tabla, id, datos) values
    ('settings', 'settings', '{"markets":[{"id":"miami","name":"Miami","lat":25.79,"lng":-80.27,"zoom":10},{"id":"zz-hou","name":"Ciudad Prueba","lat":29.76,"lng":-95.37,"zoom":10}]}'),
    ('zones', 'zz-zh', '{"name":"Zona Prueba Norte","marketId":"zz-hou","lat":29.9,"lng":-95.4,"sellerId":"zz-v1"}'),
    ('zones', 'zz-zm', '{"name":"Zona Miami Prueba","marketId":"miami","lat":25.8,"lng":-80.2}'),
    ('zones', 'zz-zsin', '{"name":"Zona sin mercado","lat":25.7,"lng":-80.3}'),
    -- Por visitar, en el mercado de prueba (por su zona, y otro por su propio mercado).
    ('stores', 'zz-p1', '{"name":"PRB Uno","type":"Licorería","address":"1 Calle Prueba","city":"Ciudad Prueba, TX 77001","zoneId":"zz-zh","lat":29.91,"lng":-95.41,"status":"prospecto","phone":"(555) 555-0101","email":"uno@example.com","managerName":"Encargado Uno","notes":"nota interna","sellerId":"zz-v1","hours":"9-5"}'),
    ('stores', 'zz-p2', '{"name":"PRB Dos","type":"Tabaquería","address":"2 Calle Prueba","city":"Ciudad Prueba","state":"TX","zip":"77002","zoneId":"zz-zm","marketId":"zz-hou","lat":29.92,"lng":-95.42,"status":"prospecto"}'),
    -- «No estaba el encargado»: sigue por visitar.
    ('stores', 'zz-p3', '{"name":"PRB Tres","type":"Licorería","address":"3 Calle Prueba","city":"Ciudad Prueba","zoneId":"zz-zh","lat":29.93,"lng":-95.43,"status":"prospecto","prospectVisits":[{"at":"2026-12-01T15:00:00Z","result":"sin_encargado"}]}'),
    -- Ya visitado (le interesa): sale del mapa, como en Recorridos.
    ('stores', 'zz-p4', '{"name":"PRB Cuatro","type":"Licorería","address":"4 Calle Prueba","city":"Ciudad Prueba","zoneId":"zz-zh","lat":29.94,"lng":-95.44,"status":"prospecto","prospectVisits":[{"at":"2026-12-01T15:00:00Z","result":"interesado"}]}'),
    -- Un cliente, una persona, uno sin punto y uno de Miami: no salen.
    ('stores', 'zz-c1', '{"name":"PRB Cliente","type":"Licorería","address":"5 Calle Prueba","city":"Ciudad Prueba","zoneId":"zz-zh","lat":29.95,"lng":-95.45,"status":"activo"}'),
    ('stores', 'zz-c2', '{"name":"PRB Persona","clase":"persona","city":"","zoneId":"zz-zh","lat":29.96,"lng":-95.46,"status":"prospecto"}'),
    ('stores', 'zz-c3', '{"name":"PRB Sin punto","type":"Licorería","address":"6 Calle Prueba","city":"Ciudad Prueba","zoneId":"zz-zh","status":"prospecto"}'),
    ('stores', 'zz-c4', '{"name":"PRB Miami","type":"Licorería","address":"7 Calle Prueba","city":"Doral, FL","zoneId":"zz-zm","lat":25.8,"lng":-80.3,"status":"prospecto"}'),
    -- Sin mercado y con una zona sin mercado: es del primero (Miami), no del de prueba.
    ('stores', 'zz-c5', '{"name":"PRB Sin mercado","type":"Licorería","address":"8 Calle Prueba","city":"Doral","zoneId":"zz-zsin","lat":25.7,"lng":-80.3,"status":"prospecto"}'),
    -- Borrado: no sale.
    ('stores', 'zz-c6', '{"name":"PRB Borrado","type":"Licorería","address":"9 Calle Prueba","city":"Ciudad Prueba","zoneId":"zz-zh","lat":29.97,"lng":-95.47,"status":"prospecto"}');
  update tabaco.registros set borrado = true where tabla = 'stores' and id = 'zz-c6';

  -- La app pregunta si ya puede ofrecer el botón.
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform prueba.ok((public.tabaco_capacidades() ->> 'mapaCompartido')::boolean, 'capacidades: el servidor comparte el mapa');
  perform prueba.ok((public.tabaco_capacidades() ->> 'pagosDeVendedor')::boolean, 'capacidades: sigue diciendo lo de la migración 9');

  -- Administración crea el enlace.
  r := public.tabaco_mapa_crear('  Para Ana Prueba ', 'zz-hou', 30);
  v_token := r ->> 'token';
  v_id := (r ->> 'id')::uuid;
  perform prueba.ok(char_length(v_token) = 48, 'crear: devuelve el código del link (48 letras)');
  perform prueba.ok((r ->> 'vence_en')::timestamptz between now() + interval '29 days' and now() + interval '31 days', 'crear: vence en 30 días');
  reset role;
  perform prueba.ok(not exists (select 1 from tabaco.enlaces_mapa where token_hash = v_token), 'el código no se guarda, solo su huella');
  perform prueba.ok((select nombre from tabaco.enlaces_mapa where id = v_id) = 'Para Ana Prueba', 'crear: el nombre se guarda recortado');

  -- Lo que Administración no puede crear.
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  begin
    perform public.tabaco_mapa_crear('Para nadie', 'zz-no-existe', 30);
    st := 'creado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '22023', 'crear: un mercado que no existe, rechazado');
  begin
    perform public.tabaco_mapa_crear('Para nadie', 'zz-hou', 400);
    st := 'creado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '22023', 'crear: más de 365 días, rechazado');
  begin
    perform public.tabaco_mapa_crear('   ', 'zz-hou', 30);
    st := 'creado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '22023', 'crear: sin para quién, rechazado');

  -- Un vendedor no crea, no ve ni anula enlaces.
  perform set_config('request.jwt.claims', json_build_object('sub', v_v1, 'role', 'authenticated')::text, true);
  begin
    perform public.tabaco_mapa_crear('Para otro', 'zz-hou', 30);
    st := 'creado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '42501', 'un vendedor no crea enlaces');
  begin
    perform public.tabaco_mapa_enlaces();
    st := 'visto';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '42501', 'un vendedor no ve los enlaces');
  begin
    perform public.tabaco_mapa_anular(v_id);
    st := 'anulado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '42501', 'un vendedor no anula enlaces');
  reset role;

  -- Quien abre el link, sin cuenta.
  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  m := public.tabaco_mapa_ver(v_token);
  perform prueba.ok(m ->> 'estado' = 'vigente', 'ver: el enlace vale');
  perform prueba.ok(m -> 'mercado' ->> 'name' = 'Ciudad Prueba' and (m -> 'mercado' ->> 'lat')::numeric = 29.76, 'ver: el mercado con su centro');
  select array_agg(x ->> 'id' order by x ->> 'id') into v_ids from jsonb_array_elements(m -> 'locales') x;
  perform prueba.ok(v_ids = array['zz-p1', 'zz-p2', 'zz-p3'], 'ver: solo los por visitar del mercado (sin visitados, clientes, personas, sin punto, otros mercados ni borrados)');
  perform prueba.ok(not exists (
      select 1 from jsonb_array_elements(m -> 'locales') x, jsonb_object_keys(x) k
       where k not in ('id', 'name', 'type', 'address', 'city', 'state', 'zip', 'lat', 'lng', 'zoneId')),
    'ver: nada de teléfonos, correos, encargados, notas, vendedores ni horarios');
  perform prueba.ok((select x ->> 'zip' from jsonb_array_elements(m -> 'locales') x where x ->> 'id' = 'zz-p2') = '77002', 'ver: estado y código postal si los tiene');
  select array_agg(x ->> 'id' order by x ->> 'id') into v_ids from jsonb_array_elements(m -> 'zonas') x;
  perform prueba.ok(v_ids = array['zz-zh'], 'ver: solo las zonas del mercado');
  perform prueba.ok(public.tabaco_mapa_ver('zz-codigo-inventado') ->> 'estado' = 'no_existe', 'ver: un código inventado no abre nada');
  begin
    perform public.tabaco_mapa_enlaces();
    st := 'visto';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '42501', 'sin cuenta no se ven los enlaces');
  begin
    perform public.tabaco_mapa_crear('Para otro', 'zz-hou', 30);
    st := 'creado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '42501', 'sin cuenta no se crean enlaces');
  begin
    perform 1 from tabaco.enlaces_mapa;
    st := 'leído';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '42501', 'sin cuenta no se lee la tabla de enlaces');
  reset role;
  perform prueba.ok((select vistas from tabaco.enlaces_mapa where id = v_id) = 1, 'se cuenta cada vez que se abre');

  -- Administración lo ve en la lista y lo anula: deja de abrir.
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  r := public.tabaco_mapa_enlaces();
  perform prueba.ok(r -> 0 ->> 'nombre' = 'Para Ana Prueba' and (r -> 0 ->> 'vistas')::int = 1 and r -> 0 ->> 'estado' = 'vigente' and r -> 0 -> 'token' is null,
    'la lista: para quién, cuántas veces se abrió y si vale (sin el código)');
  perform public.tabaco_mapa_anular(v_id);
  reset role;
  set local role anon;
  perform prueba.ok(public.tabaco_mapa_ver(v_token) ->> 'estado' = 'anulado', 'anulado: ya no abre');
  reset role;

  -- Vencido: tampoco abre.
  update tabaco.enlaces_mapa set anulado_en = null, vence_en = now() - interval '1 minute' where id = v_id;
  set local role anon;
  perform prueba.ok(public.tabaco_mapa_ver(v_token) ->> 'estado' = 'vencido', 'vencido: ya no abre');
  reset role;
end $$;
