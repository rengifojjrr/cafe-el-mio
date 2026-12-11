-- Programa de Tabaco · migración 11: un enlace para que la fábrica llene la lista de empaque de un envío.
--
--   · Administración crea, desde una importación, un enlace para quien empaca en la fábrica («Para quien empaca,
--     30 días»). El link lleva un código que solo tiene quien lo recibe: aquí se guarda su huella, como en el
--     mapa compartido y las invitaciones.
--   · Quien abre el link (sin cuenta) ve el código del envío y la lista que ya escribió, y la llena como la
--     hace hoy en su Excel: bulto, nombre, medida, capa, mazos, tabacos y para quién. Puede guardarla a
--     medias y marcarla «lista» para avisar a Miami. No ve nada más del programa: ni productos, ni precios,
--     ni costos, ni clientes, ni otros envíos.
--   · Lo que escribe la fábrica NO toca la importación: queda aparte (`tabaco.listas_fabrica`) hasta que
--     Administración la revisa en la app (reconoce cada producto, como con el Excel) y la guarda. Mientras
--     Miami no empiece a confirmar bultos, la fábrica la puede corregir; después ya no.
--   · El enlace vence (1 a 365 días) y Administración lo puede anular. Se cuentan las veces que se abrió.
--   · `public.tabaco_capacidades()` suma «envioFabrica» (la app no ofrece el botón sin esto).
--
-- Va después de la 10. No toca datos: no cambia ni borra ningún registro guardado. Se puede correr dos veces.

-- ---------- Lo que ya sabe hacer el servidor ----------

create or replace function public.tabaco_capacidades() returns jsonb
language sql stable set search_path = '' as $$
  select '{"pagosDeVendedor": true, "mapaCompartido": true, "envioFabrica": true}'::jsonb
$$;
comment on function public.tabaco_capacidades() is 'Programa de Tabaco: lo que el servidor ya acepta (la app lo pregunta antes de ofrecerlo).';

-- ---------- Los enlaces y lo que escribe la fábrica ----------

create table if not exists tabaco.enlaces_envio (
  id uuid primary key default gen_random_uuid(),
  -- Solo la huella del código: el link completo lo tiene quien lo recibe.
  token_hash text not null unique,
  -- La importación (el id del registro de `arrivals`).
  llegada text not null check (char_length(llegada) between 1 and 200),
  -- Para quién es (lo ven Administración y quien abre el link).
  nombre text not null check (char_length(nombre) between 1 and 80),
  creado_por uuid not null,
  creado_en timestamptz not null default now(),
  vence_en timestamptz not null,
  anulado_en timestamptz,
  vistas integer not null default 0,
  visto_en timestamptz
);
create index if not exists enlaces_envio_llegada on tabaco.enlaces_envio (llegada);
comment on table tabaco.enlaces_envio is 'Enlaces para que la fábrica llene la lista de empaque de una importación. Se guarda la huella del código, nunca el código.';
alter table tabaco.enlaces_envio enable row level security;

create table if not exists tabaco.listas_fabrica (
  -- Una lista por importación: la última que guardó la fábrica.
  llegada text primary key check (char_length(llegada) between 1 and 200),
  enlace uuid references tabaco.enlaces_envio (id) on delete set null,
  -- [{bulto, nombre, medida, capa, mazos, tabacos, para}] ya revisadas (tabaco.filas_fabrica).
  filas jsonb not null default '[]'::jsonb check (jsonb_typeof(filas) = 'array'),
  fecha_envio date,
  nota text check (char_length(nota) <= 500),
  -- «Lista: avisar a Miami» (null = la está llenando).
  lista_en timestamptz,
  guardada_en timestamptz not null default now(),
  -- Cuando Administración la cargó en la importación (se borra si la fábrica la vuelve a cambiar).
  usada_en timestamptz
);
comment on table tabaco.listas_fabrica is 'La lista de empaque que escribió la fábrica por su enlace. No toca la importación hasta que Administración la carga.';
alter table tabaco.listas_fabrica enable row level security;
-- Sin políticas a propósito: solo se entra por las funciones.

create or replace function tabaco.estado_enlace_envio(p tabaco.enlaces_envio) returns text
language sql stable set search_path = '' as $$
  select case
    when p.anulado_en is not null then 'anulado'
    when p.vence_en < pg_catalog.now() then 'vencido'
    else 'vigente' end
$$;

-- La importación de un enlace (null si no existe o se borró).
create or replace function tabaco.importacion(p_llegada text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select r.datos from tabaco.registros r
   where r.tabla = 'arrivals' and r.id = p_llegada and not r.borrado and r.datos->>'kind' = 'import'
$$;

-- La fábrica puede escribir mientras Miami no empiece a confirmar bultos.
create or replace function tabaco.abierta(p_datos jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(p_datos->>'status', '') in ('produccion', 'transito', 'aduana')
$$;

-- Revisa y limpia lo que escribió la fábrica (texto cortado, números enteros, solo las columnas conocidas).
create or replace function tabaco.filas_fabrica(p jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  f jsonb;
  k text;
  i integer := 0;
  v_bulto text;
  v_mazos numeric;
  v_tabacos numeric;
  v_out jsonb[] := '{}';
begin
  if p is null or jsonb_typeof(p) <> 'array' then
    raise exception 'La lista llegó mal: vuelve a intentarlo.' using errcode = '22023';
  end if;
  if jsonb_array_length(p) > 5000 then
    raise exception 'Son demasiadas filas (hasta 5,000).' using errcode = '22023';
  end if;
  for f in select value from pg_catalog.jsonb_array_elements(p) loop
    i := i + 1;
    if jsonb_typeof(f) <> 'object' then
      raise exception 'Fila %: llegó mal.', i using errcode = '22023';
    end if;
    for k in select pg_catalog.jsonb_object_keys(f) loop
      if k not in ('bulto', 'nombre', 'medida', 'capa', 'mazos', 'tabacos', 'para') then
        raise exception 'Fila %: no conozco «%».', i, left(k, 30) using errcode = '22023';
      end if;
    end loop;
    v_bulto := btrim(coalesce(f->>'bulto', ''));
    if v_bulto = '' then
      raise exception 'Fila %: falta el número de bulto.', i using errcode = '22023';
    end if;
    if char_length(v_bulto) > 20 or char_length(coalesce(f->>'nombre', '')) > 80 or char_length(coalesce(f->>'medida', '')) > 30
       or char_length(coalesce(f->>'capa', '')) > 30 or char_length(coalesce(f->>'para', '')) > 80 then
      raise exception 'Fila %: un texto es muy largo.', i using errcode = '22023';
    end if;
    if btrim(coalesce(f->>'nombre', '')) = '' and btrim(coalesce(f->>'medida', '')) = '' then
      raise exception 'Fila %: escribe el nombre o la medida del tabaco.', i using errcode = '22023';
    end if;
    if jsonb_typeof(f->'mazos') is distinct from 'number' then
      raise exception 'Fila %: los mazos van con número.', i using errcode = '22023';
    end if;
    v_mazos := (f->>'mazos')::numeric;
    if v_mazos <> trunc(v_mazos) or v_mazos < 1 or v_mazos > 100000 then
      raise exception 'Fila %: los mazos van de 1 a 100,000, sin decimales.', i using errcode = '22023';
    end if;
    v_tabacos := null;
    if f ? 'tabacos' and jsonb_typeof(f->'tabacos') <> 'null' then
      if jsonb_typeof(f->'tabacos') <> 'number' then
        raise exception 'Fila %: los tabacos van con número.', i using errcode = '22023';
      end if;
      v_tabacos := (f->>'tabacos')::numeric;
      if v_tabacos <> trunc(v_tabacos) or v_tabacos < 0 or v_tabacos > 10000000 then
        raise exception 'Fila %: los tabacos van sin decimales.', i using errcode = '22023';
      end if;
    end if;
    v_out := v_out || pg_catalog.jsonb_strip_nulls(jsonb_build_object(
      'bulto', v_bulto,
      'nombre', nullif(btrim(coalesce(f->>'nombre', '')), ''),
      'medida', nullif(btrim(coalesce(f->>'medida', '')), ''),
      'capa', nullif(btrim(coalesce(f->>'capa', '')), ''),
      'mazos', v_mazos::integer,
      'tabacos', v_tabacos::integer,
      'para', nullif(btrim(coalesce(f->>'para', '')), '')));
  end loop;
  return coalesce(pg_catalog.to_jsonb(v_out), '[]'::jsonb);
end $$;

-- Bultos, mazos y tabacos de una lista (para el resumen).
create or replace function tabaco.totales_fabrica(p_filas jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'filas', count(*),
    'bultos', count(distinct upper(f->>'bulto')),
    'mazos', coalesce(sum((f->>'mazos')::integer), 0),
    'tabacos', coalesce(sum((f->>'tabacos')::integer), 0))
  from pg_catalog.jsonb_array_elements(coalesce(p_filas, '[]'::jsonb)) f
$$;

-- ---------- Administración ----------

-- Crea un enlace para una importación: devuelve el código una sola vez (va en el link).
create or replace function public.tabaco_envio_crear(p_llegada text, p_nombre text, p_dias integer default 30)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_nombre text := btrim(coalesce(p_nombre, ''));
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
  v_datos jsonb;
  v_enlace tabaco.enlaces_envio;
begin
  if not tabaco.es_admin() then
    raise exception 'Solo Administración crea el enlace para la fábrica.' using errcode = '42501';
  end if;
  v_datos := tabaco.importacion(p_llegada);
  if v_datos is null then
    raise exception 'Esa importación no existe.' using errcode = '22023';
  end if;
  if not tabaco.abierta(v_datos) then
    raise exception 'Esa importación ya se está recibiendo (o está cerrada): la lista ya no se cambia.' using errcode = '22023';
  end if;
  if v_nombre = '' then
    raise exception 'Escribe para quién es el enlace.' using errcode = '22023';
  end if;
  if char_length(v_nombre) > 80 then
    raise exception 'El nombre es muy largo (hasta 80 letras).' using errcode = '22023';
  end if;
  if coalesce(p_dias, 0) not between 1 and 365 then
    raise exception 'El enlace vale entre 1 y 365 días.' using errcode = '22023';
  end if;
  insert into tabaco.enlaces_envio (token_hash, llegada, nombre, creado_por, vence_en)
  values (tabaco.huella(v_token), p_llegada, v_nombre, auth.uid(), now() + make_interval(days => p_dias))
  returning * into v_enlace;
  return jsonb_build_object('id', v_enlace.id, 'token', v_token, 'vence_en', v_enlace.vence_en);
end $$;
comment on function public.tabaco_envio_crear(text, text, integer) is 'Programa de Tabaco: Administración crea el enlace para que la fábrica llene la lista de empaque de una importación (devuelve el código una sola vez).';

-- Los enlaces de una importación (sin el código) y el resumen de lo que escribió la fábrica.
create or replace function public.tabaco_envio_enlaces(p_llegada text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not tabaco.es_admin() then
    raise exception 'Solo Administración ve los enlaces de la fábrica.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'enlaces', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', e.id, 'nombre', e.nombre, 'creado_en', e.creado_en, 'vence_en', e.vence_en,
               'anulado_en', e.anulado_en, 'vistas', e.vistas, 'visto_en', e.visto_en, 'estado', tabaco.estado_enlace_envio(e))
             order by e.creado_en desc)
        from tabaco.enlaces_envio e where e.llegada = p_llegada), '[]'::jsonb),
    'lista', (
      select tabaco.totales_fabrica(l.filas) || jsonb_build_object('guardada_en', l.guardada_en, 'lista_en', l.lista_en, 'usada_en', l.usada_en, 'fecha_envio', l.fecha_envio)
        from tabaco.listas_fabrica l where l.llegada = p_llegada));
end $$;
comment on function public.tabaco_envio_enlaces(text) is 'Programa de Tabaco: los enlaces de la fábrica de una importación y el resumen de su lista.';

create or replace function public.tabaco_envio_anular(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not tabaco.es_admin() then
    raise exception 'Solo Administración anula los enlaces de la fábrica.' using errcode = '42501';
  end if;
  update tabaco.enlaces_envio set anulado_en = now() where id = p_id and anulado_en is null;
end $$;
comment on function public.tabaco_envio_anular(uuid) is 'Programa de Tabaco: Administración anula un enlace de la fábrica (deja de abrir al momento).';

-- Lo que escribió la fábrica, entero, para cargarlo en la importación.
create or replace function public.tabaco_envio_lista(p_llegada text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not tabaco.es_admin() then
    raise exception 'Solo Administración carga la lista de la fábrica.' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object('filas', l.filas, 'fecha_envio', l.fecha_envio, 'nota', l.nota, 'lista_en', l.lista_en,
                              'guardada_en', l.guardada_en, 'usada_en', l.usada_en)
      from tabaco.listas_fabrica l where l.llegada = p_llegada);
end $$;
comment on function public.tabaco_envio_lista(text) is 'Programa de Tabaco: la lista de empaque que escribió la fábrica para una importación.';

-- Administración la cargó en la importación.
create or replace function public.tabaco_envio_usada(p_llegada text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not tabaco.es_admin() then
    raise exception 'Solo Administración carga la lista de la fábrica.' using errcode = '42501';
  end if;
  update tabaco.listas_fabrica set usada_en = now() where llegada = p_llegada;
end $$;
comment on function public.tabaco_envio_usada(text) is 'Programa de Tabaco: marca que la lista de la fábrica ya se cargó en la importación.';

-- ---------- Quien abre el link (sin cuenta) ----------

create or replace function public.tabaco_envio_ver(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_enlace tabaco.enlaces_envio;
  v_estado text;
  v_datos jsonb;
  v_lista tabaco.listas_fabrica;
begin
  select * into v_enlace from tabaco.enlaces_envio where token_hash = tabaco.huella(p_token);
  if not found then
    return jsonb_build_object('estado', 'no_existe');
  end if;
  v_estado := tabaco.estado_enlace_envio(v_enlace);
  if v_estado <> 'vigente' then
    return jsonb_build_object('estado', v_estado);
  end if;
  v_datos := tabaco.importacion(v_enlace.llegada);
  if v_datos is null then
    return jsonb_build_object('estado', 'no_existe');
  end if;
  select * into v_lista from tabaco.listas_fabrica where llegada = v_enlace.llegada;
  update tabaco.enlaces_envio set vistas = vistas + 1, visto_en = now() where id = v_enlace.id;
  return jsonb_build_object(
    'estado', 'vigente',
    'codigo', v_datos->>'code',
    'para', v_enlace.nombre,
    'abierta', tabaco.abierta(v_datos),
    'vence_en', v_enlace.vence_en,
    'lista', case when v_lista.llegada is null then null else jsonb_build_object(
      'filas', v_lista.filas, 'fecha_envio', v_lista.fecha_envio, 'nota', v_lista.nota,
      'lista_en', v_lista.lista_en, 'guardada_en', v_lista.guardada_en) end);
end $$;
comment on function public.tabaco_envio_ver(text) is 'Programa de Tabaco: lo que ve la fábrica en su enlace (el código del envío y su propia lista; nada más del programa).';

create or replace function public.tabaco_envio_guardar(p_token text, p_filas jsonb, p_fecha_envio date default null, p_nota text default null, p_lista boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_enlace tabaco.enlaces_envio;
  v_datos jsonb;
  v_filas jsonb;
  v_nota text := nullif(btrim(coalesce(p_nota, '')), '');
  v_lista tabaco.listas_fabrica;
begin
  select * into v_enlace from tabaco.enlaces_envio where token_hash = tabaco.huella(p_token);
  if not found or tabaco.estado_enlace_envio(v_enlace) <> 'vigente' then
    raise exception 'Este enlace ya no vale: pídele uno nuevo a quien te lo mandó.' using errcode = '42501';
  end if;
  v_datos := tabaco.importacion(v_enlace.llegada);
  if v_datos is null then
    raise exception 'Este enlace ya no vale: pídele uno nuevo a quien te lo mandó.' using errcode = '42501';
  end if;
  if not tabaco.abierta(v_datos) then
    raise exception 'En Miami ya están recibiendo este envío: la lista ya no se cambia.' using errcode = '22023';
  end if;
  if p_filas is null or pg_catalog.octet_length(p_filas::text) > 1000000 then
    raise exception 'La lista es demasiado grande.' using errcode = '22023';
  end if;
  v_filas := tabaco.filas_fabrica(p_filas);
  if coalesce(p_lista, false) and jsonb_array_length(v_filas) = 0 then
    raise exception 'Escribe al menos un bulto antes de avisar que está lista.' using errcode = '22023';
  end if;
  if char_length(coalesce(v_nota, '')) > 500 then
    raise exception 'La nota es muy larga (hasta 500 letras).' using errcode = '22023';
  end if;
  if p_fecha_envio is not null and (p_fecha_envio < date '2020-01-01' or p_fecha_envio > (now() + interval '120 days')::date) then
    raise exception 'Revisa la fecha de envío.' using errcode = '22023';
  end if;
  insert into tabaco.listas_fabrica as l (llegada, enlace, filas, fecha_envio, nota, lista_en, guardada_en, usada_en)
  values (v_enlace.llegada, v_enlace.id, v_filas, p_fecha_envio, v_nota, case when coalesce(p_lista, false) then now() end, now(), null)
  on conflict (llegada) do update set
    enlace = excluded.enlace, filas = excluded.filas, fecha_envio = excluded.fecha_envio, nota = excluded.nota,
    lista_en = excluded.lista_en, guardada_en = excluded.guardada_en, usada_en = null
  returning * into v_lista;
  return tabaco.totales_fabrica(v_lista.filas) || jsonb_build_object('guardada_en', v_lista.guardada_en, 'lista_en', v_lista.lista_en);
end $$;
comment on function public.tabaco_envio_guardar(text, jsonb, date, text, boolean) is 'Programa de Tabaco: la fábrica guarda (o marca lista) su lista de empaque por su enlace, mientras Miami no la empiece a recibir.';

-- ---------- Permisos ----------

revoke all on table tabaco.enlaces_envio from public, anon, authenticated;
revoke all on table tabaco.listas_fabrica from public, anon, authenticated;
revoke all on function tabaco.estado_enlace_envio(tabaco.enlaces_envio) from public, anon, authenticated;
revoke all on function tabaco.importacion(text) from public, anon, authenticated;
revoke all on function tabaco.abierta(jsonb) from public, anon, authenticated;
revoke all on function tabaco.filas_fabrica(jsonb) from public, anon, authenticated;
revoke all on function tabaco.totales_fabrica(jsonb) from public, anon, authenticated;
revoke all on function public.tabaco_envio_crear(text, text, integer) from public, anon;
revoke all on function public.tabaco_envio_enlaces(text) from public, anon;
revoke all on function public.tabaco_envio_anular(uuid) from public, anon;
revoke all on function public.tabaco_envio_lista(text) from public, anon;
revoke all on function public.tabaco_envio_usada(text) from public, anon;
revoke all on function public.tabaco_envio_ver(text) from public;
revoke all on function public.tabaco_envio_guardar(text, jsonb, date, text, boolean) from public;
revoke all on function public.tabaco_capacidades() from public, anon;
grant execute on function public.tabaco_envio_crear(text, text, integer) to authenticated;
grant execute on function public.tabaco_envio_enlaces(text) to authenticated;
grant execute on function public.tabaco_envio_anular(uuid) to authenticated;
grant execute on function public.tabaco_envio_lista(text) to authenticated;
grant execute on function public.tabaco_envio_usada(text) to authenticated;
grant execute on function public.tabaco_envio_ver(text) to anon, authenticated;
grant execute on function public.tabaco_envio_guardar(text, jsonb, date, text, boolean) to anon, authenticated;
grant execute on function public.tabaco_capacidades() to authenticated;
