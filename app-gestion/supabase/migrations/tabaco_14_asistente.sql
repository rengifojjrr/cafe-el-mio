-- Asistente de la app: quién pregunta y cuántas preguntas lleva hoy.
--
-- La función de borde `tabaco-asistente` llama a `tabaco_asistente_turno` con la sesión de la persona antes de cada
-- pregunta: dice su rol (el de la base, no el que mande el teléfono) y cuenta la pregunta. Sin cuenta activa en el
-- programa no hay turno, aunque la sesión sea de otra app del mismo servidor. Topes: 40 al día por persona y 200 al día
-- entre todos, porque la IA es la del plan gratis y se comparte.
--
-- No se guarda ninguna pregunta ni respuesta: solo el número de preguntas por persona y día, 30 días.
--
-- Datos: ninguno cambia. Una tabla nueva y una función.

create table tabaco.asistente_uso (
  usuario uuid not null,
  dia date not null,
  preguntas integer not null default 0 check (preguntas >= 0),
  primary key (usuario, dia)
);
create index asistente_uso_dia on tabaco.asistente_uso (dia);
comment on table tabaco.asistente_uso is 'Programa de Tabaco: preguntas al asistente por persona y día (nunca lo que preguntan). Se guarda 30 días.';
alter table tabaco.asistente_uso enable row level security;
-- Sin políticas a propósito: solo se entra por la función.
revoke all on table tabaco.asistente_uso from public, anon, authenticated;

create function public.tabaco_asistente_turno() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c_persona constant integer := 40;
  c_todos constant integer := 200;
  v_rol text := tabaco.mi_rol();
  v_hoy date := (now() at time zone 'America/New_York')::date;
  v_van integer;
begin
  if v_rol is null then
    raise exception 'Tu cuenta no tiene acceso a este programa.' using errcode = '42501';
  end if;
  -- Un turno a la vez: así dos preguntas juntas no se pasan del tope.
  perform pg_advisory_xact_lock(hashtext('tabaco.asistente'), 0);
  if (select coalesce(sum(u.preguntas), 0) from tabaco.asistente_uso u where u.dia = v_hoy) >= c_todos then
    return jsonb_build_object('ok', false, 'motivo', 'lleno');
  end if;
  insert into tabaco.asistente_uso as u (usuario, dia, preguntas) values (auth.uid(), v_hoy, 1)
  on conflict (usuario, dia) do update set preguntas = u.preguntas + 1 where u.preguntas < c_persona
  returning u.preguntas into v_van;
  if v_van is null then
    return jsonb_build_object('ok', false, 'motivo', 'tope');
  end if;
  if v_van = 1 then
    delete from tabaco.asistente_uso u where u.dia < v_hoy - 30;
  end if;
  return jsonb_build_object('ok', true, 'rol', v_rol, 'restantes', c_persona - v_van);
end $$;
comment on function public.tabaco_asistente_turno() is 'Programa de Tabaco: gasta una pregunta del asistente y dice el rol de quien pregunta. La llama la función de borde tabaco-asistente.';
revoke all on function public.tabaco_asistente_turno() from public, anon;
grant execute on function public.tabaco_asistente_turno() to authenticated;
