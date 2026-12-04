-- Ronda 8 · Un vendedor anota el pago de SUS ventas (en firme), desde su teléfono, con el servidor.
--
-- Hasta ahora el servidor rechazaba cualquier pago que mandara un vendedor («Los pagos de una factura
-- los anota Administración»). Con esta migración:
--   · Un vendedor puede GUARDAR UN PAGO NUEVO de una venta suya (la factura lleva su sellerId y el local
--     es suyo), a su nombre (recordedBy = él), por más de 0 y sin pasar de lo que se debe. No puede
--     cambiar ni borrar un pago ya guardado, ni anularlo (eso lo hace Administración, con motivo), ni
--     anotar pagos de liquidaciones, de la venta rápida del almacén o de las ventas de otro vendedor.
--   · Puede guardar su factura cambiando SOLO lo pagado (paid, status, paidAt). El servidor no le cree
--     esos números: al final de la tanda los vuelve a sacar de los pagos que cuentan (los no anulados).
--   · La app pregunta `public.tabaco_capacidades()` para saber si ya puede ofrecerle «Registrar pago»
--     al vendedor (sin esta migración la función no existe y la app no se lo ofrece).
--
-- No toca datos: no cambia ni borra ningún registro guardado. Solo reglas (funciones).
-- Se puede correr dos veces sin romper nada.

-- ---------- Lo que ya sabe hacer el servidor ----------

create or replace function public.tabaco_capacidades() returns jsonb
language sql stable set search_path = '' as $$
  select '{"pagosDeVendedor": true}'::jsonb
$$;
comment on function public.tabaco_capacidades() is 'Programa de Tabaco: lo que el servidor ya acepta (la app lo pregunta antes de ofrecerlo).';

-- ---------- Lo pagado de una factura, sacado de sus pagos ----------

-- La suma de los pagos que cuentan (no anulados) de una factura.
create or replace function tabaco.pagado_de(p_factura text) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(round(sum(nullif(p.datos->>'amount', '')::numeric), 2), 0)
    from tabaco.registros p
   where p.tabla = 'payments' and not p.borrado
     and p.datos->>'invoiceId' = p_factura
     and (p.datos->'anulado' is null or jsonb_typeof(p.datos->'anulado') = 'null')
$$;

-- Pone lo pagado, el estado y el día en que quedó pagada de una factura según sus pagos.
create or replace function tabaco.recalcular_pagado(p_factura text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_total numeric;
  v_pagado numeric := tabaco.pagado_de(p_factura);
  v_estado text;
begin
  select coalesce(nullif(r.datos->>'total', '')::numeric, 0) into v_total
    from tabaco.registros r where r.tabla = 'invoices' and r.id = p_factura and not r.borrado;
  if not found then
    return;
  end if;
  v_estado := case when v_pagado <= 0 then 'pendiente' when round(v_total - v_pagado, 2) <= 0 then 'pagada' else 'parcial' end;
  update tabaco.registros r
     set datos = case
                   when v_estado = 'pagada' then
                     r.datos || jsonb_build_object('paid', v_pagado, 'status', v_estado,
                       'paidAt', coalesce(r.datos->>'paidAt', to_char(pg_catalog.now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')))
                   else (r.datos - 'paidAt') || jsonb_build_object('paid', v_pagado, 'status', v_estado)
                 end
   where r.tabla = 'invoices' and r.id = p_factura and not r.borrado
     and (r.datos->'paid' is distinct from to_jsonb(v_pagado) or r.datos->>'status' is distinct from v_estado
          or (v_estado = 'pagada') = (r.datos->>'paidAt' is null));
end $$;

-- Pone el costo a una venta, factura o devolución que guardó un vendedor (como en tabaco_5) y, en una
-- factura, lo pagado según sus pagos (el vendedor no decide lo pagado: lo dicen los pagos).
create or replace function tabaco.costear(p_tabla text, p_id text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_tabla in ('salesReports', 'invoices') then
    update tabaco.registros r set datos = r.datos || jsonb_build_object('lines', tabaco.costear_lineas(r.datos->'lines'))
     where r.tabla = p_tabla and r.id = p_id and not r.borrado;
    if p_tabla = 'invoices' then
      perform tabaco.recalcular_pagado(p_id);
    end if;
  elsif p_tabla = 'returns' then
    -- La devolución o merma: lo que salió del local, lote por lote (sus movimientos).
    update tabaco.registros r set datos = r.datos || jsonb_build_object('cost', (
             select coalesce(round(sum(coalesce(nullif(m.datos->>'qty', '')::numeric, 0) * tabaco.costo_lote(m.datos->>'lotId', m.datos->>'productId')), 2), 0)
               from tabaco.registros m
              where m.tabla = 'movements' and not m.borrado and m.datos->>'refId' = p_id))
     where r.tabla = 'returns' and r.id = p_id and not r.borrado;
  end if;
end $$;

-- ---------- Lo que puede guardar un vendedor: pagos de sus ventas ----------

-- La revisión de tabaco_5 queda tal cual, con otro nombre; la nueva mira primero los pagos.
do $$
begin
  if to_regprocedure('tabaco.revisar_vendedor_r5(text, text, text, text, jsonb)') is null then
    alter function tabaco.revisar_vendedor(text, text, text, text, jsonb) rename to revisar_vendedor_r5;
  end if;
end $$;

create or replace function tabaco.revisar_vendedor(p_yo text, p_tabla text, p_id text, p_op text, p_datos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_viejo tabaco.registros;
  v_factura tabaco.registros;
  v_monto numeric;
  v_debe numeric;
begin
  if p_op = 'guardar' and p_tabla = 'payments' then
    if exists (select 1 from tabaco.registros r where r.tabla = 'payments' and r.id = p_id and not r.borrado) then
      perform tabaco.no_vendedor('Un pago anotado no se cambia: si está mal, Administración lo anula con el motivo.');
    end if;
    if p_datos->>'recordedBy' is distinct from p_yo then
      perform tabaco.no_vendedor('Un pago lo anota quien lo recibe, a su nombre.');
    end if;
    if (p_datos->'anulado' is not null and jsonb_typeof(p_datos->'anulado') <> 'null') or coalesce(p_datos->>'settlementId', '') <> '' then
      perform tabaco.no_vendedor('Anular un pago o cobrar una liquidación lo hace Administración.');
    end if;
    select * into v_factura from tabaco.registros r where r.tabla = 'invoices' and r.id = p_datos->>'invoiceId' and not r.borrado;
    if not found
       or v_factura.datos->>'sellerId' is distinct from p_yo
       or not tabaco.es_mio(p_yo, v_factura.datos->>'storeId')
       or p_datos->>'storeId' is distinct from v_factura.datos->>'storeId' then
      perform tabaco.no_vendedor('Solo anotas pagos de tus ventas.');
    end if;
    if v_factura.datos->'anulada' is not null and jsonb_typeof(v_factura.datos->'anulada') <> 'null' then
      perform tabaco.no_vendedor('Esa venta está anulada: no se le anotan pagos.');
    end if;
    if jsonb_typeof(p_datos->'amount') is distinct from 'number' then
      perform tabaco.no_vendedor('El pago necesita el monto.');
    end if;
    v_monto := (p_datos->>'amount')::numeric;
    v_debe := round(coalesce(nullif(v_factura.datos->>'total', '')::numeric, 0) - tabaco.pagado_de(v_factura.id), 2);
    if v_monto <= 0 or v_monto > v_debe + 0.001 then
      perform tabaco.no_vendedor(format('El pago no puede pasar de lo que se debe (%s).', v_debe));
    end if;
    return;
  end if;

  -- Su factura con solo lo pagado cambiado (las líneas le llegan sin costo): se acepta y, al final de
  -- la tanda, el servidor pone lo pagado según los pagos (tabaco.costear → tabaco.recalcular_pagado).
  if p_op = 'guardar' and p_tabla = 'invoices' then
    select * into v_viejo from tabaco.registros r where r.tabla = 'invoices' and r.id = p_id and not r.borrado;
    if found
       and v_viejo.datos->>'sellerId' = p_yo
       and tabaco.es_mio(p_yo, v_viejo.datos->>'storeId')
       and (p_datos - 'paid' - 'status' - 'paidAt' - 'lines') = (v_viejo.datos - 'paid' - 'status' - 'paidAt' - 'lines')
       and tabaco.sin_costo(p_datos->'lines') = tabaco.sin_costo(v_viejo.datos->'lines') then
      return;
    end if;
  end if;

  perform tabaco.revisar_vendedor_r5(p_yo, p_tabla, p_id, p_op, p_datos);
end $$;

-- ---------- Permisos ----------

-- Las funciones internas no las llama nadie desde afuera (las usa tabaco_aplicar, que corre como dueño).
revoke all on function tabaco.pagado_de(text) from public, anon, authenticated;
revoke all on function tabaco.recalcular_pagado(text) from public, anon, authenticated;
revoke all on function tabaco.costear(text, text) from public, anon, authenticated;
revoke all on function tabaco.revisar_vendedor(text, text, text, text, jsonb) from public, anon, authenticated;
revoke all on function tabaco.revisar_vendedor_r5(text, text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.tabaco_capacidades() from public, anon;
grant execute on function public.tabaco_capacidades() to authenticated;
