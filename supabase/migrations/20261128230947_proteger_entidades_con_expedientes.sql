create function xped_acceso.entidad_tiene_datos(identificador text,abreviatura text) returns boolean
language sql stable set search_path='' as $$
 select exists(select from public.datos d where d.entidad_ruc=identificador or
 (d.entidad_ruc is null and upper(trim(d.sigla))=upper(trim(abreviatura))))
$$;
create function public.entidad_con_datos(token text,identificador text) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare sig text;
begin
 if not exists(select from auth.users a where a.id=auth.uid() and a.raw_app_meta_data->'admin_entidades'='true'::jsonb and not coalesce(a.is_anonymous,false)) then
 perform xped_acceso.validar_alta_entidad(token);
 end if;
 select e.siglas into strict sig from public.entidad e where e.ruc=identificador;
 return xped_acceso.entidad_tiene_datos(identificador,sig);
end $$;
create function xped_acceso.proteger_baja_entidad() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if xped_acceso.entidad_tiene_datos(old.ruc,old.siglas) then raise exception 'ENTIDAD_CON_DATOS' using errcode='P0001';end if;
 return old;
end $$;
create trigger proteger_baja_entidad before delete on public.entidad for each row execute function xped_acceso.proteger_baja_entidad();
create function xped_acceso.sincronizar_siglas_entidad() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from public.datos where entidad_ruc is null and upper(trim(sigla))=upper(trim(old.siglas)))
 and exists(select from public.entidad where ruc<>new.ruc and upper(trim(siglas))=upper(trim(old.siglas))) then
 raise exception 'SIGLA_HISTORICA_AMBIGUA';end if;
 update public.datos set sigla=new.siglas where entidad_ruc=new.ruc or (entidad_ruc is null and upper(trim(sigla))=upper(trim(old.siglas)));
 return new;
end $$;
create trigger sincronizar_siglas_entidad after update of siglas on public.entidad for each row when (old.siglas is distinct from new.siglas) execute function xped_acceso.sincronizar_siglas_entidad();
revoke all on function xped_acceso.entidad_tiene_datos(text,text),xped_acceso.proteger_baja_entidad(),xped_acceso.sincronizar_siglas_entidad(),public.entidad_con_datos(text,text) from public,anon,authenticated;
grant execute on function public.entidad_con_datos(text,text) to anon,authenticated;