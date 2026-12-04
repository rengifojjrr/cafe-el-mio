-- Prueba de la migración 9: un vendedor anota pagos de SUS ventas y el servidor saca lo pagado de los
-- pagos. Datos inventados (zz-…, @example.com). La corre `correr.sh` dentro de una transacción que se
-- deshace: no deja nada.
do $$
declare
  v_admin uuid := gen_random_uuid();
  v_v1 uuid := gen_random_uuid();
  v_v2 uuid := gen_random_uuid();
  f jsonb;
  st text;
  -- La factura como la tiene el vendedor en su teléfono (las líneas le llegan sin costo).
  lineas_sin_costo constant jsonb := '[{"productId":"zz-p1","qty":4,"unitPrice":25,"amount":100,"cost":0,"lots":[{"lotId":"zz-l1","qty":4,"unitCost":0}]}]';
  base_f1 constant jsonb := '{"code":"F-9001","storeId":"zz-loc1","sellerId":"zz-v1","origin":"entrega","total":100,"paid":0,"status":"pendiente","issuedAt":"2026-12-01T15:00:00.000Z","dueOn":"2026-12-08","creditDays":7}';
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
  select '00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated', e, '', now(), now(), now(), '{"programa":"tabaco"}', '{}'
    from (values (v_admin, 'prueba9.admin@example.com'), (v_v1, 'prueba9.v1@example.com'), (v_v2, 'prueba9.v2@example.com')) t(u, e);
  insert into tabaco.cuentas (usuario, rol, usuario_app, nombre) values
    (v_admin, 'admin', 'zz-admin', 'Admin prueba'),
    (v_v1, 'seller', 'zz-v1', 'Vendedor uno'),
    (v_v2, 'seller', 'zz-v2', 'Vendedor dos');
  insert into tabaco.registros (tabla, id, datos) values
    ('users', 'zz-admin', '{"role":"admin","name":"Admin prueba"}'),
    ('users', 'zz-v1', '{"role":"seller","name":"Vendedor uno"}'),
    ('users', 'zz-v2', '{"role":"seller","name":"Vendedor dos"}'),
    ('stores', 'zz-loc1', '{"name":"Local uno","sellerId":"zz-v1","status":"activo","saleMode":"firme","creditDays":7}'),
    ('stores', 'zz-loc2', '{"name":"Local dos","sellerId":"zz-v2","status":"activo","saleMode":"firme","creditDays":7}'),
    ('products', 'zz-p1', '{"name":"Producto","priceToStore":20,"cost":8}'),
    ('lots', 'zz-l1', '{"productId":"zz-p1","unitCost":8,"code":"L1"}'),
    -- Su venta (con el costo que él no ve), la de otro vendedor y una venta rápida del almacén (sin vendedor).
    ('invoices', 'zz-f1', base_f1 || jsonb_build_object('lines', '[{"productId":"zz-p1","qty":4,"unitPrice":25,"amount":100,"cost":32,"lots":[{"lotId":"zz-l1","qty":4,"unitCost":8}]}]'::jsonb)),
    ('invoices', 'zz-f2', '{"code":"F-9002","storeId":"zz-loc2","sellerId":"zz-v2","origin":"entrega","total":50,"paid":0,"status":"pendiente","lines":[]}'),
    ('invoices', 'zz-f3', '{"code":"F-9003","storeId":"zz-loc1","sellerId":null,"origin":"venta_rapida","total":40,"paid":0,"status":"pendiente","lines":[]}'),
    ('invoices', 'zz-f4', '{"code":"F-9004","storeId":"zz-loc1","sellerId":"zz-v1","origin":"entrega","total":30,"paid":0,"status":"pendiente","lines":[],"anulada":{"motivo":"prueba"}}');

  -- La app pregunta si ya puede ofrecerle «Registrar pago» al vendedor.
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', v_v1::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_v1, 'role', 'authenticated')::text, true);
  perform prueba.ok((public.tabaco_capacidades() ->> 'pagosDeVendedor')::boolean, 'capacidades: el servidor acepta pagos de vendedor');

  -- Un abono de 30 de su venta, con la factura como la manda la app (paid 30, parcial, líneas sin costo).
  perform public.tabaco_aplicar(jsonb_build_array(
    jsonb_build_object('tabla', 'payments', 'id', 'zz-pag1', 'op', 'guardar', 'datos', '{"invoiceId":"zz-f1","storeId":"zz-loc1","amount":30,"method":"efectivo","reference":"","at":"2026-12-03T15:00:00.000Z","recordedBy":"zz-v1","recordedByName":"Vendedor uno"}'::jsonb),
    jsonb_build_object('tabla', 'invoices', 'id', 'zz-f1', 'op', 'guardar', 'datos', base_f1 || jsonb_build_object('paid', 30, 'status', 'parcial', 'lines', lineas_sin_costo))));
  reset role;
  select datos into f from tabaco.registros where tabla = 'invoices' and id = 'zz-f1';
  perform prueba.ok((f ->> 'paid')::numeric = 30 and f ->> 'status' = 'parcial', 'abono de su venta: pago parcial, debe 70');
  perform prueba.ok((f -> 'lines' -> 0 ->> 'cost')::numeric = 32, 'las líneas vuelven a tener su costo (él no lo ve)');

  -- Primero la factura y después el pago (al revés): igual queda bien.
  set local role authenticated;
  perform public.tabaco_aplicar(jsonb_build_array(
    jsonb_build_object('tabla', 'invoices', 'id', 'zz-f1', 'op', 'guardar', 'datos', base_f1 || jsonb_build_object('paid', 50, 'status', 'parcial', 'lines', lineas_sin_costo)),
    jsonb_build_object('tabla', 'payments', 'id', 'zz-pag2', 'op', 'guardar', 'datos', '{"invoiceId":"zz-f1","storeId":"zz-loc1","amount":20,"method":"zelle","reference":"ZZ-1","at":"2026-12-03T16:00:00.000Z","recordedBy":"zz-v1"}'::jsonb)));
  reset role;
  perform prueba.ok((select (datos ->> 'paid')::numeric from tabaco.registros where tabla = 'invoices' and id = 'zz-f1') = 50, 'segundo abono (la factura antes que el pago): pagado 50');

  -- Si dice que pagó todo sin el pago que lo respalde, el servidor no le cree: lo pagado sale de los pagos.
  set local role authenticated;
  perform public.tabaco_aplicar(jsonb_build_array(
    jsonb_build_object('tabla', 'payments', 'id', 'zz-pag3', 'op', 'guardar', 'datos', '{"invoiceId":"zz-f1","storeId":"zz-loc1","amount":10,"method":"efectivo","reference":"","at":"2026-12-03T17:00:00.000Z","recordedBy":"zz-v1"}'::jsonb),
    jsonb_build_object('tabla', 'invoices', 'id', 'zz-f1', 'op', 'guardar', 'datos', base_f1 || jsonb_build_object('paid', 100, 'status', 'pagada', 'paidAt', '2026-12-03T17:00:00.000Z', 'lines', lineas_sin_costo))));
  reset role;
  select datos into f from tabaco.registros where tabla = 'invoices' and id = 'zz-f1';
  perform prueba.ok((f ->> 'paid')::numeric = 60 and f ->> 'status' = 'parcial' and not (f ? 'paidAt'), 'dice «pagada» con un pago de 10: queda en 60, parcial');

  -- Lo que no puede (cada uno rechazado con 22023: la app lo anota y sigue).
  set local role authenticated;
  begin
    perform public.tabaco_aplicar('[{"tabla":"payments","id":"zz-pag-x1","op":"guardar","datos":{"invoiceId":"zz-f1","storeId":"zz-loc1","amount":41,"method":"efectivo","recordedBy":"zz-v1"}}]'::jsonb);
    st := 'guardado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '22023', 'más de lo que se debe (41 de 40): rechazado');
  begin
    perform public.tabaco_aplicar('[{"tabla":"payments","id":"zz-pag-x2","op":"guardar","datos":{"invoiceId":"zz-f2","storeId":"zz-loc2","amount":5,"method":"efectivo","recordedBy":"zz-v1"}}]'::jsonb);
    st := 'guardado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '22023', 'pago de la venta de otro vendedor: rechazado');
  begin
    perform public.tabaco_aplicar('[{"tabla":"payments","id":"zz-pag-x3","op":"guardar","datos":{"invoiceId":"zz-f3","storeId":"zz-loc1","amount":5,"method":"efectivo","recordedBy":"zz-v1"}}]'::jsonb);
    st := 'guardado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '22023', 'pago de una venta rápida del almacén (sin vendedor): rechazado');
  begin
    perform public.tabaco_aplicar('[{"tabla":"payments","id":"zz-pag-x4","op":"guardar","datos":{"invoiceId":"zz-f1","storeId":"zz-loc1","amount":5,"method":"efectivo","recordedBy":"zz-v2"}}]'::jsonb);
    st := 'guardado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '22023', 'a nombre de otro: rechazado');
  begin
    perform public.tabaco_aplicar('[{"tabla":"payments","id":"zz-pag1","op":"guardar","datos":{"invoiceId":"zz-f1","storeId":"zz-loc1","amount":30,"method":"efectivo","recordedBy":"zz-v1","anulado":{"motivo":"me equivoqué"}}}]'::jsonb);
    st := 'guardado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '22023', 'anular (o cambiar) un pago ya anotado: rechazado');
  begin
    perform public.tabaco_aplicar('[{"tabla":"payments","id":"zz-pag2","op":"borrar"}]'::jsonb);
    st := 'borrado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '22023', 'borrar un pago: rechazado');
  begin
    perform public.tabaco_aplicar('[{"tabla":"payments","id":"zz-pag-x5","op":"guardar","datos":{"invoiceId":"zz-f4","storeId":"zz-loc1","amount":5,"method":"efectivo","recordedBy":"zz-v1"}}]'::jsonb);
    st := 'guardado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '22023', 'pago de una venta anulada: rechazado');
  begin
    perform public.tabaco_aplicar(jsonb_build_array(jsonb_build_object('tabla', 'invoices', 'id', 'zz-f1', 'op', 'guardar', 'datos', base_f1 || jsonb_build_object('total', 10, 'paid', 60, 'status', 'parcial', 'lines', lineas_sin_costo))));
    st := 'guardado';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  perform prueba.ok(st = '22023', 'cambiar el total de su factura: rechazado');
  reset role;
  perform prueba.ok((select count(*) from tabaco.registros where tabla = 'payments' and id like 'zz-pag-x%') = 0, 'ninguno de los rechazados quedó guardado');

  -- Paga lo que falta: Pagada, con el día.
  set local role authenticated;
  perform public.tabaco_aplicar(jsonb_build_array(
    jsonb_build_object('tabla', 'payments', 'id', 'zz-pag4', 'op', 'guardar', 'datos', '{"invoiceId":"zz-f1","storeId":"zz-loc1","amount":40,"method":"efectivo","reference":"","at":"2026-12-03T18:00:00.000Z","recordedBy":"zz-v1"}'::jsonb),
    jsonb_build_object('tabla', 'invoices', 'id', 'zz-f1', 'op', 'guardar', 'datos', base_f1 || jsonb_build_object('paid', 100, 'status', 'pagada', 'paidAt', '2026-12-03T18:00:00.000Z', 'lines', lineas_sin_costo))));
  reset role;
  select datos into f from tabaco.registros where tabla = 'invoices' and id = 'zz-f1';
  perform prueba.ok((f ->> 'paid')::numeric = 100 and f ->> 'status' = 'pagada' and f ->> 'paidAt' = '2026-12-03T18:00:00.000Z', 'paga lo que falta: Pagada, con el día');

  -- Administración anula un pago (como siempre: sin recálculo del servidor; la app manda lo pagado).
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', v_admin::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform public.tabaco_aplicar('[{"tabla":"payments","id":"zz-pag4","op":"guardar","datos":{"invoiceId":"zz-f1","storeId":"zz-loc1","amount":40,"method":"efectivo","recordedBy":"zz-v1","anulado":{"at":"2026-12-03T19:00:00.000Z","by":"zz-admin","byName":"Admin prueba","motivo":"se anotó dos veces"}}}]'::jsonb);
  reset role;
  perform prueba.ok(tabaco.pagado_de('zz-f1') = 60, 'un pago anulado deja de contar en lo pagado');
  perform prueba.ok(exists (select 1 from tabaco.registros where tabla = 'payments' and id = 'zz-pag4' and not borrado), 'el pago anulado no se borra');

  -- Lo de antes sigue igual: una factura NUEVA de un vendedor con algo pagado, no.
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', v_v1::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_v1, 'role', 'authenticated')::text, true);
  begin
    perform public.tabaco_aplicar('[{"tabla":"invoices","id":"zz-f5","op":"guardar","datos":{"code":"F-9005","storeId":"zz-loc1","sellerId":"zz-v1","total":10,"paid":10,"status":"pagada","lines":[]}}]'::jsonb);
    st := 'guardada';
  exception when others then get stacked diagnostics st = returned_sqlstate; end;
  reset role;
  perform prueba.ok(st = '22023', 'una factura nueva que llega pagada: rechazada (como antes)');
end $$;
