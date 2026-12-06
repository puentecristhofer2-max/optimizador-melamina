-- Probador de colores (Supabase / PostgreSQL).
-- Cómo usarlo: en Supabase abre "SQL Editor", pega todo este archivo y toca "Run".
-- Antes debes haber ejecutado schema.sql. Se puede ejecutar varias veces sin error.

-- Cada taller guarda sus probadores: nombre del mueble, imagen (PNG con fondo transparente) y colores.
create table if not exists public.probadores (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombre     text not null default '',
  taller     text not null default '',
  logo       text not null default '',
  whatsapp   text not null default '',
  colores    jsonb not null default '[]'::jsonb,
  imagen     text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists probadores_user_fecha on public.probadores (user_id, created_at desc);
alter table public.probadores enable row level security;

-- El taller ve y maneja solo los suyos. Crear exige cuenta activa (prueba vigente o pago vigente).
-- No hay ninguna regla de lectura pública: nadie puede listar los probadores de otros talleres.
drop policy if exists "ver mis probadores" on public.probadores;
drop policy if exists "crear probadores con cuenta activa" on public.probadores;
drop policy if exists "editar probadores con cuenta activa" on public.probadores;
drop policy if exists "borrar mis probadores" on public.probadores;
create policy "ver mis probadores" on public.probadores
  for select using (auth.uid() = user_id);
create policy "crear probadores con cuenta activa" on public.probadores
  for insert with check (auth.uid() = user_id and public.cuenta_activa());
create policy "editar probadores con cuenta activa" on public.probadores
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id and public.cuenta_activa());
create policy "borrar mis probadores" on public.probadores
  for delete using (auth.uid() = user_id);

-- El cliente final abre el enlace sin cuenta. Esta función devuelve UN probador si se conoce su
-- código (un identificador largo e imposible de adivinar). Sin el código no se puede ver nada.
create or replace function public.obtener_probador(p_id uuid)
returns table (nombre text, taller text, logo text, whatsapp text, colores jsonb, imagen text)
language sql stable security definer set search_path = public as $$
  select p.nombre, p.taller, p.logo, p.whatsapp, p.colores, p.imagen
  from public.probadores p
  where p.id = p_id;
$$;
revoke all on function public.obtener_probador(uuid) from public;
grant execute on function public.obtener_probador(uuid) to anon, authenticated;

-- Permiso de acceso a la tabla (sin esto Supabase responde "permission denied").
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.probadores to authenticated;
