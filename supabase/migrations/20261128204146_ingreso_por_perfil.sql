alter table public.usuarios add column cuenta_auth_id uuid unique references auth.users(id) on delete set null;

create function public.perfiles_para_ingreso(entidad text)
returns table(id integer, nombre text, iniciales text)
language sql stable security definer set search_path='' as $$
  select u.id, u.nombre_usuario::text, u.iniciales::text
  from public.usuario_entidad v join public.usuarios u on u.id=v.usuario_id
  where v.entidad_ruc=entidad and u.nombre_usuario is not null
  order by u.nombre_usuario,u.id
$$;
revoke all on function public.perfiles_para_ingreso(text) from public;
grant execute on function public.perfiles_para_ingreso(text) to anon,authenticated;

create function public.cuenta_para_ingreso(entidad text, perfil integer)
returns table(uid uuid, correo text)
language sql stable security definer set search_path='' as $$
  select a.id,a.email::text from public.usuarios u
  join public.usuario_entidad v on v.usuario_id=u.id
  join auth.users a on a.id=u.cuenta_auth_id
  where u.id=perfil and v.entidad_ruc=entidad
    and (a.raw_app_meta_data->'entidades_ruc') ? entidad
$$;
revoke all on function public.cuenta_para_ingreso(text,integer) from public,anon,authenticated;
grant execute on function public.cuenta_para_ingreso(text,integer) to service_role;