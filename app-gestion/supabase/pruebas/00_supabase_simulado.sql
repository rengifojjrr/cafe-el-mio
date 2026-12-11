-- Lo mínimo de Supabase que usan las migraciones, para probarlas en un Postgres local desechable.
-- No es Supabase: solo imita las piezas que las migraciones tocan (roles, auth, storage, cron, extensions).
-- Lo corre `correr.sh` antes de las migraciones. Nunca se aplica al servidor.

-- Roles de la API.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

-- Extensiones en su esquema, como en Supabase (`extensions.digest`, `extensions.crypt`…).
create schema extensions;
create extension pgcrypto with schema extensions;
grant usage on schema extensions to public;

-- ---------- auth ----------
create schema auth;
grant usage on schema auth to anon, authenticated;

create table auth.users (
  instance_id uuid,
  id uuid primary key,
  aud text,
  role text,
  email text,
  encrypted_password text,
  email_confirmed_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz,
  raw_app_meta_data jsonb,
  raw_user_meta_data jsonb,
  confirmation_token text,
  recovery_token text,
  email_change_token_new text,
  email_change text,
  email_change_token_current text,
  reauthentication_token text,
  phone_change text,
  phone_change_token text,
  is_super_admin boolean,
  last_sign_in_at timestamptz
);

create table auth.identities (
  id uuid primary key,
  user_id uuid references auth.users (id) on delete cascade,
  provider_id text,
  identity_data jsonb,
  provider text,
  last_sign_in_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
);

create table auth.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade
);

-- Quién llama: en las pruebas, `set local request.jwt.claims = '{"sub": "…", "email": "…"}'`.
create function auth.jwt() returns jsonb
language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb)
$$;
create function auth.uid() returns uuid
language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
create function auth.email() returns text
language sql stable as $$ select auth.jwt() ->> 'email' $$;
create function auth.role() returns text
language sql stable as $$ select auth.jwt() ->> 'role' $$;

-- ---------- storage ----------
create schema storage;
grant usage on schema storage to anon, authenticated;

create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);

create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text,
  owner uuid,
  created_at timestamptz default now()
);
alter table storage.objects enable row level security;
grant select, insert, update, delete on storage.objects to authenticated;

-- ---------- cron ----------
-- pg_cron no está en el Postgres local: se guarda la tarea para poder comprobar que quedó programada.
create schema cron;
create table cron.job (jobname text primary key, schedule text not null, command text not null);
create function cron.schedule(p_nombre text, p_cuando text, p_orden text) returns bigint
language sql as $$
  insert into cron.job values (p_nombre, p_cuando, p_orden)
  on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command;
  select 1::bigint;
$$;

-- ---------- Permisos por omisión de Supabase ----------
-- Supabase deja que anon y authenticated ejecuten toda función nueva del esquema public: una función
-- que se olvida de quitárselo queda abierta. Se imita para que las pruebas lo noten.
alter default privileges in schema public grant execute on functions to anon, authenticated;

-- ---------- pg_net ----------
-- No sale a internet: guarda cada llamada para poder comprobar que la alerta salió y a dónde.
create schema net;
create table net.prueba_envios (id bigint generated always as identity primary key, url text, body jsonb);
create function net.http_post(url text, body jsonb default '{}'::jsonb, params jsonb default '{}'::jsonb,
                              headers jsonb default '{"Content-Type": "application/json"}'::jsonb,
                              timeout_milliseconds integer default 5000) returns bigint
language sql as $$ insert into net.prueba_envios (url, body) values (url, body) returning id $$;

-- ---------- Ayuda para las pruebas ----------
create schema prueba;
grant usage on schema prueba to public;

-- Si la condición no se cumple, la prueba se detiene con el mensaje; si se cumple, lo anuncia.
create function prueba.ok(p_cumple boolean, p_que text) returns void
language plpgsql as $$
begin
  if p_cumple is distinct from true then
    raise exception 'FALLA: %', p_que;
  end if;
  raise notice '✓ %', p_que;
end $$;
grant execute on function prueba.ok(boolean, text) to public;
