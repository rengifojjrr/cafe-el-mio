-- Prueba de la migración 8 (y del pedido del sitio de la 6): la compra pide la casilla 21+ y no la fecha de
-- nacimiento. Se llama como lo hace el sitio: con el rol anon. Datos inventados (PRB-…, zz-…, tienda-prueba.com).
-- La corre `correr.sh` dentro de una transacción que se deshace: no deja nada.

-- Productos de prueba, sin envío, y un administrador de la app que debe recibir el aviso.
insert into tabaco_web.productos (sku, nombre, presentacion, precio_centavos, activo)
values ('PRB-001', 'Puro de prueba', 'Caja de 10', 4000, true),
       ('PRB-002', 'Retirado de prueba', 'Caja de 20', 9000, false);
update tabaco_web.ajustes set estados = '{FL}', envio_centavos = 0, pedidos_abiertos = true, edad_minima = 21;
insert into tabaco.registros (tabla, id, datos) values ('users', 'zz-admin', '{"role": "admin", "name": "Admin de prueba"}');

do $$
declare
  v_cesta text := 'cesta_prueba_00000000000001';
  v_cesta2 text := 'cesta_prueba_00000000000002';
  v_acceso text := repeat('a', 64);
  v_datos jsonb := jsonb_build_object('name', 'Cliente de Prueba', 'email', 'cliente@tienda-prueba.com', 'phone', '',
                                      'line1', '100 Test St', 'line2', '', 'city', 'Miami', 'state', 'FL', 'zip', '33101',
                                      'ageConfirm', true);
  r jsonb;
  r2 jsonb;
  v_ref text;
  v_pedido tabaco_web.pedidos;
  v_web jsonb;
begin
  -- Los ajustes públicos: la edad de la casilla y solo el precio de lo activo.
  set local role anon;
  r := public.tabaco_web_ajustes();
  reset role;
  perform prueba.ok((r ->> 'minAge')::integer = 21, 'ajustes: la casilla dice 21 años');
  perform prueba.ok(r -> 'prices' = '{"PRB-001": 4000}'::jsonb, 'ajustes: precio solo de lo activo');

  -- Sin marcar la casilla 21+: no hay pedido, y el único error es la casilla.
  set local role anon;
  perform public.tabaco_web_cesta_cambiar(v_cesta, 'add', 'PRB-001', 2);
  r := public.tabaco_web_pedido(v_cesta, 'clave-prueba-sin-casilla-01', 'es', v_datos - 'ageConfirm', 8000, v_acceso);
  reset role;
  perform prueba.ok(r ->> 'error' = 'validation' and r -> 'errors' = '{"ageConfirm": "required"}'::jsonb,
                    'sin la casilla 21+: rechazado, solo por la casilla');
  r := public.tabaco_web_pedido(v_cesta, 'clave-prueba-sin-casilla-02', 'es', v_datos || '{"ageConfirm": false}', 8000, v_acceso);
  perform prueba.ok(r ->> 'error' = 'validation' and r -> 'errors' ? 'ageConfirm', 'con la casilla en false: rechazado');
  perform prueba.ok(not exists (select 1 from tabaco_web.pedidos), 'sin la casilla no se guarda ningún pedido');

  -- Con la casilla y SIN fecha de nacimiento: el pedido entra.
  set local role anon;
  r := public.tabaco_web_pedido(v_cesta, 'clave-prueba-con-casilla-01', 'es', v_datos, 8000, v_acceso);
  reset role;
  v_ref := r ->> 'ref';
  perform prueba.ok(r ->> 'error' is null and v_ref ~ '^TNC-' and (r ->> 'existed')::boolean = false,
                    'con la casilla y sin fecha: pedido ' || coalesce(v_ref, '(ninguno)'));
  select * into v_pedido from tabaco_web.pedidos where ref = v_ref;
  perform prueba.ok(v_pedido.total_centavos = 8000 and v_pedido.unidades = 2 and not v_pedido.prueba, 'total, unidades y no es de prueba');
  perform prueba.ok(not (v_pedido.cliente ? 'dob'), 'no se guarda ninguna fecha de nacimiento');
  perform prueba.ok(not exists (select 1 from tabaco_web.cesta_lineas where cesta = v_cesta), 'la cesta queda vacía');

  -- Llega a la app: el registro «Web» y el aviso al administrador.
  select datos into v_web from tabaco.registros where tabla = 'webRequests' and id = 'web-' || v_ref;
  perform prueba.ok(v_web ->> 'kind' = 'pedido' and v_web ->> 'status' = 'nuevo' and (v_web ->> 'ageChecked')::boolean,
                    'llega a la app como pedido nuevo, con la casilla 21+ marcada');
  perform prueba.ok(not (v_web ? 'dob'), 'la app tampoco recibe fecha de nacimiento');
  perform prueba.ok(exists (select 1 from tabaco.registros where tabla = 'notifications' and id = 'ntf-web-' || v_ref || '-zz-admin'
                              and datos ->> 'kind' = 'web_nueva'), 'el administrador recibe el aviso');

  -- Doble clic (misma clave): el mismo pedido, sin otro aviso.
  set local role anon;
  r2 := public.tabaco_web_pedido(v_cesta, 'clave-prueba-con-casilla-01', 'es', v_datos, 8000, v_acceso);
  reset role;
  perform prueba.ok(r2 ->> 'ref' = v_ref and (r2 ->> 'existed')::boolean, 'doble clic: el mismo pedido');
  perform prueba.ok((select count(*) from tabaco_web.pedidos) = 1, 'doble clic: un solo pedido guardado');

  -- Un navegador con la versión anterior del sitio manda la fecha (aunque sea de un menor): se ignora.
  set local role anon;
  perform public.tabaco_web_cesta_cambiar(v_cesta2, 'add', 'PRB-001', 1);
  r := public.tabaco_web_pedido(v_cesta2, 'clave-prueba-sitio-viejo-01', 'es', v_datos || '{"dob": "2015-01-01"}', 4000, v_acceso);
  reset role;
  perform prueba.ok(r ->> 'error' is null and r ->> 'ref' ~ '^TNC-', 'la fecha que mande el sitio viejo se ignora');
  perform prueba.ok(not ((select cliente from tabaco_web.pedidos where ref = r ->> 'ref') ? 'dob'), 'y tampoco se guarda');

  -- Las demás reglas siguen igual.
  set local role anon;
  perform public.tabaco_web_cesta_cambiar(v_cesta2, 'add', 'PRB-001', 1);
  r := public.tabaco_web_pedido(v_cesta2, 'clave-prueba-destino-0001', 'es', v_datos || '{"state": "TX"}', 4000, v_acceso);
  perform prueba.ok(r ->> 'error' = 'destination', 'destino fuera de lo permitido: rechazado');
  r := public.tabaco_web_pedido(v_cesta2, 'clave-prueba-precio-00001', 'es', v_datos, 3999, v_acceso);
  perform prueba.ok(r ->> 'error' = 'price_changed' and (r ->> 'totalCents')::integer = 4000, 'total distinto al del servidor: rechazado');
  r := public.tabaco_web_pedido(v_cesta2, 'clave-prueba-correo-00001', 'es', v_datos || '{"email": "prueba@example.com"}', 4000, v_acceso);
  reset role;
  perform prueba.ok(r ->> 'ref' ~ '^TEST-' and (r ->> 'test')::boolean, 'correo de prueba: pedido de PRUEBA');
  perform prueba.ok(not exists (select 1 from tabaco.registros where tabla = 'webRequests' and id = 'web-' || (r ->> 'ref')),
                    'el pedido de PRUEBA no llega a la app');

  -- El sitio no puede leer las tablas: solo entra por las funciones.
  set local role anon;
  begin
    perform 1 from tabaco_web.pedidos;
    reset role;
    perform prueba.ok(false, 'anon leyó tabaco_web.pedidos');
  exception when insufficient_privilege then
    reset role;
    perform prueba.ok(true, 'como anon, leer los pedidos directamente: permiso denegado');
  end;
  perform prueba.ok(not has_table_privilege('anon', 'tabaco_web.pedidos', 'select')
                    and not has_table_privilege('anon', 'tabaco.registros', 'select'), 'anon no lee pedidos ni registros directamente');
  perform prueba.ok(has_function_privilege('anon', 'public.tabaco_web_pedido(text, text, text, jsonb, integer, text)', 'execute'),
                    'anon sí puede llamar a la función del pedido');
end $$;
