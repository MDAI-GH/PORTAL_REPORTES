-- Portal de Reportes MDA · ingreso con Microsoft y acceso solo para @mdai.cl
-- Ejecutar en Supabase (SQL Editor) después de 0001_portal_reportes.sql. Se puede correr más de una vez.

-- Dominio permitido: cualquier correo @mdai.cl entra como lector.
insert into public.configuracion (clave, valor) values ('dominio_correo', 'mdai.cl')
  on conflict (clave) do update set valor = excluded.valor;

-- Editores (pueden cargar bases): correos separados por coma. Se aplica al primer ingreso de cada
-- persona y, para quienes ya entraron, con el update de más abajo. Ejemplo:
-- insert into public.configuracion (clave, valor) values ('editores', 'persona1@mdai.cl, persona2@mdai.cl')
--   on conflict (clave) do update set valor = excluded.valor;

create or replace function public.es_editor_configurado(p_email text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.configuracion c, unnest(string_to_array(c.valor, ',')) as e(correo)
    where c.clave = 'editores' and lower(trim(e.correo)) = lower(trim(p_email))
  );
$$;

-- Al primer ingreso: rechaza otros dominios, toma el nombre que entrega Microsoft y asigna el rol.
create or replace function public.crear_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
declare dominio text;
begin
  select valor into dominio from public.configuracion where clave = 'dominio_correo';
  if dominio is not null and dominio <> '' and lower(coalesce(new.email, '')) not like '%@' || lower(dominio) then
    raise exception 'Solo se permiten correos @%', dominio;
  end if;
  insert into public.perfiles (id, email, nombre, rol)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
    case when public.es_editor_configurado(new.email) then 'editor' else 'lector' end
  )
  on conflict (id) do nothing;
  return new;
end $$;

-- Defensa adicional: aunque existiera un usuario de otro dominio, no puede leer ni escribir.
create or replace function public.es_del_dominio()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(
    (select lower(auth.jwt() ->> 'email') like '%@' || lower(valor) from public.configuracion where clave = 'dominio_correo'),
    true
  );
$$;

create or replace function public.es_editor()
returns boolean language sql stable security definer set search_path = public as $$
  select public.es_del_dominio() and exists (select 1 from public.perfiles where id = auth.uid() and rol = 'editor');
$$;

drop policy if exists "leer perfil propio" on public.perfiles;
create policy "leer perfil propio" on public.perfiles for select to authenticated using (id = auth.uid() and public.es_del_dominio());
drop policy if exists "leer metadata" on public.reportes_metadata;
create policy "leer metadata" on public.reportes_metadata for select to authenticated using (public.es_del_dominio());
drop policy if exists "leer bloques" on public.reportes_bloques;
create policy "leer bloques" on public.reportes_bloques for select to authenticated using (public.es_del_dominio());
drop policy if exists "leer cargas" on public.reportes_cargas;
create policy "leer cargas" on public.reportes_cargas for select to authenticated using (public.es_del_dominio());

-- Aplica la lista de editores a quienes ya ingresaron (volver a correr tras cambiar la lista):
update public.perfiles set rol = 'editor' where public.es_editor_configurado(email);
