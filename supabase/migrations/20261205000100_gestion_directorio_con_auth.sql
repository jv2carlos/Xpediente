create or replace function xped_acceso.validar_alta_entidad(token text) returns void language plpgsql stable set search_path='' as $$
begin
 if not exists(select 1 from auth.users a where a.id=auth.uid() and not coalesce(a.is_anonymous,false) and a.raw_app_meta_data->'admin_entidades'='true'::jsonb) then raise insufficient_privilege; end if;
end $$;
create or replace function xped_acceso.validar_gestion_usuario(token text) returns void language plpgsql stable set search_path='' as $$
begin
 if not exists(select 1 from auth.users a where a.id=auth.uid() and not coalesce(a.is_anonymous,false) and a.raw_app_meta_data->'admin_usuarios'='true'::jsonb) then raise insufficient_privilege; end if;
end $$;
CREATE OR REPLACE FUNCTION public.registrar_usuario_por_perfil(token text, documento text, nombre text, inicial text, entidad text, clave text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare nuevo integer;
begin
 perform xped_acceso.validar_gestion_usuario(token);
 if documento is null or documento !~ '^[0-9]{8}$' or entidad is null or entidad !~ '^[0-9]{11}$'
 or coalesce(length(trim(nombre)),0) not between 1 and 255 or coalesce(length(trim(inicial)),0) not between 1 and 4
 or coalesce(octet_length(clave),0) not between 1 and 72 then raise exception 'Revise los campos del usuario' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(entidad,0));
 if exists(select from public.usuarios u where u.ruc=entidad and (u.nro_dni=documento or upper(trim(u.nombre_usuario))=upper(trim(nombre)))) then raise unique_violation; end if;
 insert into public.usuarios(nro_dni,nombre_usuario,iniciales,ruc) values(documento,trim(nombre),trim(inicial),entidad) returning id into nuevo;
 insert into xped_acceso.claves(perfil,resumen) values(nuevo,extensions.crypt(clave,extensions.gen_salt('bf',10)));
 return nuevo;
end $function$
;
revoke execute on function public.registrar_usuario_por_perfil(text,text,text,text,text,text) from public, anon;
grant execute on function public.registrar_usuario_por_perfil(text,text,text,text,text,text) to authenticated;
revoke execute on function public.registrar_entidad_por_perfil(text,text,text,text) from public, anon;
grant execute on function public.registrar_entidad_por_perfil(text,text,text,text) to authenticated;
revoke execute on function public.modificar_entidad_por_perfil(text,text,text,text,text,text,text) from public, anon;
grant execute on function public.modificar_entidad_por_perfil(text,text,text,text,text,text,text) to authenticated;
revoke execute on function public.modificar_ficha_usuario(text,integer,text,text,text,text,text,text,text,text) from public, anon;
grant execute on function public.modificar_ficha_usuario(text,integer,text,text,text,text,text,text,text,text) to authenticated;