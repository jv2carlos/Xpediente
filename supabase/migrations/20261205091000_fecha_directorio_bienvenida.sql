drop function public.perfiles_para_ingreso(text);
create function public.perfiles_para_ingreso(entidad text)
returns table(id integer, nombre text, iniciales text, fecha date)
language sql stable security definer set search_path = ''
as $$
  select u.id, u.nombre_usuario::text, u.iniciales::text, u.fecha_crea::date
  from public.usuario_entidad v join public.usuarios u on u.id = v.usuario_id
  where v.entidad_ruc = entidad and u.nombre_usuario is not null
  order by u.nombre_usuario, u.id
$$;
revoke all on function public.perfiles_para_ingreso(text) from public;
grant execute on function public.perfiles_para_ingreso(text) to anon, authenticated;
notify pgrst, 'reload schema';