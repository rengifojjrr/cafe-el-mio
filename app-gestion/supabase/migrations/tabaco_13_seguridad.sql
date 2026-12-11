-- Seguridad: lo que la auditoría de los 16 puntos (docs/SEGURIDAD.md) encontró en el servidor.
--
-- 1. Punto 12 · El depósito de archivos deja de aceptar SVG: un SVG puede llevar código. La app sube fotos
--    que el teléfono ya recomprimió a WebP o JPEG, firmas en PNG y PDF; el depósito queda en esos cuatro
--    tipos y hasta 10 MB (hoy no hay ningún archivo, así que nada se pierde).
-- 2. Punto 9 · «Consultar un pedido» del sitio web (referencia + correo) tenía freno solo en el servidor del
--    sitio y en memoria: llamando directo a la función, con la llave pública, se podía probar sin límite.
--    Ahora cada intento se cuenta en la base ANTES de comprobar: más de 10 fallos en 15 minutos con la misma
--    referencia o el mismo correo la bloquean; más de 30 en un día, hasta que pase el día; más de 100 fallos
--    de todos en 10 minutos paran la consulta. Mientras hay bloqueo, ni el par correcto abre el pedido
--    (responde igual que «no existe»). Del correo se guarda solo su huella SHA-256.
-- 3. Punto 15 · Registro de auditoría del servidor (tabaco.auditoria). Lo escriben disparadores y funciones
--    del servidor; nadie lo puede escribir, cambiar ni borrar desde la app ni desde la API. Anota: cuentas
--    (alta, rol, acceso, baja), invitaciones, enlaces del mapa y de la fábrica, copias y restauraciones,
--    pedidos del sitio, cobros, facturas (estado, pagado, total), usuarios de la app (rol y acceso),
--    estado de los pedidos web y bloqueos por intentos. Se guarda 400 días.
--    Alertas por ntfy (tabaco.alertas) cuando Juan pone el tema: cuenta nueva de Administración (o que pasa
--    a serlo), restauración de una copia y bloqueo por intentos. Sin tema, quedan anotadas y no salen.
--
-- Datos: ninguno cambia. Solo la lista de tipos del depósito `tabaco-archivos`.

-- ---------- 1. El depósito sin SVG ----------

update storage.buckets
   set allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png', 'application/pdf'],
       file_size_limit = 10485760
 where id = 'tabaco-archivos';

-- ---------- 3. Auditoría y alertas (va antes: el freno de la consulta la usa) ----------

create table tabaco.auditoria (
  id bigint generated always as identity primary key,
  en timestamptz not null default now(),
  quien uuid,
  rol text,
  accion text not null check (char_length(accion) between 1 and 60),
  entidad text,
  entidad_id text,
  detalle jsonb not null default '{}'::jsonb
);
create index auditoria_en on tabaco.auditoria (en desc);
create index auditoria_accion on tabaco.auditoria (accion, en desc);
comment on table tabaco.auditoria is 'Programa de Tabaco: registro de auditoría del servidor. Solo lo escriben disparadores y funciones; se guarda 400 días.';
comment on column tabaco.auditoria.quien is 'La cuenta que hizo el cambio (auth.uid()); null = el sistema (tareas programadas, enlaces, sitio web).';
alter table tabaco.auditoria enable row level security;
-- Sin políticas a propósito: solo se entra por las funciones.
revoke all on table tabaco.auditoria from public, anon, authenticated;

create table tabaco.alertas (
  id boolean primary key default true check (id),
  ntfy_tema text check (ntfy_tema ~ '^[A-Za-z0-9_-]{16,64}$'),
  ntfy_servidor text not null default 'https://ntfy.sh' check (ntfy_servidor ~ '^https://[a-z0-9.-]+(:[0-9]+)?$')
);
comment on table tabaco.alertas is 'Programa de Tabaco: a dónde salen las alertas (ntfy). El tema es secreto: lo pone Juan desde la consola.';
insert into tabaco.alertas default values on conflict do nothing;
alter table tabaco.alertas enable row level security;
revoke all on table tabaco.alertas from public, anon, authenticated;

create function tabaco.anotar(p_accion text, p_entidad text, p_id text, p_detalle jsonb default '{}'::jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into tabaco.auditoria (quien, rol, accion, entidad, entidad_id, detalle)
  values (auth.uid(), tabaco.mi_rol(), p_accion, p_entidad, p_id, coalesce(p_detalle, '{}'::jsonb));
$$;

-- Anota la alerta y, si hay tema, la manda por ntfy (pg_net, en segundo plano). Una alerta que no sale
-- nunca frena lo que la disparó. El mensaje no lleva datos de personas: el detalle está en la auditoría.
create function tabaco.alertar(p_titulo text, p_mensaje text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_a tabaco.alertas;
begin
  select * into v_a from tabaco.alertas;
  perform tabaco.anotar('alerta', null, null, jsonb_build_object('titulo', p_titulo, 'mensaje', p_mensaje, 'enviada', v_a.ntfy_tema is not null));
  if v_a.ntfy_tema is null then
    return;
  end if;
  begin
    perform net.http_post(
      url := v_a.ntfy_servidor,
      body := jsonb_build_object('topic', v_a.ntfy_tema, 'title', 'Tabaco: ' || p_titulo, 'message', p_mensaje,
                                 'priority', 4, 'tags', jsonb_build_array('warning')));
  exception when others then
    perform tabaco.anotar('alerta.no_salio', null, null, jsonb_build_object('titulo', p_titulo, 'error', left(sqlerrm, 200)));
  end;
end $$;

-- Cuentas: alta, rol, acceso, a qué persona o proveedor va atada, baja.
create function tabaco.auditar_cuentas() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform tabaco.anotar('cuenta.alta', 'cuenta', new.usuario::text, jsonb_build_object('rol', new.rol, 'activa', new.activa, 'usuario_app', new.usuario_app));
    if new.rol = 'admin' and new.activa then
      perform tabaco.alertar('cuenta nueva de Administración', 'Una cuenta nueva entró al programa con rol de Administración. Revisa la auditoría.');
    end if;
  elsif tg_op = 'UPDATE' then
    if new.rol is distinct from old.rol then
      perform tabaco.anotar('cuenta.rol', 'cuenta', new.usuario::text, jsonb_build_object('antes', old.rol, 'ahora', new.rol));
      if new.rol = 'admin' and new.activa then
        perform tabaco.alertar('una cuenta pasó a Administración', 'Una cuenta del programa pasó a tener rol de Administración. Revisa la auditoría.');
      end if;
    end if;
    if new.activa is distinct from old.activa then
      perform tabaco.anotar(case when new.activa then 'cuenta.activada' else 'cuenta.desactivada' end, 'cuenta', new.usuario::text, jsonb_build_object('rol', new.rol));
      if new.activa and new.rol = 'admin' and new.rol is not distinct from old.rol then
        perform tabaco.alertar('volvió una cuenta de Administración', 'Una cuenta de Administración que estaba sin acceso lo recuperó. Revisa la auditoría.');
      end if;
    end if;
    if new.usuario_app is distinct from old.usuario_app then
      perform tabaco.anotar('cuenta.usuario_app', 'cuenta', new.usuario::text, jsonb_build_object('antes', old.usuario_app, 'ahora', new.usuario_app));
    end if;
  else
    perform tabaco.anotar('cuenta.baja', 'cuenta', old.usuario::text, jsonb_build_object('rol', old.rol));
  end if;
  return null;
end $$;
create trigger cuentas_auditoria after insert or update or delete on tabaco.cuentas
  for each row execute function tabaco.auditar_cuentas();

-- Invitaciones: creada, anulada, usada (nunca el código).
create function tabaco.auditar_invitaciones() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform tabaco.anotar('invitacion.creada', 'invitacion', new.id::text, jsonb_build_object('correo', new.correo, 'rol', new.rol, 'vence_en', new.vence_en));
  else
    if new.anulada_en is not null and old.anulada_en is null then
      perform tabaco.anotar('invitacion.anulada', 'invitacion', new.id::text, jsonb_build_object('correo', new.correo, 'rol', new.rol));
    end if;
    if new.usada_en is not null and old.usada_en is null then
      perform tabaco.anotar('invitacion.usada', 'invitacion', new.id::text, jsonb_build_object('correo', new.correo, 'rol', new.rol, 'cuenta', new.usada_por));
    end if;
  end if;
  return null;
end $$;
create trigger invitaciones_auditoria after insert or update on tabaco.invitaciones
  for each row execute function tabaco.auditar_invitaciones();

-- Enlaces del mapa y de la fábrica: creado y anulado (nunca el código).
create function tabaco.auditar_enlaces() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_tipo text := case tg_table_name when 'enlaces_mapa' then 'enlace_mapa' else 'enlace_fabrica' end;
  v_detalle jsonb := to_jsonb(new) - 'token_hash' - 'vistas' - 'visto_en' - 'id';
begin
  if tg_op = 'INSERT' then
    perform tabaco.anotar(v_tipo || '.creado', v_tipo, new.id::text, v_detalle);
  elsif new.anulado_en is not null and old.anulado_en is null then
    perform tabaco.anotar(v_tipo || '.anulado', v_tipo, new.id::text, v_detalle);
  end if;
  return null;
end $$;
create trigger enlaces_mapa_auditoria after insert or update of anulado_en on tabaco.enlaces_mapa
  for each row execute function tabaco.auditar_enlaces();
create trigger enlaces_envio_auditoria after insert or update of anulado_en on tabaco.enlaces_envio
  for each row execute function tabaco.auditar_enlaces();

-- Copias: cada una; la que se hace antes de restaurar avisa (alguien volvió el programa a una copia).
create function tabaco.auditar_copias() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.motivo like 'antes de restaurar%' then
    perform tabaco.anotar('copia.restaurada', 'copia', new.id::text, jsonb_build_object('motivo', new.motivo));
    perform tabaco.alertar('se restauró una copia', 'Alguien volvió el programa a una copia de seguridad (' || new.motivo || ').');
  else
    perform tabaco.anotar('copia.hecha', 'copia', new.id::text, jsonb_build_object('motivo', new.motivo));
  end if;
  return null;
end $$;
create trigger copias_auditoria after insert on tabaco.copias
  for each row execute function tabaco.auditar_copias();

-- Dinero y accesos dentro de los registros de la app: cobros, facturas, usuarios y pedidos web.
create function tabaco.auditar_registros() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_antes jsonb := case when tg_op = 'UPDATE' and not old.borrado then old.datos else '{}'::jsonb end;
  v_ahora jsonb := case when new.borrado then '{}'::jsonb else new.datos end;
  v_campos text[] := case new.tabla
    when 'payments' then array['amount', 'invoiceId', 'storeId', 'method', 'at']
    when 'invoices' then array['status', 'paid', 'total']
    when 'users' then array['role', 'active']
    when 'webRequests' then array['status']
  end;
  v_a jsonb;
  v_b jsonb;
begin
  if tg_op = 'UPDATE' and old.borrado and new.borrado then
    return null;
  end if;
  select coalesce(jsonb_object_agg(c, v_antes -> c) filter (where v_antes ? c), '{}'::jsonb),
         coalesce(jsonb_object_agg(c, v_ahora -> c) filter (where v_ahora ? c), '{}'::jsonb)
    into v_a, v_b
    from unnest(v_campos) c;
  if v_a = v_b then
    return null;
  end if;
  perform tabaco.anotar(
    new.tabla || case when new.borrado then '.borrado' when v_antes = '{}'::jsonb then '.nuevo' else '.cambio' end,
    new.tabla, new.id, jsonb_build_object('antes', v_a, 'ahora', v_b));
  return null;
end $$;
create trigger registros_auditoria after insert or update on tabaco.registros
  for each row when (new.tabla in ('payments', 'invoices', 'users', 'webRequests'))
  execute function tabaco.auditar_registros();

-- Pedidos del sitio web.
create function tabaco.auditar_pedidos_web() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform tabaco.anotar('pedido_web.nuevo', 'pedido_web', new.ref, jsonb_build_object('total_centavos', new.total_centavos, 'unidades', new.unidades, 'prueba', new.prueba));
  return null;
end $$;
create trigger pedidos_auditoria after insert on tabaco_web.pedidos
  for each row execute function tabaco.auditar_pedidos_web();

-- Para Administración: la auditoría, de la más nueva a la más vieja, por páginas.
create function public.tabaco_auditoria(p_antes_de bigint default null, p_limite integer default 200) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not tabaco.es_admin() then
    raise exception 'Solo Administración ve la auditoría.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', a.id, 'en', pg_catalog.to_char(a.en at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
             'quien', coalesce((select c.nombre from tabaco.cuentas c where c.usuario = a.quien), case when a.quien is null then 'sistema' end),
             'rol', a.rol, 'accion', a.accion, 'entidad', a.entidad, 'entidad_id', a.entidad_id, 'detalle', a.detalle)
           order by a.id desc)
      from (select * from tabaco.auditoria x
             where p_antes_de is null or x.id < p_antes_de
             order by x.id desc
             limit greatest(1, least(coalesce(p_limite, 200), 500))) a), '[]'::jsonb);
end $$;
comment on function public.tabaco_auditoria(bigint, integer) is 'Programa de Tabaco: la auditoría del servidor (solo Administración).';

-- ---------- 2. El freno de «Consultar un pedido» ----------

create table tabaco_web.intentos (
  id bigint generated always as identity primary key,
  en timestamptz not null default now(),
  ref text not null,
  correo text not null,
  ok boolean not null default false
);
create index intentos_ref on tabaco_web.intentos (ref, en desc);
create index intentos_correo on tabaco_web.intentos (correo, en desc);
create index intentos_en on tabaco_web.intentos (en desc);
comment on table tabaco_web.intentos is 'Sitio web: intentos de «consultar un pedido» (referencia y huella SHA-256 del correo) para frenar la fuerza bruta. Se borran a los 2 días.';
alter table tabaco_web.intentos enable row level security;
revoke all on table tabaco_web.intentos from public, anon, authenticated;

create or replace function public.tabaco_web_pedido_buscar(p_ref text, p_correo text, p_acceso text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_ref text := left(upper(btrim(coalesce(p_ref, ''))), 40);
  v_correo text := encode(extensions.digest(lower(btrim(coalesce(p_correo, ''))), 'sha256'), 'hex');
  v_intento bigint;
  v_ref_15 integer;
  v_correo_15 integer;
  v_dia integer;
  v_todos_10 integer;
  v_ok text;
  v_lang text;
begin
  if p_acceso is null or p_acceso !~ '^[0-9a-f]{64}$' then
    return null;
  end if;
  -- Bajo un ataque grande no se sigue llenando la tabla: ya está todo frenado.
  if (select count(*) from tabaco_web.intentos i where not i.ok and i.en > now() - interval '10 minutes') > 500 then
    return null;
  end if;
  -- El intento se cuenta ANTES de comprobar (como fallo; si sale bien, se corrige al final).
  insert into tabaco_web.intentos (ref, correo) values (v_ref, v_correo) returning id into v_intento;
  select count(*) filter (where i.ref = v_ref and i.en > now() - interval '15 minutes'),
         count(*) filter (where i.correo = v_correo and i.en > now() - interval '15 minutes'),
         count(*) filter (where i.ref = v_ref or i.correo = v_correo),
         count(*) filter (where i.en > now() - interval '10 minutes')
    into v_ref_15, v_correo_15, v_dia, v_todos_10
    from tabaco_web.intentos i
   where not i.ok and i.en > now() - interval '24 hours';
  if v_ref_15 > 10 or v_correo_15 > 10 or v_dia > 30 or v_todos_10 > 100 then
    -- Se avisa una vez, al empezar el bloqueo.
    if v_ref_15 = 11 or v_correo_15 = 11 or v_dia = 31 or v_todos_10 = 101 then
      perform tabaco.anotar('consulta_pedido.bloqueada', 'pedido_web', v_ref,
        jsonb_build_object('fallos_ref_15min', v_ref_15, 'fallos_correo_15min', v_correo_15, 'fallos_dia', v_dia, 'fallos_todos_10min', v_todos_10));
      perform tabaco.alertar('muchos intentos en «Consultar un pedido»',
        'Alguien está probando referencias o correos en el sitio web. La consulta quedó bloqueada un rato.');
    end if;
    return null;
  end if;
  update tabaco_web.pedidos p
     set accesos = (array[p_acceso] || p.accesos)[1:20]
   where p.ref = v_ref
     and lower(btrim(p.cliente ->> 'email')) = lower(btrim(coalesce(p_correo, '')))
  returning p.ref, p.idioma into v_ok, v_lang;
  if v_ok is null then
    return null;
  end if;
  update tabaco_web.intentos set ok = true where id = v_intento;
  return jsonb_build_object('ref', v_ok, 'lang', v_lang);
end $$;
comment on function public.tabaco_web_pedido_buscar(text, text, text) is 'Sitio web: abre un pedido con referencia + correo (añade un acceso). Con freno contra la fuerza bruta.';

-- ---------- Limpieza programada ----------

create function tabaco.limpiar_seguridad() returns void
language sql security definer set search_path = '' as $$
  delete from tabaco.auditoria where en < now() - interval '400 days';
  delete from tabaco_web.intentos where en < now() - interval '2 days';
$$;
select cron.schedule('tabaco-limpieza-seguridad', '43 8 * * *', $$select tabaco.limpiar_seguridad()$$);

-- ---------- Permisos ----------

revoke all on function tabaco.anotar(text, text, text, jsonb) from public, anon, authenticated;
revoke all on function tabaco.alertar(text, text) from public, anon, authenticated;
revoke all on function tabaco.auditar_cuentas() from public, anon, authenticated;
revoke all on function tabaco.auditar_invitaciones() from public, anon, authenticated;
revoke all on function tabaco.auditar_enlaces() from public, anon, authenticated;
revoke all on function tabaco.auditar_copias() from public, anon, authenticated;
revoke all on function tabaco.auditar_registros() from public, anon, authenticated;
revoke all on function tabaco.auditar_pedidos_web() from public, anon, authenticated;
revoke all on function tabaco.limpiar_seguridad() from public, anon, authenticated;
revoke all on function public.tabaco_auditoria(bigint, integer) from public, anon;
grant execute on function public.tabaco_auditoria(bigint, integer) to authenticated;
revoke all on function public.tabaco_web_pedido_buscar(text, text, text) from public;
grant execute on function public.tabaco_web_pedido_buscar(text, text, text) to anon, authenticated;
