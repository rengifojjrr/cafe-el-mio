-- Programa de Tabaco · 6: el sitio web de la empresa escribe aquí.
--
-- El sitio público (otro proyecto, alojado aparte) guarda en el esquema `tabaco_web` la cesta de cada
-- visitante, los pedidos y las solicitudes (mayoristas, consulta de producto, contacto). Cada pedido o
-- solicitud entra también al programa como un registro `webRequests` y un aviso para cada
-- administrador: la app los baja con la sincronización de siempre.
--
-- Sin llaves secretas: el sitio llama a estas funciones con la llave pública del proyecto, igual que la
-- app. Por eso cada función es la que pone las reglas (y no el sitio):
--   · La cesta se abre con su id (aleatorio, 18 bytes, en una cookie del visitante).
--   · Un pedido se ve solo con su enlace de acceso: aquí se guarda el SHA-256, nunca el enlace.
--   · El precio sale de `tabaco_web.productos`, no de lo que mande el navegador.
--   · Edad mínima y estados de entrega se comprueban aquí con `tabaco_web.ajustes`.
--   · Un freno por ventana de 10 minutos evita que una avalancha llene la app de avisos.
--   · Nada mueve dinero: el pedido queda «por confirmar» y el equipo lo confirma desde la app.
-- Lo que se escribe con un correo de dominio reservado para pruebas (example.com/.org/.net, .test,
-- .example, .invalid) se guarda marcado como prueba, no llega a la app y se borra al día siguiente.

create schema tabaco_web;
revoke all on schema tabaco_web from public, anon, authenticated;
comment on schema tabaco_web is 'Sitio web de la empresa: cestas, pedidos y solicitudes. Solo se entra por las funciones tabaco_web_*.';

create table tabaco_web.ajustes (
  id boolean primary key default true check (id),
  estados text[] not null default '{FL}',
  edad_minima integer not null default 21 check (edad_minima between 18 and 30),
  envio_centavos integer not null default 0 check (envio_centavos >= 0),
  -- Con false el sitio deja de aceptar pedidos (la cesta se conserva y se ofrece la consulta).
  pedidos_abiertos boolean not null default true,
  freno_10_minutos integer not null default 40 check (freno_10_minutos > 0)
);
insert into tabaco_web.ajustes default values;

create table tabaco_web.productos (
  sku text primary key check (sku ~ '^[A-Z0-9-]{3,20}$'),
  nombre text not null check (char_length(nombre) between 1 and 160),
  presentacion text not null default '' check (char_length(presentacion) <= 160),
  precio_centavos integer not null check (precio_centavos >= 0),
  activo boolean not null default true,
  orden integer not null default 0,
  actualizado_en timestamptz not null default now()
);
comment on table tabaco_web.productos is 'Precio y disponibilidad con los que el sitio cobra (en centavos). La ficha (fotos, textos) vive en el sitio.';

create table tabaco_web.cestas (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{20,40}$'),
  creada_en timestamptz not null default now(),
  actualizada_en timestamptz not null default now()
);
create index cestas_actualizada on tabaco_web.cestas (actualizada_en);

create table tabaco_web.cesta_lineas (
  cesta text not null references tabaco_web.cestas (id) on delete cascade,
  sku text not null references tabaco_web.productos (sku),
  cantidad integer not null check (cantidad between 1 and 999),
  agregada_en timestamptz not null default now(),
  primary key (cesta, sku)
);

create table tabaco_web.solicitudes (
  ref text primary key,
  clave text not null unique,
  tipo text not null check (tipo in ('wholesale', 'product', 'contact')),
  idioma text not null check (idioma in ('es', 'en')),
  sku text,
  datos jsonb not null,
  prueba boolean not null default false,
  creada_en timestamptz not null default now()
);
create index solicitudes_creada on tabaco_web.solicitudes (creada_en);

create table tabaco_web.pedidos (
  ref text primary key,
  clave text not null unique,
  cesta text,
  idioma text not null check (idioma in ('es', 'en')),
  cliente jsonb not null,
  envio jsonb not null,
  lineas jsonb not null,
  unidades integer not null,
  subtotal_centavos integer not null,
  envio_centavos integer not null,
  total_centavos integer not null,
  -- SHA-256 (hex) de los enlaces de acceso al pedido: el de la compra y los de «consultar un pedido».
  accesos text[] not null,
  prueba boolean not null default false,
  creado_en timestamptz not null default now()
);
create index pedidos_creado on tabaco_web.pedidos (creado_en);

alter table tabaco_web.ajustes enable row level security;
alter table tabaco_web.productos enable row level security;
alter table tabaco_web.cestas enable row level security;
alter table tabaco_web.cesta_lineas enable row level security;
alter table tabaco_web.solicitudes enable row level security;
alter table tabaco_web.pedidos enable row level security;
-- Sin políticas a propósito: solo se entra por las funciones.
revoke all on all tables in schema tabaco_web from public, anon, authenticated;

-- ---------- Ayudas ----------

create function tabaco_web.ref_nueva(p_prefijo text) returns text
language sql volatile set search_path = '' as $$
  select p_prefijo || '-' || string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + (get_byte(b, i) % 32), 1), '' order by i)
    from (select extensions.gen_random_bytes(6) as b) x, generate_series(0, 5) as i
$$;

create function tabaco_web.es_prueba(p_correo text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(lower(btrim(p_correo)) ~ '@(([a-z0-9-]+\.)*example\.(com|org|net)|.+\.(test|example|invalid))$', false)
$$;

create function tabaco_web.es_correo(p_correo text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(char_length(p_correo) <= 160 and p_correo ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$', false)
$$;

-- Texto de un campo (recortado). null si no es texto o pasa del largo.
create function tabaco_web.campo(p_datos jsonb, p_clave text, p_max integer) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_datos -> p_clave is null or jsonb_typeof(p_datos -> p_clave) = 'null' then ''
    when jsonb_typeof(p_datos -> p_clave) <> 'string' then null
    when char_length(btrim(p_datos ->> p_clave)) > p_max then null
    else btrim(p_datos ->> p_clave)
  end
$$;

-- Freno: ¿ya entraron demasiadas en los últimos 10 minutos?
create function tabaco_web.frenado() returns boolean
language sql stable set search_path = '' as $$
  select (select count(*) from tabaco_web.solicitudes s where s.creada_en > now() - interval '10 minutes')
       + (select count(*) from tabaco_web.pedidos p where p.creado_en > now() - interval '10 minutes')
       >= (select a.freno_10_minutos from tabaco_web.ajustes a)
$$;

-- Limpieza: pruebas de más de un día y cestas olvidadas.
create function tabaco_web.limpiar() returns void
language sql volatile set search_path = '' as $$
  delete from tabaco_web.solicitudes where prueba and creada_en < now() - interval '1 day';
  delete from tabaco_web.pedidos where prueba and creado_en < now() - interval '1 day';
  delete from tabaco_web.cestas where actualizada_en < now() - interval '90 days';
$$;

-- El puente a la app: el registro `webRequests` y un aviso para cada administrador.
create function tabaco.web_a_la_app(p_ref text, p_datos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_id text := 'web-' || p_ref;
  v_ahora text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_quien text := coalesce(nullif(p_datos ->> 'company', ''), nullif(p_datos ->> 'name', ''), p_datos ->> 'email');
  v_titulo text;
  v_admin text;
begin
  insert into tabaco.registros (tabla, id, datos)
  values ('webRequests', v_id, p_datos || jsonb_build_object(
    'ref', p_ref, 'createdAt', v_ahora, 'status', 'nuevo',
    'history', jsonb_build_array(jsonb_build_object('status', 'nuevo', 'at', v_ahora, 'by', 'web'))))
  on conflict (tabla, id) do nothing;
  if not found then
    return;
  end if;
  v_titulo := case p_datos ->> 'kind'
    when 'pedido' then 'Pedido de la web ' || p_ref
    when 'mayorista' then 'Solicitud mayorista de la web'
    when 'producto' then 'Consulta de producto de la web'
    else 'Mensaje de la web' end;
  for v_admin in
    select u.id from tabaco.registros u
     where u.tabla = 'users' and not u.borrado and u.datos ->> 'role' = 'admin'
  loop
    insert into tabaco.registros (tabla, id, datos)
    values ('notifications', 'ntf-web-' || p_ref || '-' || v_admin, jsonb_build_object(
      'userId', v_admin, 'kind', 'web_nueva', 'title', v_titulo,
      'body', left(concat_ws(' · ', v_quien,
        case when p_datos ? 'total' then '$' || to_char((p_datos ->> 'total')::numeric, 'FM999999990.00') end,
        nullif(p_datos ->> 'sku', '')), 200),
      'link', '/tabaco/web/' || v_id, 'at', v_ahora, 'read', false))
    on conflict (tabla, id) do nothing;
  end loop;
end $$;
comment on function tabaco.web_a_la_app(text, jsonb) is 'Sitio web → programa: crea el registro webRequests y avisa a cada administrador (una sola vez por referencia).';
revoke all on function tabaco.web_a_la_app(text, jsonb) from public, anon, authenticated;

-- ---------- La cesta ----------

create function public.tabaco_web_cesta(p_cesta text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('sku', l.sku, 'qty', l.cantidad) order by l.agregada_en, l.sku), '[]'::jsonb)
    from tabaco_web.cesta_lineas l
   where l.cesta = p_cesta and p_cesta ~ '^[A-Za-z0-9_-]{20,40}$'
$$;
comment on function public.tabaco_web_cesta(text) is 'Sitio web: las líneas (sku, qty) de una cesta.';

create function public.tabaco_web_cesta_cambiar(p_cesta text, p_accion text, p_sku text default null, p_cantidad integer default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_sku text;
  v_activo boolean;
begin
  if p_cesta is null or p_cesta !~ '^[A-Za-z0-9_-]{20,40}$' then
    return jsonb_build_object('error', 'bad_cart');
  end if;
  if p_accion not in ('add', 'set', 'remove', 'clear') then
    return jsonb_build_object('error', 'bad_action');
  end if;
  if p_accion <> 'clear' then
    select p.sku, p.activo into v_sku, v_activo from tabaco_web.productos p where p.sku = upper(btrim(coalesce(p_sku, '')));
    if v_sku is null then
      return jsonb_build_object('error', 'unknown_sku');
    end if;
    if p_accion = 'add' and not v_activo then
      return jsonb_build_object('error', 'unavailable');
    end if;
  end if;
  if (p_accion = 'add' and (p_cantidad is null or p_cantidad < 1 or p_cantidad > 999))
     or (p_accion = 'set' and (p_cantidad is null or p_cantidad < 0 or p_cantidad > 999)) then
    return jsonb_build_object('error', 'bad_qty');
  end if;

  insert into tabaco_web.cestas (id) values (p_cesta)
  on conflict (id) do update set actualizada_en = now();

  if p_accion = 'add' then
    if (select count(*) from tabaco_web.cesta_lineas l where l.cesta = p_cesta and l.sku <> v_sku) >= 60 then
      return jsonb_build_object('error', 'bad_qty');
    end if;
    insert into tabaco_web.cesta_lineas (cesta, sku, cantidad) values (p_cesta, v_sku, p_cantidad)
    on conflict (cesta, sku) do update set cantidad = least(999, tabaco_web.cesta_lineas.cantidad + excluded.cantidad);
  elsif p_accion = 'set' then
    if p_cantidad = 0 then
      delete from tabaco_web.cesta_lineas l where l.cesta = p_cesta and l.sku = v_sku;
    else
      insert into tabaco_web.cesta_lineas (cesta, sku, cantidad) values (p_cesta, v_sku, p_cantidad)
      on conflict (cesta, sku) do update set cantidad = excluded.cantidad;
    end if;
  elsif p_accion = 'remove' then
    delete from tabaco_web.cesta_lineas l where l.cesta = p_cesta and l.sku = v_sku;
  else
    delete from tabaco_web.cesta_lineas l where l.cesta = p_cesta;
  end if;
  return jsonb_build_object('lines', public.tabaco_web_cesta(p_cesta));
end $$;
comment on function public.tabaco_web_cesta_cambiar(text, text, text, integer) is 'Sitio web: añadir, fijar cantidad, quitar o vaciar. Devuelve las líneas o {error}.';

-- ---------- Solicitudes ----------

create function public.tabaco_web_solicitud(p_clave text, p_tipo text, p_idioma text, p_datos jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_prev text;
  v_ref text;
  v_err jsonb := '{}'::jsonb;
  v_campos text[];
  v_req text[];
  v_largos integer[];
  v_limpio jsonb := '{}'::jsonb;
  v_val text;
  v_sku text;
  v_prueba boolean;
  i integer;
begin
  if p_clave is null or p_clave !~ '^[A-Za-z0-9_-]{16,80}$' or p_tipo not in ('wholesale', 'product', 'contact')
     or p_datos is null or jsonb_typeof(p_datos) <> 'object' or pg_column_size(p_datos) > 16000 then
    return jsonb_build_object('error', 'bad_request');
  end if;
  select s.ref into v_prev from tabaco_web.solicitudes s where s.clave = p_clave;
  if v_prev is not null then
    return jsonb_build_object('ref', v_prev, 'status', 'notified', 'created', false);
  end if;

  -- Los campos de cada formulario (los mismos que valida el sitio).
  if p_tipo = 'wholesale' then
    v_campos := array['name', 'company', 'businessType', 'email', 'region', 'phone', 'interest', 'message'];
    v_largos := array[120, 160, 80, 160, 120, 30, 20, 2000];
    v_req := array['name', 'company', 'businessType', 'email', 'region', 'interest'];
  elsif p_tipo = 'product' then
    v_campos := array['sku', 'company', 'email', 'notes'];
    v_largos := array[20, 160, 160, 2000];
    v_req := array['sku', 'company', 'email'];
  else
    v_campos := array['topic', 'sku', 'name', 'email', 'message'];
    v_largos := array[80, 20, 160, 160, 2000];
    v_req := array['topic', 'name', 'email', 'message'];
  end if;
  for i in 1 .. array_length(v_campos, 1) loop
    v_val := tabaco_web.campo(p_datos, v_campos[i], v_largos[i]);
    if v_val is null then
      v_err := v_err || jsonb_build_object(v_campos[i], 'too_long');
    elsif v_val = '' and v_campos[i] = any(v_req) then
      v_err := v_err || jsonb_build_object(v_campos[i], 'required');
    elsif v_val <> '' then
      v_limpio := v_limpio || jsonb_build_object(v_campos[i], v_val);
    end if;
  end loop;
  if v_limpio ? 'email' and not tabaco_web.es_correo(v_limpio ->> 'email') then
    v_err := v_err || jsonb_build_object('email', 'email');
  end if;
  if v_limpio ? 'phone' and (v_limpio ->> 'phone') !~ '^[+()\d][\d\s()+.-]{6,29}$' then
    v_err := v_err || jsonb_build_object('phone', 'invalid');
  end if;
  if v_limpio ? 'interest' and (v_limpio ->> 'interest') not in ('mazos', 'premium', 'ambos') then
    v_err := v_err || jsonb_build_object('interest', 'required');
  end if;
  if v_limpio ? 'sku' then
    select p.sku into v_sku from tabaco_web.productos p where p.sku = upper(v_limpio ->> 'sku');
    if v_sku is null and p_tipo = 'product' then
      v_err := v_err || jsonb_build_object('sku', 'invalid');
    elsif v_sku is null then
      -- Contacto: una referencia que no existe no se copia (el mensaje sí).
      v_limpio := v_limpio - 'sku';
    else
      v_limpio := v_limpio || jsonb_build_object('sku', v_sku);
    end if;
  end if;
  if v_err <> '{}'::jsonb then
    return jsonb_build_object('error', 'validation', 'errors', v_err);
  end if;
  if tabaco_web.frenado() then
    return jsonb_build_object('error', 'busy');
  end if;

  v_prueba := tabaco_web.es_prueba(v_limpio ->> 'email');
  perform tabaco_web.limpiar();
  loop
    v_ref := tabaco_web.ref_nueva('SOL');
    exit when not exists (select 1 from tabaco_web.solicitudes s where s.ref = v_ref);
  end loop;
  insert into tabaco_web.solicitudes (ref, clave, tipo, idioma, sku, datos, prueba)
  values (v_ref, p_clave, p_tipo, case when p_idioma = 'en' then 'en' else 'es' end, v_sku, v_limpio, v_prueba)
  on conflict (clave) do nothing;
  if not found then
    select s.ref into v_prev from tabaco_web.solicitudes s where s.clave = p_clave;
    return jsonb_build_object('ref', v_prev, 'status', 'notified', 'created', false);
  end if;

  if not v_prueba then
    perform tabaco.web_a_la_app(v_ref, jsonb_build_object(
      'kind', case p_tipo when 'wholesale' then 'mayorista' when 'product' then 'producto' else 'contacto' end,
      'lang', case when p_idioma = 'en' then 'en' else 'es' end,
      'name', coalesce(v_limpio ->> 'name', ''),
      'company', coalesce(v_limpio ->> 'company', ''),
      'email', v_limpio ->> 'email',
      'phone', coalesce(v_limpio ->> 'phone', ''),
      'message', coalesce(v_limpio ->> 'message', v_limpio ->> 'notes', ''),
      'fields', v_limpio - array['name', 'company', 'email', 'phone', 'message', 'notes', 'sku'])
      || case when v_sku is not null then jsonb_build_object('sku', v_sku) else '{}'::jsonb end);
  end if;
  return jsonb_build_object('ref', v_ref, 'status', 'notified', 'created', true, 'test', v_prueba);
end $$;
comment on function public.tabaco_web_solicitud(text, text, text, jsonb) is 'Sitio web: guarda una solicitud (una sola vez por clave) y la pasa a la app.';

-- ---------- Pedidos (sin pago en línea: quedan por confirmar) ----------

create function public.tabaco_web_pedido(p_cesta text, p_clave text, p_idioma text, p_datos jsonb, p_total_esperado integer, p_acceso text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_aj tabaco_web.ajustes;
  v_prev text;
  v_err jsonb := '{}'::jsonb;
  v_c jsonb := '{}'::jsonb;
  v_campos text[] := array['name', 'email', 'phone', 'line1', 'line2', 'city', 'state', 'zip', 'dob'];
  v_largos integer[] := array[120, 160, 30, 160, 160, 80, 2, 10, 10];
  v_req text[] := array['name', 'email', 'line1', 'city', 'state', 'zip', 'dob'];
  v_val text;
  v_dob date;
  v_edad integer;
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
  if coalesce(v_c ->> 'dob', '') <> '' then
    begin
      if (v_c ->> 'dob') !~ '^\d{4}-\d{2}-\d{2}$' then
        raise exception 'formato';
      end if;
      v_dob := (v_c ->> 'dob')::date;
      v_edad := extract(year from age((now() at time zone 'America/New_York')::date, v_dob))::integer;
    exception when others then
      v_err := v_err || jsonb_build_object('dob', 'invalid');
    end;
  end if;
  if v_err <> '{}'::jsonb then
    return jsonb_build_object('error', 'validation', 'errors', v_err);
  end if;
  if not ((v_c ->> 'state') = any(v_aj.estados)) then
    return jsonb_build_object('error', 'destination', 'errors', jsonb_build_object('state', 'destination'));
  end if;
  if v_edad is null or v_edad > 120 or v_dob > (now() at time zone 'America/New_York')::date then
    return jsonb_build_object('error', 'validation', 'errors', jsonb_build_object('dob', 'invalid'));
  end if;
  if v_edad < v_aj.edad_minima then
    return jsonb_build_object('error', 'underage', 'errors', jsonb_build_object('dob', 'underage'));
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
comment on function public.tabaco_web_pedido(text, text, text, jsonb, integer, text) is 'Sitio web: crea el pedido por confirmar desde la cesta (una sola vez por clave) y lo pasa a la app.';

-- El pedido, para quien tiene su enlace. El estado sale de la app (lo cambia el equipo).
create function public.tabaco_web_pedido_ver(p_ref text, p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
      'ref', p.ref, 'lang', p.idioma, 'customer', p.cliente, 'shipping', p.envio, 'lines', p.lineas, 'units', p.unidades,
      'subtotalCents', p.subtotal_centavos, 'shippingCents', p.envio_centavos, 'totalCents', p.total_centavos,
      'createdAt', to_char(p.creado_en at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'test', p.prueba,
      'teamStatus', coalesce(r.datos ->> 'status', 'nuevo'),
      'teamStatusAt', (select h ->> 'at' from jsonb_array_elements(coalesce(r.datos -> 'history', '[]'::jsonb)) h
                        order by h ->> 'at' desc limit 1))
    from tabaco_web.pedidos p
    left join tabaco.registros r on r.tabla = 'webRequests' and r.id = 'web-' || p.ref and not r.borrado
   where p.ref = upper(btrim(p_ref))
     and char_length(coalesce(p_token, '')) between 20 and 200
     and encode(extensions.digest(p_token, 'sha256'), 'hex') = any(p.accesos)
$$;
comment on function public.tabaco_web_pedido_ver(text, text) is 'Sitio web: un pedido con su enlace de acceso (null si no coincide).';

-- «Consultar un pedido»: referencia + correo. Si coinciden, guarda un acceso nuevo (su SHA-256).
create function public.tabaco_web_pedido_buscar(p_ref text, p_correo text, p_acceso text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_ref text;
  v_lang text;
begin
  if p_acceso is null or p_acceso !~ '^[0-9a-f]{64}$' then
    return null;
  end if;
  update tabaco_web.pedidos p
     set accesos = (array[p_acceso] || p.accesos)[1:20]
   where p.ref = upper(btrim(coalesce(p_ref, '')))
     and lower(btrim(p.cliente ->> 'email')) = lower(btrim(coalesce(p_correo, '')))
  returning p.ref, p.idioma into v_ref, v_lang;
  if v_ref is null then
    return null;
  end if;
  return jsonb_build_object('ref', v_ref, 'lang', v_lang);
end $$;
comment on function public.tabaco_web_pedido_buscar(text, text, text) is 'Sitio web: abre un pedido con referencia + correo (añade un acceso).';

-- Lo que el sitio necesita saber para mostrar la compra.
create function public.tabaco_web_ajustes() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('allowedStates', to_jsonb(a.estados), 'minAge', a.edad_minima, 'shippingCents', a.envio_centavos,
                            'ordersOpen', a.pedidos_abiertos)
    from tabaco_web.ajustes a
$$;

-- ---------- Permisos ----------

revoke all on all functions in schema tabaco_web from public, anon, authenticated;
revoke all on function public.tabaco_web_cesta(text) from public;
revoke all on function public.tabaco_web_cesta_cambiar(text, text, text, integer) from public;
revoke all on function public.tabaco_web_solicitud(text, text, text, jsonb) from public;
revoke all on function public.tabaco_web_pedido(text, text, text, jsonb, integer, text) from public;
revoke all on function public.tabaco_web_pedido_ver(text, text) from public;
revoke all on function public.tabaco_web_pedido_buscar(text, text, text) from public;
revoke all on function public.tabaco_web_ajustes() from public;
grant execute on function public.tabaco_web_cesta(text) to anon, authenticated;
grant execute on function public.tabaco_web_cesta_cambiar(text, text, text, integer) to anon, authenticated;
grant execute on function public.tabaco_web_solicitud(text, text, text, jsonb) to anon, authenticated;
grant execute on function public.tabaco_web_pedido(text, text, text, jsonb, integer, text) to anon, authenticated;
grant execute on function public.tabaco_web_pedido_ver(text, text) to anon, authenticated;
grant execute on function public.tabaco_web_pedido_buscar(text, text, text) to anon, authenticated;
grant execute on function public.tabaco_web_ajustes() to anon, authenticated;
