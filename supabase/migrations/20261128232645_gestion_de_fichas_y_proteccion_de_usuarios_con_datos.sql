create function xped_acceso.tiene_registros_usuario(u public.usuarios) returns boolean
language sql stable set search_path='' as $$
 select exists(select from public.datos d where d.creador_id=u.id or
 (d.creador_id is null and (d.entidad_ruc=u.ruc or (d.entidad_ruc is null and upper(trim(d.sigla))=(select upper(trim(e.siglas)) from public.entidad e where e.ruc=u.ruc)))
 and ((nullif(trim(d.ini),'') is not null and upper(trim(d.ini))=upper(trim(u.iniciales))) or upper(trim(d.nombre_usuario))=upper(trim(u.nombre_usuario)))))
$$;
create function xped_acceso.validar_gestion_usuario(token text) returns void language plpgsql stable set search_path='' as $$
begin
 if not exists(select from public.consultar_sesion_directorio(token) s where s.perfil=59 and s.gestion_usuarios is true)
 and not exists(select from auth.users a where a.id=auth.uid() and a.raw_app_meta_data->'admin_usuarios'='true'::jsonb and not coalesce(a.is_anonymous,false)) then
 raise insufficient_privilege;end if;
end $$;
create function public.usuario_con_datos(token text,perfil integer) returns boolean language plpgsql stable security definer set search_path='' as $$
declare u public.usuarios;
begin perform xped_acceso.validar_gestion_usuario(token);
 select * into strict u from public.usuarios where id=perfil;
 return xped_acceso.tiene_registros_usuario(u);
end $$;
create function xped_acceso.proteger_baja_usuario() returns trigger language plpgsql security definer set search_path='' as $$
begin if xped_acceso.tiene_registros_usuario(old) then raise exception 'USUARIO_CON_DATOS';end if;return old;end $$;
create trigger proteger_baja_usuario before delete on public.usuarios for each row execute function xped_acceso.proteger_baja_usuario();
create function public.modificar_ficha_usuario(token text,perfil integer,accion text,anterior_nombre text,anterior_ini text,anterior_ruc text,documento text,nombre text,inicial text,entidad text)
returns integer language plpgsql security definer set search_path='' as $$
declare u public.usuarios;
begin
 perform xped_acceso.validar_gestion_usuario(token);
 select * into strict u from public.usuarios where id=perfil for update;
 if (u.nombre_usuario,u.iniciales,u.ruc) is distinct from (anterior_nombre,anterior_ini,anterior_ruc) then raise exception 'FICHA_CAMBIO';end if;
 if accion='eliminar' then
 if xped_acceso.tiene_registros_usuario(u) then raise exception 'USUARIO_CON_DATOS';end if;
 if perfil=59 then raise exception 'ADMIN_ACTIVO';end if;
 delete from public.usuarios where id=perfil;
 elsif accion='editar' then
 if (documento is not null and documento !~ '^[0-9]{8}$') or coalesce(length(trim(nombre)),0) not between 1 and 255 or coalesce(length(trim(inicial)),0) not between 1 and 4 or entidad is null or entidad !~ '^[0-9]{11}$' then raise invalid_parameter_value;end if;
 if entidad<>u.ruc and (u.cuenta_auth_id is not null or xped_acceso.tiene_registros_usuario(u)) then raise exception 'ENTIDAD_VINCULADA';end if;
 if trim(inicial) is distinct from u.iniciales and exists(select from public.datos d join public.entidad e on e.ruc=u.ruc where d.creador_id is null and (d.entidad_ruc=u.ruc or (d.entidad_ruc is null and upper(trim(d.sigla))=upper(trim(e.siglas)))) and upper(trim(d.ini))=upper(trim(u.iniciales))) then raise exception 'INICIALES_HISTORICAS';end if;
 perform pg_advisory_xact_lock(hashtextextended(entidad,0));
 if exists(select from public.usuarios p where p.ruc=entidad and p.id<>perfil and (p.nro_dni=coalesce(documento,u.nro_dni) or upper(trim(p.nombre_usuario))=upper(trim(nombre)))) then raise unique_violation;end if;
 update public.usuarios set nro_dni=coalesce(documento,u.nro_dni),nombre_usuario=trim(nombre),iniciales=trim(inicial),ruc=entidad where id=perfil;
 if u.iniciales is distinct from trim(inicial) then update public.datos set ini=trim(inicial) where creador_id=perfil and entidad_ruc=u.ruc;end if;
 else raise invalid_parameter_value;end if;
 return perfil;
end $$;
revoke all on function xped_acceso.tiene_registros_usuario(public.usuarios),xped_acceso.validar_gestion_usuario(text),xped_acceso.proteger_baja_usuario(),public.usuario_con_datos(text,integer),public.modificar_ficha_usuario(text,integer,text,text,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.usuario_con_datos(text,integer),public.modificar_ficha_usuario(text,integer,text,text,text,text,text,text,text,text) to anon,authenticated;