-- Ronda 12: la fábrica entra con su cuenta (correo y contraseña), además del enlace de la Ronda 11.
--
-- Rol nuevo «fabrica». Administración lo invita como a los demás (Usuarios → Invitar) y puede atarlo a un
-- proveedor: entonces solo ve las importaciones de ese proveedor. La cuenta de la fábrica ve las importaciones
-- abiertas (en producción, en tránsito o en aduana) con su código, su estado y la fecha estimada, y escribe su
-- lista de empaque, la misma tabla que llena el enlace (tabaco.listas_fabrica). Nada más del programa: tabaco_traer
-- y tabaco_aplicar solo dejan pasar a Administración, Dirección y vendedores, y el depósito de archivos, a
-- Administración y a los vendedores.
--
-- Datos: ninguno cambia. Las dos reglas de rol aceptan un valor más y listas_fabrica gana una columna vacía.

create or replace function public.tabaco_capacidades() returns jsonb
language sql stable set search_path = '' as $$
  select '{"pagosDeVendedor": true, "mapaCompartido": true, "envioFabrica": true, "cuentaFabrica": true}'::jsonb
$$;
comment on function public.tabaco_capacidades() is 'Programa de Tabaco: lo que el servidor ya acepta (la app lo pregunta antes de ofrecerlo).';

-- ---------- El rol ----------

alter table tabaco.cuentas drop constraint if exists cuentas_rol_check;
alter table tabaco.cuentas add constraint cuentas_rol_check check (rol in ('admin', 'seller', 'store', 'direccion', 'fabrica'));
alter table tabaco.invitaciones drop constraint if exists invitaciones_rol_check;
alter table tabaco.invitaciones add constraint invitaciones_rol_check check (rol in ('admin', 'direccion', 'seller', 'fabrica'));
comment on column tabaco.cuentas.usuario_app is 'El id de la persona dentro del programa (por ejemplo «t-usr_admin»). En una cuenta de la fábrica: el proveedor cuyas importaciones ve (null = todas).';

alter table tabaco.listas_fabrica add column if not exists guardada_por uuid;
comment on column tabaco.listas_fabrica.guardada_por is 'La cuenta de la fábrica que la guardó por última vez (null si fue por un enlace).';

create or replace function tabaco.es_fabrica() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(tabaco.mi_rol() = 'fabrica', false)
$$;

-- El proveedor al que está atada la cuenta de la fábrica que llama (null = todos).
create or replace function tabaco.proveedor_de_la_fabrica() returns text
language sql stable security definer set search_path = '' as $$
  select nullif(btrim(coalesce(c.usuario_app, '')), '') from tabaco.cuentas c where c.usuario = auth.uid() and c.activa and c.rol = 'fabrica'
$$;

-- La importación, si la cuenta de la fábrica que llama la puede ver (null si no).
create or replace function tabaco.importacion_de_la_fabrica(p_llegada text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_datos jsonb := tabaco.importacion(p_llegada);
  v_prov text := tabaco.proveedor_de_la_fabrica();
begin
  if v_datos is null then
    return null;
  end if;
  if v_prov is not null and lower(btrim(coalesce(v_datos->>'supplier', ''))) <> lower(v_prov) then
    return null;
  end if;
  return v_datos;
end $$;

-- Quién guardó la lista: la cuenta de la fábrica o el nombre del enlace.
create or replace function tabaco.autor_lista_fabrica(p tabaco.listas_fabrica) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select c.nombre from tabaco.cuentas c where c.usuario = p.guardada_por),
    (select e.nombre from tabaco.enlaces_envio e where e.id = p.enlace))
$$;

-- ---------- Invitar a la fábrica ----------

create or replace function public.tabaco_invitar(p_correo text, p_nombre text, p_rol text, p_usuario_app text default null, p_dias integer default 7)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_correo text := lower(btrim(coalesce(p_correo, '')));
  v_nombre text := btrim(coalesce(p_nombre, ''));
  v_usuario text := nullif(btrim(coalesce(p_usuario_app, '')), '');
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
  v_inv tabaco.invitaciones;
begin
  if not tabaco.es_admin() then
    raise exception 'Solo Administración invita al programa de Tabaco.' using errcode = '42501';
  end if;
  if v_correo !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Ese correo no parece válido.' using errcode = '22023';
  end if;
  if coalesce(p_rol, '') not in ('admin', 'direccion', 'seller', 'fabrica') then
    raise exception 'Se invita a Administración, a Dirección, a un vendedor o a la fábrica.' using errcode = '22023';
  end if;
  if p_rol = 'seller' and (v_usuario is null or not exists (
       select 1 from tabaco.registros u where u.tabla = 'users' and u.id = v_usuario and not u.borrado
          and u.datos->>'role' = 'seller' and coalesce((u.datos->>'active')::boolean, true))) then
    raise exception 'Elige el vendedor (tiene que estar dado de alta y activo en Usuarios, y sincronizado).' using errcode = '22023';
  end if;
  if p_rol = 'fabrica' and char_length(coalesce(v_usuario, '')) > 120 then
    raise exception 'El nombre del proveedor es muy largo.' using errcode = '22023';
  end if;
  if v_nombre = '' then
    raise exception 'Falta el nombre de la persona.' using errcode = '22023';
  end if;
  if coalesce(p_dias, 0) not between 1 and 30 then
    raise exception 'La invitación vale entre 1 y 30 días.' using errcode = '22023';
  end if;
  -- Una sola invitación vigente por correo: la nueva reemplaza a la anterior.
  update tabaco.invitaciones set anulada_en = now()
   where correo = v_correo and usada_en is null and anulada_en is null;
  insert into tabaco.invitaciones (token_hash, correo, nombre, rol, usuario_app, creada_por, vence_en)
  values (tabaco.huella(v_token), v_correo, v_nombre, p_rol, v_usuario, auth.uid(), now() + make_interval(days => p_dias))
  returning * into v_inv;
  return jsonb_build_object('id', v_inv.id, 'token', v_token, 'vence_en', v_inv.vence_en);
end $$;
comment on function public.tabaco_invitar(text, text, text, text, integer) is 'Programa de Tabaco: Administración invita a alguien (devuelve el código del link una sola vez). Un vendedor va ligado a su usuario de la app; la fábrica, si se elige, a un proveedor.';

-- ---------- Guardar la lista (lo común del enlace y de la cuenta) ----------

create or replace function tabaco.guardar_lista_fabrica(p_llegada text, p_enlace uuid, p_por uuid, p_filas jsonb, p_fecha_envio date, p_nota text, p_lista boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_datos jsonb := tabaco.importacion(p_llegada);
  v_filas jsonb;
  v_nota text := nullif(btrim(coalesce(p_nota, '')), '');
  v_lista tabaco.listas_fabrica;
begin
  if v_datos is null then
    raise exception 'Ese envío ya no está.' using errcode = '22023';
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
  insert into tabaco.listas_fabrica as l (llegada, enlace, guardada_por, filas, fecha_envio, nota, lista_en, guardada_en, usada_en)
  values (p_llegada, p_enlace, p_por, v_filas, p_fecha_envio, v_nota, case when coalesce(p_lista, false) then now() end, now(), null)
  on conflict (llegada) do update set
    enlace = excluded.enlace, guardada_por = excluded.guardada_por, filas = excluded.filas, fecha_envio = excluded.fecha_envio,
    nota = excluded.nota, lista_en = excluded.lista_en, guardada_en = excluded.guardada_en, usada_en = null
  returning * into v_lista;
  return tabaco.totales_fabrica(v_lista.filas) || jsonb_build_object('guardada_en', v_lista.guardada_en, 'lista_en', v_lista.lista_en);
end $$;

-- El enlace guarda por aquí (lo mismo que hacía en la migración 11).
create or replace function public.tabaco_envio_guardar(p_token text, p_filas jsonb, p_fecha_envio date default null, p_nota text default null, p_lista boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_enlace tabaco.enlaces_envio;
begin
  select * into v_enlace from tabaco.enlaces_envio where token_hash = tabaco.huella(p_token);
  if not found or tabaco.estado_enlace_envio(v_enlace) <> 'vigente' or tabaco.importacion(v_enlace.llegada) is null then
    raise exception 'Este enlace ya no vale: pídele uno nuevo a quien te lo mandó.' using errcode = '42501';
  end if;
  return tabaco.guardar_lista_fabrica(v_enlace.llegada, v_enlace.id, null, p_filas, p_fecha_envio, p_nota, p_lista);
end $$;
comment on function public.tabaco_envio_guardar(text, jsonb, date, text, boolean) is 'Programa de Tabaco: la fábrica guarda (o marca lista) su lista de empaque por su enlace, mientras Miami no la empiece a recibir.';

-- ---------- La cuenta de la fábrica ----------

-- Los envíos que puede llenar: las importaciones abiertas (de su proveedor, si tiene uno).
create or replace function public.tabaco_fabrica_envios() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_prov text;
begin
  if not tabaco.es_fabrica() then
    raise exception 'Esta pantalla es para la fábrica.' using errcode = '42501';
  end if;
  v_prov := tabaco.proveedor_de_la_fabrica();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'llegada', r.id, 'codigo', r.datos->>'code', 'estado', r.datos->>'status', 'eta', r.datos->>'eta',
             'lista', case when l.llegada is null then null
                           else tabaco.totales_fabrica(l.filas) || jsonb_build_object('guardada_en', l.guardada_en, 'lista_en', l.lista_en) end)
           order by r.datos->>'eta' nulls last, r.datos->>'code')
      from tabaco.registros r
      left join tabaco.listas_fabrica l on l.llegada = r.id
     where r.tabla = 'arrivals' and not r.borrado and r.datos->>'kind' = 'import' and tabaco.abierta(r.datos)
       and (v_prov is null or lower(btrim(coalesce(r.datos->>'supplier', ''))) = lower(v_prov))), '[]'::jsonb);
end $$;
comment on function public.tabaco_fabrica_envios() is 'Programa de Tabaco: los envíos abiertos que la fábrica puede llenar (código, estado, fecha estimada y el resumen de su lista).';

create or replace function public.tabaco_fabrica_ver(p_llegada text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_datos jsonb;
  v_lista tabaco.listas_fabrica;
begin
  if not tabaco.es_fabrica() then
    raise exception 'Esta pantalla es para la fábrica.' using errcode = '42501';
  end if;
  v_datos := tabaco.importacion_de_la_fabrica(p_llegada);
  if v_datos is null then
    return jsonb_build_object('estado', 'no_existe');
  end if;
  select * into v_lista from tabaco.listas_fabrica where llegada = p_llegada;
  return jsonb_build_object(
    'estado', 'vigente',
    'codigo', v_datos->>'code',
    'abierta', tabaco.abierta(v_datos),
    'eta', v_datos->>'eta',
    'lista', case when v_lista.llegada is null then null else jsonb_build_object(
      'filas', v_lista.filas, 'fecha_envio', v_lista.fecha_envio, 'nota', v_lista.nota,
      'lista_en', v_lista.lista_en, 'guardada_en', v_lista.guardada_en) end);
end $$;
comment on function public.tabaco_fabrica_ver(text) is 'Programa de Tabaco: lo que ve la fábrica de un envío (su código y su propia lista; nada más del programa).';

create or replace function public.tabaco_fabrica_guardar(p_llegada text, p_filas jsonb, p_fecha_envio date default null, p_nota text default null, p_lista boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not tabaco.es_fabrica() then
    raise exception 'Solo la fábrica guarda su lista de empaque aquí.' using errcode = '42501';
  end if;
  if tabaco.importacion_de_la_fabrica(p_llegada) is null then
    raise exception 'Ese envío ya no está: vuelve a la lista de envíos.' using errcode = '22023';
  end if;
  return tabaco.guardar_lista_fabrica(p_llegada, null, auth.uid(), p_filas, p_fecha_envio, p_nota, p_lista);
end $$;
comment on function public.tabaco_fabrica_guardar(text, jsonb, date, text, boolean) is 'Programa de Tabaco: la cuenta de la fábrica guarda (o marca lista) su lista de empaque, mientras Miami no la empiece a recibir.';

-- ---------- Administración: quién la llenó ----------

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
      select tabaco.totales_fabrica(l.filas) || jsonb_build_object('guardada_en', l.guardada_en, 'lista_en', l.lista_en,
               'usada_en', l.usada_en, 'fecha_envio', l.fecha_envio, 'por', tabaco.autor_lista_fabrica(l))
        from tabaco.listas_fabrica l where l.llegada = p_llegada));
end $$;
comment on function public.tabaco_envio_enlaces(text) is 'Programa de Tabaco: los enlaces de la fábrica de una importación y el resumen de su lista (con quién la llenó).';

create or replace function public.tabaco_envio_lista(p_llegada text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not tabaco.es_admin() then
    raise exception 'Solo Administración carga la lista de la fábrica.' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object('filas', l.filas, 'fecha_envio', l.fecha_envio, 'nota', l.nota, 'lista_en', l.lista_en,
                              'guardada_en', l.guardada_en, 'usada_en', l.usada_en, 'por', tabaco.autor_lista_fabrica(l))
      from tabaco.listas_fabrica l where l.llegada = p_llegada);
end $$;
comment on function public.tabaco_envio_lista(text) is 'Programa de Tabaco: la lista de empaque que escribió la fábrica para una importación.';

-- ---------- Permisos ----------

revoke all on function tabaco.es_fabrica() from public, anon, authenticated;
revoke all on function tabaco.proveedor_de_la_fabrica() from public, anon, authenticated;
revoke all on function tabaco.importacion_de_la_fabrica(text) from public, anon, authenticated;
revoke all on function tabaco.autor_lista_fabrica(tabaco.listas_fabrica) from public, anon, authenticated;
revoke all on function tabaco.guardar_lista_fabrica(text, uuid, uuid, jsonb, date, text, boolean) from public, anon, authenticated;
revoke all on function public.tabaco_invitar(text, text, text, text, integer) from public, anon;
revoke all on function public.tabaco_envio_guardar(text, jsonb, date, text, boolean) from public;
revoke all on function public.tabaco_envio_enlaces(text) from public, anon;
revoke all on function public.tabaco_envio_lista(text) from public, anon;
revoke all on function public.tabaco_fabrica_envios() from public, anon;
revoke all on function public.tabaco_fabrica_ver(text) from public, anon;
revoke all on function public.tabaco_fabrica_guardar(text, jsonb, date, text, boolean) from public, anon;
revoke all on function public.tabaco_capacidades() from public, anon;
grant execute on function public.tabaco_invitar(text, text, text, text, integer) to authenticated;
grant execute on function public.tabaco_envio_guardar(text, jsonb, date, text, boolean) to anon, authenticated;
grant execute on function public.tabaco_envio_enlaces(text) to authenticated;
grant execute on function public.tabaco_envio_lista(text) to authenticated;
grant execute on function public.tabaco_fabrica_envios() to authenticated;
grant execute on function public.tabaco_fabrica_ver(text) to authenticated;
grant execute on function public.tabaco_fabrica_guardar(text, jsonb, date, text, boolean) to authenticated;
grant execute on function public.tabaco_capacidades() to authenticated;
