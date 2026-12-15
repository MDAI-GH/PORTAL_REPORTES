-- Portal de Reportes MDA · esquema de almacenamiento compartido
-- Ejecutar en Supabase: SQL Editor → pegar y correr (o `supabase db push`).

-- ---------------------------------------------------------------
-- Configuración: dominio de correo permitido (opcional)
-- ---------------------------------------------------------------
create table if not exists public.configuracion (
  clave text primary key,
  valor text not null
);
-- Ejemplo: insert into public.configuracion values ('dominio_correo', 'miempresa.cl');

-- ---------------------------------------------------------------
-- Perfiles: rol "lector" (por defecto) o "editor" (puede cargar bases)
-- ---------------------------------------------------------------
create table if not exists public.perfiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  nombre text,
  rol text not null default 'lector' check (rol in ('lector', 'editor')),
  creado_en timestamptz not null default now()
);

create or replace function public.crear_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
declare dominio text;
begin
  select valor into dominio from public.configuracion where clave = 'dominio_correo';
  if dominio is not null and dominio <> '' and lower(new.email) not like '%@' || lower(dominio) then
    raise exception 'Solo se permiten correos @%', dominio;
  end if;
  insert into public.perfiles (id, email, nombre)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists al_crear_usuario on auth.users;
create trigger al_crear_usuario after insert on auth.users
  for each row execute function public.crear_perfil();

create or replace function public.es_editor()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfiles where id = auth.uid() and rol = 'editor');
$$;

-- ---------------------------------------------------------------
-- Bases por módulo: metadata + filas en bloques JSONB
-- ---------------------------------------------------------------
create table if not exists public.reportes_metadata (
  modulo text primary key,
  meta jsonb not null,            -- fecha de corte, archivo, fecha/hora de carga, usuario, n° registros, extra
  version bigint not null,
  cargado_en timestamptz not null default now(),
  cargado_por uuid references auth.users (id)
);

create table if not exists public.reportes_bloques (
  modulo text not null,
  idx int not null,
  filas jsonb not null,
  primary key (modulo, idx)
);

-- Historial liviano de cargas (auditoría)
create table if not exists public.reportes_cargas (
  id bigint generated always as identity primary key,
  modulo text not null,
  meta jsonb not null,
  cargado_en timestamptz not null default now(),
  cargado_por uuid references auth.users (id)
);

alter table public.perfiles enable row level security;
alter table public.reportes_metadata enable row level security;
alter table public.reportes_bloques enable row level security;
alter table public.reportes_cargas enable row level security;
alter table public.configuracion enable row level security;

-- Lectura: todo el equipo (usuarios autenticados)
drop policy if exists "leer perfil propio" on public.perfiles;
create policy "leer perfil propio" on public.perfiles for select to authenticated using (id = auth.uid());
drop policy if exists "leer metadata" on public.reportes_metadata;
create policy "leer metadata" on public.reportes_metadata for select to authenticated using (true);
drop policy if exists "leer bloques" on public.reportes_bloques;
create policy "leer bloques" on public.reportes_bloques for select to authenticated using (true);
drop policy if exists "leer cargas" on public.reportes_cargas;
create policy "leer cargas" on public.reportes_cargas for select to authenticated using (true);

-- Escritura: solo editores
drop policy if exists "editores escriben metadata" on public.reportes_metadata;
create policy "editores escriben metadata" on public.reportes_metadata for all to authenticated
  using (public.es_editor()) with check (public.es_editor());
drop policy if exists "editores escriben bloques" on public.reportes_bloques;
create policy "editores escriben bloques" on public.reportes_bloques for all to authenticated
  using (public.es_editor()) with check (public.es_editor());
drop policy if exists "editores registran cargas" on public.reportes_cargas;
create policy "editores registran cargas" on public.reportes_cargas for insert to authenticated
  with check (public.es_editor());

-- Guarda una base completa en una sola transacción
create or replace function public.guardar_base(p_modulo text, p_meta jsonb, p_bloques jsonb)
returns void language plpgsql security invoker set search_path = public as $$
begin
  if not public.es_editor() then
    raise exception 'Solo usuarios con rol editor pueden cargar bases';
  end if;
  delete from public.reportes_bloques where modulo = p_modulo;
  insert into public.reportes_bloques (modulo, idx, filas)
    select p_modulo, (b.ord - 1)::int, b.val
    from jsonb_array_elements(p_bloques) with ordinality as b(val, ord);
  insert into public.reportes_metadata (modulo, meta, version, cargado_en, cargado_por)
    values (p_modulo, p_meta, coalesce((p_meta ->> 'version')::bigint, 0), now(), auth.uid())
    on conflict (modulo) do update
      set meta = excluded.meta, version = excluded.version, cargado_en = now(), cargado_por = auth.uid();
  insert into public.reportes_cargas (modulo, meta, cargado_por) values (p_modulo, p_meta - 'extra', auth.uid());
end $$;

-- Tiempo real: avisar a todos cuando cambia una base
do $$ begin
  alter publication supabase_realtime add table public.reportes_metadata;
exception when others then null;
end $$;

-- Para dar rol editor:
-- update public.perfiles set rol = 'editor' where email = 'persona@miempresa.cl';
