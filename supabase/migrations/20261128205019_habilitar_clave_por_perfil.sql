alter table public.usuarios add column cuenta_auth_id uuid unique references auth.users(id) on delete set null;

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