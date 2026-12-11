-- Simulacro de restauración (docs/SEGURIDAD.md, punto 14). Se arma un programa pequeño, se hace la copia
-- diaria, se «rompe» todo lo que puede romperse (un cobro cambiado, un local borrado, un producto que
-- desaparece de la tabla, uno nuevo que no estaba) y se vuelve a la copia. Tiene que quedar idéntico a como
-- estaba, sin tocar la auditoría, con lo de después marcado como borrado y con la vuelta atrás posible.
-- Datos inventados (zz-…). La corre `correr.sh` dentro de una transacción que se deshace.

insert into tabaco.registros (tabla, id, datos) values
  ('stores', 'zz-l1', '{"name": "Local de prueba 1", "status": "activo"}'),
  ('stores', 'zz-l2', '{"name": "Local de prueba 2", "status": "prospecto"}'),
  ('products', 'zz-p1', '{"name": "Puro de prueba", "cost": 2}'),
  ('payments', 'zz-c1', '{"amount": 40, "method": "efectivo", "at": "2026-12-11"}'),
  ('audit', 'zz-a1', '{"action": "inicio"}');
create temp table foto_antes on commit drop as select tabla, id, datos, borrado from tabaco.registros;

do $$
declare
  v_copia bigint;
  v_previa bigint;
  r jsonb;
begin
  v_copia := tabaco.hacer_copia('diaria');
  perform prueba.ok((select registros from tabaco.copias where id = v_copia) = (select count(*) from tabaco.registros)
    and (select count(*) from tabaco.copias_registros where copia = v_copia) = (select count(*) from tabaco.registros),
    'simulacro: la copia diaria guarda todos los registros');

  -- El desastre.
  update tabaco.registros set datos = datos || '{"amount": 4000}' where tabla = 'payments' and id = 'zz-c1';
  update tabaco.registros set borrado = true, datos = '{}' where tabla = 'stores' and id = 'zz-l1';
  delete from tabaco.registros where tabla = 'products' and id = 'zz-p1';
  insert into tabaco.registros (tabla, id, datos) values ('stores', 'zz-l3', '{"name": "Creado después de la copia"}');
  insert into tabaco.registros (tabla, id, datos) values ('audit', 'zz-a2', '{"action": "después"}');

  r := tabaco.restaurar_copia(v_copia);
  perform prueba.ok(not exists (
      select tabla, id, datos, borrado from foto_antes where tabla <> 'audit'
      except
      select tabla, id, datos, borrado from tabaco.registros where tabla <> 'audit'),
    'simulacro: cada registro vuelve a como estaba (el cobro, el local borrado, el producto que faltaba)');
  perform prueba.ok((select borrado and datos = '{}' from tabaco.registros where tabla = 'stores' and id = 'zz-l3'),
    'simulacro: lo creado después de la copia queda borrado (y los teléfonos se enteran)');
  perform prueba.ok((select count(*) from tabaco.registros where tabla = 'audit' and not borrado) = 2,
    'simulacro: la auditoría no se toca (ni lo anotado después de la copia)');
  perform prueba.ok((r ->> 'cambiados')::int = 2 and (r ->> 'agregados')::int = 1 and (r ->> 'borrados')::int = 1,
    'simulacro: dice qué hizo (2 cambiados, 1 agregado, 1 borrado)');

  -- Antes de restaurar se copió lo de ese momento: la restauración se puede deshacer.
  v_previa := (r ->> 'copia_previa')::bigint;
  perform prueba.ok(exists (select 1 from tabaco.copias where id = v_previa and motivo = 'antes de restaurar la copia ' || v_copia),
    'simulacro: antes de restaurar queda una copia de lo de ese momento');
  perform tabaco.restaurar_copia(v_previa);
  perform prueba.ok((select datos ->> 'amount' from tabaco.registros where tabla = 'payments' and id = 'zz-c1') = '4000'
    and (select borrado from tabaco.registros where tabla = 'stores' and id = 'zz-l1')
    and not (select borrado from tabaco.registros where tabla = 'stores' and id = 'zz-l3'),
    'simulacro: volver a la copia previa deshace la restauración');
end $$;
