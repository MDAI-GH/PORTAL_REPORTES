-- Portal de Reportes MDA · permisos explícitos
-- Algunos proyectos de Supabase no dan permisos automáticos sobre tablas nuevas. Esto los define:
-- usuarios con sesión (authenticated) pueden usar las tablas, siempre filtrados por las políticas RLS;
-- sin sesión (anon) no tienen acceso a nada. Se puede correr más de una vez.

revoke all on public.configuracion, public.perfiles, public.reportes_metadata, public.reportes_bloques, public.reportes_cargas from anon;

grant select on public.perfiles, public.reportes_metadata, public.reportes_bloques, public.reportes_cargas to authenticated;
grant insert, update, delete on public.reportes_metadata, public.reportes_bloques to authenticated;
grant insert on public.reportes_cargas to authenticated;

-- Funciones: solo usuarios con sesión (y el trigger, que corre como dueño).
revoke execute on function public.guardar_base(text, jsonb, jsonb) from public, anon;
revoke execute on function public.es_editor_configurado(text) from public, anon;
revoke execute on function public.es_editor() from public, anon;
revoke execute on function public.es_del_dominio() from public, anon;
revoke execute on function public.crear_perfil() from public, anon, authenticated;
grant execute on function public.guardar_base(text, jsonb, jsonb) to authenticated;
grant execute on function public.es_editor() to authenticated;
grant execute on function public.es_del_dominio() to authenticated;
grant execute on function public.es_editor_configurado(text) to authenticated;
