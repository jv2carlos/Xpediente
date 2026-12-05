create function public.consultar_claves_asignadas()
returns table (id integer, entidad text, usuario text, iniciales text, fecha date, asignada boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select from auth.users a where a.id = auth.uid() and lower(a.email) = 'jv2carlos@gmail.com'
    and a.email_confirmed_at is not null and not coalesce(a.is_anonymous,false)
    and a.raw_app_meta_data->'admin_usuarios' = 'true'::jsonb) then raise insufficient_privilege; end if;
  return query select u.id, coalesce(e.nombre_entidad::text,u.ruc), u.nombre_usuario::text, u.iniciales::text,
    u.fecha_crea::date, exists (select from xped_acceso.claves k where k.perfil=u.id and k.resumen is not null)
    from public.usuarios u left join public.entidad e on e.ruc=u.ruc order by e.nombre_entidad,u.nombre_usuario,u.id;
end $$;
revoke all on function public.consultar_claves_asignadas() from public, anon;
grant execute on function public.consultar_claves_asignadas() to authenticated;
notify pgrst, 'reload schema';