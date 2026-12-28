create or replace function public.perfiles_procedimientos_segmentacion(entidad text)
returns table(id integer, nombre text, iniciales text, fecha date)
language sql stable security definer set search_path='' as $func$
  select u.id,u.nombre_usuario::text,u.iniciales::text,u.fecha_crea::date
  from public.usuario_entidad v join public.usuarios u on u.id=v.usuario_id
  where v.entidad_ruc=$1 and u.nombre_usuario is not null and u."TipoUser" in ('Admin','User1')
  order by u.nombre_usuario,u.id
$func$;
revoke all on function public.perfiles_procedimientos_segmentacion(text) from public;
grant execute on function public.perfiles_procedimientos_segmentacion(text) to anon,authenticated;
