-- Programa de Tabaco · 8: la compra del sitio ya no pide fecha de nacimiento.
--
-- Basta con que el cliente marque «Confirmo que tengo 21 años o más» (`ageConfirm`), además de la puerta de
-- edad al entrar al sitio. La fecha era otra declaración del cliente (no verificaba nada más) y no se
-- guardaba. Si un navegador con la versión anterior del sitio la manda, se ignora. La identificación se
-- pide al entregar. `tabaco_web.ajustes.edad_minima` sigue fijando la edad que se muestra en la casilla.
--
-- Igual que en 6, salvo la fecha: mismos datos, misma clave de intento, mismo paso a la app.

create or replace function public.tabaco_web_pedido(p_cesta text, p_clave text, p_idioma text, p_datos jsonb, p_total_esperado integer, p_acceso text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_aj tabaco_web.ajustes;
  v_prev text;
  v_err jsonb := '{}'::jsonb;
  v_c jsonb := '{}'::jsonb;
  v_campos text[] := array['name', 'email', 'phone', 'line1', 'line2', 'city', 'state', 'zip'];
  v_largos integer[] := array[120, 160, 30, 160, 160, 80, 2, 10];
  v_req text[] := array['name', 'email', 'line1', 'city', 'state', 'zip'];
  v_val text;
  v_lineas jsonb;
  v_inactivos text[];
  v_unidades integer;
  v_subtotal integer;
  v_total integer;
  v_ref text;
  v_prueba boolean;
  v_lang text := case when p_idioma = 'en' then 'en' else 'es' end;
  i integer;
begin
  if p_clave is null or p_clave !~ '^[A-Za-z0-9_-]{16,80}$' or p_acceso is null or p_acceso !~ '^[0-9a-f]{64}$'
     or p_datos is null or jsonb_typeof(p_datos) <> 'object' or pg_column_size(p_datos) > 8000 then
    return jsonb_build_object('error', 'bad_request');
  end if;
  select p.ref into v_prev from tabaco_web.pedidos p where p.clave = p_clave;
  if v_prev is not null then
    return jsonb_build_object('ref', v_prev, 'lang', (select p.idioma from tabaco_web.pedidos p where p.ref = v_prev), 'existed', true);
  end if;
  select * into v_aj from tabaco_web.ajustes;

  for i in 1 .. array_length(v_campos, 1) loop
    v_val := tabaco_web.campo(p_datos, v_campos[i], v_largos[i]);
    if v_val is null then
      v_err := v_err || jsonb_build_object(v_campos[i], 'too_long');
    elsif v_val = '' and v_campos[i] = any(v_req) then
      v_err := v_err || jsonb_build_object(v_campos[i], 'required');
    else
      v_c := v_c || jsonb_build_object(v_campos[i], v_val);
    end if;
  end loop;
  if v_c ? 'email' and v_c ->> 'email' <> '' and not tabaco_web.es_correo(v_c ->> 'email') then
    v_err := v_err || jsonb_build_object('email', 'email');
  end if;
  if coalesce(v_c ->> 'phone', '') <> '' and (v_c ->> 'phone') !~ '^[+()\d][\d\s()+.-]{6,29}$' then
    v_err := v_err || jsonb_build_object('phone', 'invalid');
  end if;
  if coalesce(v_c ->> 'zip', '') <> '' and (v_c ->> 'zip') !~ '^\d{5}(-\d{4})?$' then
    v_err := v_err || jsonb_build_object('zip', 'invalid');
  end if;
  if coalesce(v_c ->> 'state', '') <> '' then
    v_c := v_c || jsonb_build_object('state', upper(v_c ->> 'state'));
    if (v_c ->> 'state') !~ '^[A-Z]{2}$' then
      v_err := v_err || jsonb_build_object('state', 'invalid');
    end if;
  end if;
  if coalesce(p_datos -> 'ageConfirm', 'false'::jsonb) <> 'true'::jsonb then
    v_err := v_err || jsonb_build_object('ageConfirm', 'required');
  end if;
  if v_err <> '{}'::jsonb then
    return jsonb_build_object('error', 'validation', 'errors', v_err);
  end if;
  if not ((v_c ->> 'state') = any(v_aj.estados)) then
    return jsonb_build_object('error', 'destination', 'errors', jsonb_build_object('state', 'destination'));
  end if;
  if not v_aj.pedidos_abiertos then
    return jsonb_build_object('error', 'payment_unavailable');
  end if;

  -- Las líneas, con el precio de aquí.
  select array_agg(l.sku order by l.agregada_en) filter (where not p.activo),
         jsonb_agg(jsonb_build_object('sku', p.sku, 'name', p.nombre, 'presentation', p.presentacion, 'qty', l.cantidad,
                                      'unitCents', p.precio_centavos, 'lineCents', p.precio_centavos * l.cantidad)
                   order by l.agregada_en, l.sku) filter (where p.activo),
         coalesce(sum(l.cantidad) filter (where p.activo), 0),
         coalesce(sum(p.precio_centavos * l.cantidad) filter (where p.activo), 0)
    into v_inactivos, v_lineas, v_unidades, v_subtotal
    from tabaco_web.cesta_lineas l join tabaco_web.productos p on p.sku = l.sku
   where p_cesta ~ '^[A-Za-z0-9_-]{20,40}$' and l.cesta = p_cesta;
  if v_inactivos is not null then
    return jsonb_build_object('error', 'unavailable', 'skus', to_jsonb(v_inactivos));
  end if;
  if v_lineas is null then
    return jsonb_build_object('error', 'cart_empty');
  end if;
  v_total := v_subtotal + v_aj.envio_centavos;
  if p_total_esperado is not null and p_total_esperado <> v_total then
    return jsonb_build_object('error', 'price_changed', 'totalCents', v_total);
  end if;
  if tabaco_web.frenado() then
    return jsonb_build_object('error', 'busy');
  end if;

  v_prueba := tabaco_web.es_prueba(v_c ->> 'email');
  perform tabaco_web.limpiar();
  loop
    v_ref := tabaco_web.ref_nueva(case when v_prueba then 'TEST' else 'TNC' end);
    exit when not exists (select 1 from tabaco_web.pedidos p where p.ref = v_ref);
  end loop;
  insert into tabaco_web.pedidos (ref, clave, cesta, idioma, cliente, envio, lineas, unidades, subtotal_centavos, envio_centavos,
                                  total_centavos, accesos, prueba)
  values (v_ref, p_clave, p_cesta, v_lang,
          jsonb_build_object('name', v_c ->> 'name', 'email', v_c ->> 'email', 'phone', coalesce(v_c ->> 'phone', '')),
          jsonb_build_object('line1', v_c ->> 'line1', 'line2', coalesce(v_c ->> 'line2', ''), 'city', v_c ->> 'city',
                             'state', v_c ->> 'state', 'zip', v_c ->> 'zip', 'country', 'US'),
          v_lineas, v_unidades, v_subtotal, v_aj.envio_centavos, v_total, array[p_acceso], v_prueba)
  on conflict (clave) do nothing;
  if not found then
    select p.ref into v_prev from tabaco_web.pedidos p where p.clave = p_clave;
    return jsonb_build_object('ref', v_prev, 'lang', v_lang, 'existed', true);
  end if;

  -- Lo pedido sale de la cesta (lo que se añada después, se queda).
  delete from tabaco_web.cesta_lineas l where l.cesta = p_cesta;

  if not v_prueba then
    perform tabaco.web_a_la_app(v_ref, jsonb_build_object(
      'kind', 'pedido', 'lang', v_lang,
      'name', v_c ->> 'name', 'company', '', 'email', v_c ->> 'email', 'phone', coalesce(v_c ->> 'phone', ''),
      'message', '', 'fields', '{}'::jsonb,
      'lines', (select jsonb_agg(jsonb_build_object('sku', x ->> 'sku', 'name', x ->> 'name', 'presentation', x ->> 'presentation',
                                                    'qty', (x ->> 'qty')::integer,
                                                    'unitPrice', (x ->> 'unitCents')::numeric / 100,
                                                    'lineTotal', (x ->> 'lineCents')::numeric / 100))
                  from jsonb_array_elements(v_lineas) x),
      'units', v_unidades, 'total', v_total::numeric / 100,
      'shipping', jsonb_build_object('line1', v_c ->> 'line1', 'line2', coalesce(v_c ->> 'line2', ''), 'city', v_c ->> 'city',
                                     'state', v_c ->> 'state', 'zip', v_c ->> 'zip'),
      'ageChecked', true));
  end if;
  return jsonb_build_object('ref', v_ref, 'lang', v_lang, 'existed', false, 'test', v_prueba);
end $$;

comment on function public.tabaco_web_pedido(text, text, text, jsonb, integer, text) is 'Sitio web: crea el pedido por confirmar desde la cesta (una sola vez por clave) y lo pasa a la app. Edad: casilla 21+ (sin fecha de nacimiento).';

revoke all on function public.tabaco_web_pedido(text, text, text, jsonb, integer, text) from public;
grant execute on function public.tabaco_web_pedido(text, text, text, jsonb, integer, text) to anon, authenticated;
