create or replace function public.asignar_clave_directorio(perfil bigint, clave text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from auth.users a join public.usuarios u on u.id = $1
    where a.id = auth.uid() and not coalesce(a.is_anonymous,false)
      and a.raw_app_meta_data->'admin_usuarios' = 'true'::jsonb
      and ((a.raw_app_meta_data->'entidades_ruc') ? u.ruc::text
        or (lower(a.email) = 'jv2carlos@gmail.com' and a.email_confirmed_at is not null))
  ) then raise insufficient_privilege; end if;
  if clave is null or octet_length(clave) not between 1 and 72 then
    raise exception 'Clave fuera de rango' using errcode='22023';
  end if;
  insert into xped_acceso.claves as k(perfil,resumen)
    values ($1,extensions.crypt($2,extensions.gen_salt('bf',10)))
    on conflict on constraint claves_pkey do update set resumen=excluded.resumen,fallos=0,ventana=null;
  delete from xped_acceso.sesiones s where s.perfil=$1;
end $$;
revoke execute on function public.asignar_clave_directorio(bigint,text) from public,anon;
grant execute on function public.asignar_clave_directorio(bigint,text) to authenticated;