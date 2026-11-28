create function public.registrar_usuario_por_perfil(token text, documento text, nombre text, inicial text, entidad text, clave text)
returns integer language plpgsql security definer set search_path='' as $$
declare nuevo integer;
begin
 if not exists(select from public.consultar_sesion_directorio(token) s where s.perfil=59 and s.gestion_usuarios is true) then raise insufficient_privilege; end if;
 if documento is null or documento !~ '^[0-9]{8}$' or entidad is null or entidad !~ '^[0-9]{11}$'
 or coalesce(length(trim(nombre)),0) not between 1 and 255 or coalesce(length(trim(inicial)),0) not between 1 and 4
 or coalesce(octet_length(clave),0) not between 1 and 72 then raise exception 'Revise los campos del usuario' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(entidad,0));
 if exists(select from public.usuarios u where u.ruc=entidad and (u.nro_dni=documento or upper(trim(u.nombre_usuario))=upper(trim(nombre)))) then raise unique_violation; end if;
 insert into public.usuarios(nro_dni,nombre_usuario,iniciales,ruc) values(documento,trim(nombre),trim(inicial),entidad) returning id into nuevo;
 insert into xped_acceso.claves(perfil,resumen) values(nuevo,extensions.crypt(clave,extensions.gen_salt('bf',10)));
 return nuevo;
end $$;
revoke all on function public.registrar_usuario_por_perfil(text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.registrar_usuario_por_perfil(text,text,text,text,text,text) to anon,authenticated;