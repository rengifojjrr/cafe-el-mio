-- Prueba de la migración 14: el turno del asistente. Solo pregunta quien tiene cuenta activa en el programa, el rol sale
-- de la base, y los topes (40 por persona, 200 entre todos) cortan. Datos inventados; corre dentro de una transacción.
do $$
declare
  v_admin uuid := gen_random_uuid();
  v_v1 uuid := gen_random_uuid();
  v_baja uuid := gen_random_uuid();
  v_otra uuid := gen_random_uuid();
  v_hoy date := (now() at time zone 'America/New_York')::date;
  r jsonb;
  st text;
  u uuid;
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
  select '00000000-0000-0000-0000-000000000000', x, 'authenticated', 'authenticated', e, '', now(), now(), now(), '{"programa":"tabaco"}', '{}'
    from (values (v_admin, 'prueba14.admin@example.com'), (v_v1, 'prueba14.v1@example.com'),
                 (v_baja, 'prueba14.baja@example.com'), (v_otra, 'prueba14.otra@example.com')) t(x, e);
  insert into tabaco.cuentas (usuario, rol, usuario_app, nombre, activa) values
    (v_admin, 'admin', 'zz-admin', 'Admin prueba', true),
    (v_v1, 'seller', 'zz-v1', 'Vendedor uno', true),
    (v_baja, 'seller', 'zz-v2', 'Vendedor de baja', false);
  insert into tabaco.asistente_uso (usuario, dia, preguntas) values (v_admin, v_hoy - 31, 5), (v_admin, v_hoy - 1, 40);

  set local role authenticated;

  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  r := public.tabaco_asistente_turno();
  perform prueba.ok(r = '{"ok": true, "rol": "admin", "restantes": 39}'::jsonb, 'turno: dice el rol y lo que queda (lo de ayer no cuenta)');
  perform set_config('request.jwt.claims', json_build_object('sub', v_v1, 'role', 'authenticated')::text, true);
  perform prueba.ok(public.tabaco_asistente_turno() ->> 'rol' = 'seller', 'turno: el vendedor es vendedor');

  foreach u in array array[v_baja, v_otra] loop
    perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
    st := null;
    begin
      perform public.tabaco_asistente_turno();
    exception when others then
      st := sqlstate;
    end;
    perform prueba.ok(st = '42501', 'turno: sin cuenta activa en el programa, no');
  end loop;

  -- La tabla no se lee ni se escribe desde la app.
  st := null;
  begin
    perform 1 from tabaco.asistente_uso;
  exception when others then
    st := sqlstate;
  end;
  perform prueba.ok(st = '42501', 'uso: nadie lo lee desde la app');

  reset role;
  perform prueba.ok(not exists (select 1 from tabaco.asistente_uso where dia < v_hoy - 30), 'uso: lo de hace más de 30 días se borra solo');
  update tabaco.asistente_uso set preguntas = 40 where usuario = v_admin and dia = v_hoy;
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform prueba.ok(public.tabaco_asistente_turno() = '{"ok": false, "motivo": "tope"}'::jsonb, 'tope: 40 al día por persona');
  perform set_config('request.jwt.claims', json_build_object('sub', v_v1, 'role', 'authenticated')::text, true);
  perform prueba.ok((public.tabaco_asistente_turno() ->> 'ok')::boolean, 'tope: el de uno no frena a otro');
  reset role;
  perform prueba.ok((select preguntas from tabaco.asistente_uso where usuario = v_admin and dia = v_hoy) = 40, 'tope: no sigue sumando');
  insert into tabaco.asistente_uso (usuario, dia, preguntas) select gen_random_uuid(), v_hoy, 40 from generate_series(1, 4);
  set local role authenticated;
  perform prueba.ok(public.tabaco_asistente_turno() ->> 'motivo' = 'lleno', 'tope: 200 al día entre todos');

  reset role;
  perform prueba.ok(not has_function_privilege('anon', 'public.tabaco_asistente_turno()', 'execute'), 'turno: sin sesión no se puede llamar');
end $$;
