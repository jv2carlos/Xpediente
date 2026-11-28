-- La creación en Auth y el vínculo con el perfil se confirman juntos.
create function public.vincular_cuenta_de_directorio() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.raw_app_meta_data ? 'perfil_gestionado' then
    update public.usuarios set cuenta_auth_id=new.id
    where id=(new.raw_app_meta_data->>'perfil_gestionado')::integer and cuenta_auth_id is null
      and new.raw_app_meta_data->'entidades_ruc' = jsonb_build_array(ruc);
    if not found then raise exception 'Perfil no disponible'; end if;
  end if;
  return new;
end $$;
revoke all on function public.vincular_cuenta_de_directorio() from public, anon, authenticated;
create trigger vincular_cuenta_de_directorio after insert on auth.users
for each row execute function public.vincular_cuenta_de_directorio();

create function public.actualizar_entidad_cuenta_gestionada() returns trigger
language plpgsql security definer set search_path='' as $$
declare entidades jsonb := '[]'::jsonb;
begin
  if tg_op='UPDATE' then
    if new.ruc=old.ruc then return new; end if;
    entidades := jsonb_build_array(new.ruc);
  end if;
  update auth.users set raw_app_meta_data=jsonb_set(raw_app_meta_data,'{entidades_ruc}',entidades)
  where id=old.cuenta_auth_id and raw_app_meta_data->>'perfil_gestionado'=old.id::text;
  return null;
end $$;
revoke all on function public.actualizar_entidad_cuenta_gestionada() from public, anon, authenticated;
create trigger actualizar_entidad_cuenta_gestionada after update of ruc or delete on public.usuarios
for each row execute function public.actualizar_entidad_cuenta_gestionada();