-- Programa de Tabaco · migración 10: un enlace para ver las rutas en un mapa, sin entrar al programa.
--
--   · Administración crea un enlace para una persona («Para Ana, 30 días») y elige el mercado
--     (Houston, Miami…). El link lleva un código que solo tiene quien lo recibe: aquí se guarda su
--     huella, como en las invitaciones.
--   · Quien abre el link ve, en vivo, los locales por visitar de ese mercado: nombre, tipo,
--     dirección, punto en el mapa y zona. Nada más: ni teléfonos, ni correos, ni encargados, ni
--     notas, ni vendedores, ni clientes, ni precios. No puede cambiar nada.
--   · El enlace vence (1 a 365 días) y Administración lo puede anular cuando quiera. Se cuentan las
--     veces que se abrió y la última.
--   · `public.tabaco_capacidades()` suma «mapaCompartido» (la app no ofrece el botón sin esto).
--
-- Va después de la 9 (repite lo que la 9 ya dice en capacidades). No toca datos: no cambia ni borra
-- ningún registro guardado. Se puede correr dos veces sin romper nada.

-- ---------- Lo que ya sabe hacer el servidor ----------

create or replace function public.tabaco_capacidades() returns jsonb
language sql stable set search_path = '' as $$
  select '{"pagosDeVendedor": true, "mapaCompartido": true}'::jsonb
$$;
comment on function public.tabaco_capacidades() is 'Programa de Tabaco: lo que el servidor ya acepta (la app lo pregunta antes de ofrecerlo).';

-- ---------- Los enlaces ----------

create table if not exists tabaco.enlaces_mapa (
  id uuid primary key default gen_random_uuid(),
  -- Solo la huella del código: el link completo lo tiene quien lo recibe.
  token_hash text not null unique,
  -- Para quién es (lo ve solo Administración).
  nombre text not null check (char_length(nombre) between 1 and 80),
  mercado text not null check (mercado ~ '^[A-Za-z0-9_-]{1,60}$'),
  creado_por uuid not null,
  creado_en timestamptz not null default now(),
  vence_en timestamptz not null,
  anulado_en timestamptz,
  vistas integer not null default 0,
  visto_en timestamptz
);
comment on table tabaco.enlaces_mapa is 'Enlaces de solo lectura al mapa de rutas de un mercado. Se guarda la huella del código, nunca el código.';
alter table tabaco.enlaces_mapa enable row level security;
-- Sin políticas a propósito: solo se entra por las funciones.

create or replace function tabaco.estado_enlace_mapa(p tabaco.enlaces_mapa) returns text
language sql stable set search_path = '' as $$
  select case
    when p.anulado_en is not null then 'anulado'
    when p.vence_en < pg_catalog.now() then 'vencido'
    else 'vigente' end
$$;

-- Los mercados de la línea (Ajustes); si no hay ninguno guardado, Miami (como la app).
create or replace function tabaco.mercados() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select s.datos->'markets' from tabaco.registros s
      where s.tabla = 'settings' and s.id = 'settings' and not s.borrado
        and jsonb_typeof(s.datos->'markets') = 'array' and jsonb_array_length(s.datos->'markets') > 0),
    '[{"id":"miami","name":"Miami","lat":25.79,"lng":-80.27,"zoom":10}]'::jsonb)
$$;

-- El mercado de un local, como en la app: el suyo si es uno que existe; si no, el de su zona; si
-- tampoco, el primero de la lista.
create or replace function tabaco.mercado_de(p_propio text, p_de_zona text, p_mercados jsonb) returns text
language sql immutable set search_path = '' as $$
  select coalesce(
    (select m->>'id' from pg_catalog.jsonb_array_elements(p_mercados) m where m->>'id' = p_propio limit 1),
    (select m->>'id' from pg_catalog.jsonb_array_elements(p_mercados) m where m->>'id' = p_de_zona limit 1),
    p_mercados->0->>'id')
$$;

-- Administración crea un enlace: devuelve el código una sola vez (va en el link).
create or replace function public.tabaco_mapa_crear(p_nombre text, p_mercado text, p_dias integer default 30)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_nombre text := btrim(coalesce(p_nombre, ''));
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
  v_enlace tabaco.enlaces_mapa;
begin
  if not tabaco.es_admin() then
    raise exception 'Solo Administración comparte el mapa.' using errcode = '42501';
  end if;
  if v_nombre = '' then
    raise exception 'Escribe para quién es el enlace.' using errcode = '22023';
  end if;
  if char_length(v_nombre) > 80 then
    raise exception 'El nombre es muy largo (hasta 80 letras).' using errcode = '22023';
  end if;
  if not exists (select 1 from pg_catalog.jsonb_array_elements(tabaco.mercados()) m where m->>'id' = p_mercado) then
    raise exception 'Ese mercado no existe.' using errcode = '22023';
  end if;
  if coalesce(p_dias, 0) not between 1 and 365 then
    raise exception 'El enlace vale entre 1 y 365 días.' using errcode = '22023';
  end if;
  insert into tabaco.enlaces_mapa (token_hash, nombre, mercado, creado_por, vence_en)
  values (tabaco.huella(v_token), v_nombre, p_mercado, auth.uid(), now() + make_interval(days => p_dias))
  returning * into v_enlace;
  return jsonb_build_object('id', v_enlace.id, 'token', v_token, 'vence_en', v_enlace.vence_en);
end $$;
comment on function public.tabaco_mapa_crear(text, text, integer) is 'Programa de Tabaco: Administración crea un enlace de solo lectura al mapa de un mercado (devuelve el código una sola vez).';

-- Administración ve los enlaces (sin el código: no se guarda).
create or replace function public.tabaco_mapa_enlaces() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not tabaco.es_admin() then
    raise exception 'Solo Administración ve los enlaces del mapa.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', e.id, 'nombre', e.nombre, 'mercado', e.mercado, 'creado_en', e.creado_en,
             'vence_en', e.vence_en, 'anulado_en', e.anulado_en, 'vistas', e.vistas, 'visto_en', e.visto_en,
             'estado', tabaco.estado_enlace_mapa(e))
           order by e.creado_en desc)
      from tabaco.enlaces_mapa e), '[]'::jsonb);
end $$;
comment on function public.tabaco_mapa_enlaces() is 'Programa de Tabaco: los enlaces del mapa (para quién, hasta cuándo, cuántas veces se abrió).';

create or replace function public.tabaco_mapa_anular(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not tabaco.es_admin() then
    raise exception 'Solo Administración anula los enlaces del mapa.' using errcode = '42501';
  end if;
  update tabaco.enlaces_mapa set anulado_en = now() where id = p_id and anulado_en is null;
end $$;
comment on function public.tabaco_mapa_anular(uuid) is 'Programa de Tabaco: Administración anula un enlace del mapa (deja de abrir al momento).';

-- Quien abre el link (sin cuenta): los locales por visitar del mercado, solo lo que hace falta para
-- ir. «Por visitar» es como en Recorridos: prospectos sin visita, o cuya última visita fue «no estaba
-- el encargado».
create or replace function public.tabaco_mapa_ver(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_enlace tabaco.enlaces_mapa;
  v_estado text;
  v_mercados jsonb := tabaco.mercados();
  v_zonas jsonb;
  v_locales jsonb;
begin
  select * into v_enlace from tabaco.enlaces_mapa where token_hash = tabaco.huella(p_token);
  if not found then
    return jsonb_build_object('estado', 'no_existe');
  end if;
  v_estado := tabaco.estado_enlace_mapa(v_enlace);
  if v_estado <> 'vigente' then
    return jsonb_build_object('estado', v_estado);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'name', z.datos->>'name', 'lat', z.datos->'lat', 'lng', z.datos->'lng') order by z.datos->>'name'), '[]'::jsonb)
    into v_zonas
    from tabaco.registros z
   where z.tabla = 'zones' and not z.borrado
     and tabaco.mercado_de(z.datos->>'marketId', null, v_mercados) = v_enlace.mercado;

  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
           'id', s.id, 'name', s.datos->>'name', 'type', s.datos->>'type', 'address', s.datos->>'address',
           'city', s.datos->>'city', 'state', s.datos->>'state', 'zip', s.datos->>'zip',
           'lat', s.datos->'lat', 'lng', s.datos->'lng', 'zoneId', s.datos->>'zoneId')) order by s.datos->>'name', s.id), '[]'::jsonb)
    into v_locales
    from tabaco.registros s
    left join tabaco.registros z on z.tabla = 'zones' and z.id = s.datos->>'zoneId' and not z.borrado
   where s.tabla = 'stores' and not s.borrado
     and s.datos->>'status' = 'prospecto'
     and coalesce(s.datos->>'clase', '') = ''
     and jsonb_typeof(s.datos->'lat') = 'number' and jsonb_typeof(s.datos->'lng') = 'number'
     and coalesce(s.datos->'prospectVisits'->-1->>'result', 'sin_encargado') = 'sin_encargado'
     and tabaco.mercado_de(s.datos->>'marketId', z.datos->>'marketId', v_mercados) = v_enlace.mercado;

  update tabaco.enlaces_mapa set vistas = vistas + 1, visto_en = now() where id = v_enlace.id;

  return jsonb_build_object(
    'estado', 'vigente',
    'mercado', (select m from pg_catalog.jsonb_array_elements(v_mercados) m where m->>'id' = v_enlace.mercado limit 1),
    'vence_en', v_enlace.vence_en,
    'generado_en', now(),
    'zonas', v_zonas,
    'locales', v_locales);
end $$;
comment on function public.tabaco_mapa_ver(text) is 'Programa de Tabaco: el mapa de rutas de un enlace (solo nombre, tipo, dirección, punto y zona de los locales por visitar).';

-- ---------- Permisos ----------

revoke all on table tabaco.enlaces_mapa from public, anon, authenticated;
revoke all on function tabaco.estado_enlace_mapa(tabaco.enlaces_mapa) from public, anon, authenticated;
revoke all on function tabaco.mercados() from public, anon, authenticated;
revoke all on function tabaco.mercado_de(text, text, jsonb) from public, anon, authenticated;
revoke all on function public.tabaco_mapa_crear(text, text, integer) from public, anon;
revoke all on function public.tabaco_mapa_enlaces() from public, anon;
revoke all on function public.tabaco_mapa_anular(uuid) from public, anon;
revoke all on function public.tabaco_mapa_ver(text) from public;
revoke all on function public.tabaco_capacidades() from public, anon;
grant execute on function public.tabaco_mapa_crear(text, text, integer) to authenticated;
grant execute on function public.tabaco_mapa_enlaces() to authenticated;
grant execute on function public.tabaco_mapa_anular(uuid) to authenticated;
grant execute on function public.tabaco_mapa_ver(text) to anon, authenticated;
grant execute on function public.tabaco_capacidades() to authenticated;
