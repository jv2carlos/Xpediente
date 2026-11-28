create function public.catalogo_entidades_acceso() returns table(ruc text,nombre_entidad text) language sql stable security definer set search_path='' as $$ select e.ruc,e.nombre_entidad from public.entidad e order by e.nombre_entidad,e.ruc $$;
revoke all on function public.catalogo_entidades_acceso() from public;
grant execute on function public.catalogo_entidades_acceso() to anon, authenticated;
