-- Base de datos del Cotizador de muebles (Supabase / PostgreSQL).
-- Cómo usarlo: en Supabase abre "SQL Editor", pega todo este archivo y toca "Run".
-- Se puede ejecutar varias veces sin error: si algo ya existe, lo reutiliza o lo reemplaza.

-- 1) Perfil de cada usuario: prueba gratis de 14 días y fecha hasta la que pagó.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade
);
alter table public.profiles add column if not exists email         text;
alter table public.profiles add column if not exists trial_ends_at timestamptz not null default (now() + interval '14 days');
alter table public.profiles add column if not exists paid_until    timestamptz;
alter table public.profiles add column if not exists created_at    timestamptz not null default now();
alter table public.profiles enable row level security;

-- Se borran las reglas anteriores de esta tabla (por ejemplo las de la plantilla de Supabase, que
-- dejan al usuario editar su perfil) y se deja una sola: el usuario solo puede LEER el suyo.
-- Así nadie puede cambiarse sus propias fechas de prueba o de pago.
do $$
declare r record;
begin
  for r in select policyname from pg_policies where schemaname = 'public' and tablename = 'profiles' loop
    execute format('drop policy %I on public.profiles', r.policyname);
  end loop;
end $$;
create policy "ver mi perfil" on public.profiles
  for select using (auth.uid() = id);

-- Al registrarse alguien, se crea su perfil con 14 días de prueba.
create or replace function public.crear_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;
-- Si el proyecto traía el disparador de la plantilla de Supabase, se quita para que no choque con este.
drop trigger if exists on_auth_user_created on auth.users;
drop trigger if exists al_registrarse on auth.users;
create trigger al_registrarse after insert on auth.users
  for each row execute function public.crear_perfil();

-- Perfil para quienes ya se habían registrado antes de ejecutar este archivo.
insert into public.profiles (id, email)
select id, email from auth.users
on conflict (id) do nothing;
update public.profiles p set email = u.email from auth.users u where u.id = p.id and p.email is null;

-- 2) Función que dice si la cuenta de quien consulta está activa (prueba vigente o pago vigente).
create or replace function public.cuenta_activa() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and (p.trial_ends_at > now() or coalesce(p.paid_until, 'epoch'::timestamptz) > now())
  );
$$;

-- 3) Precios y ajustes de cada taller.
create table if not exists public.settings (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  prices     jsonb not null default '{}'::jsonb,
  settings   jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.settings enable row level security;
drop policy if exists "mis ajustes" on public.settings;
create policy "mis ajustes" on public.settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 4) Cotizaciones guardadas.
create table if not exists public.quotes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client     text not null default '',
  furniture  text not null default '',
  data       jsonb not null default '{}'::jsonb,
  total      numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists quotes_user_fecha on public.quotes (user_id, created_at desc);
alter table public.quotes enable row level security;

-- Cada usuario ve y borra solo lo suyo. Crear y editar exige cuenta activa: la regla vive aquí,
-- no solo en la pantalla, así que no se puede saltar desde el navegador.
drop policy if exists "ver mis cotizaciones" on public.quotes;
drop policy if exists "crear cotizaciones con cuenta activa" on public.quotes;
drop policy if exists "editar cotizaciones con cuenta activa" on public.quotes;
drop policy if exists "borrar mis cotizaciones" on public.quotes;
create policy "ver mis cotizaciones" on public.quotes
  for select using (auth.uid() = user_id);
create policy "crear cotizaciones con cuenta activa" on public.quotes
  for insert with check (auth.uid() = user_id and public.cuenta_activa());
create policy "editar cotizaciones con cuenta activa" on public.quotes
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id and public.cuenta_activa());
create policy "borrar mis cotizaciones" on public.quotes
  for delete using (auth.uid() = user_id);

-- 5) Permisos de acceso a las tablas. Las reglas de arriba dicen QUÉ filas ve cada usuario; esto le
-- da permiso al rol de la app para tocar las tablas. Sin esto Supabase responde "permission denied".
-- El usuario solo puede LEER su perfil: nunca modificarlo (así no puede cambiarse las fechas de pago).
grant usage on schema public to anon, authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.settings to authenticated;
grant select, insert, update, delete on public.quotes to authenticated;
grant execute on function public.cuenta_activa() to authenticated;

-- ACTIVAR UN PAGO (ejecútalo en el SQL Editor cuando un cliente te pague; cambia el correo):
--   update public.profiles
--   set paid_until = greatest(coalesce(paid_until, now()), now()) + interval '30 days'
--   where email = 'cliente@correo.com';
--
-- VER QUIÉN ESTÁ EN PRUEBA O VENCIDO:
--   select email, trial_ends_at, paid_until from public.profiles order by created_at desc;
