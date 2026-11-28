create function xped_acceso.validar_alta_entidad(token text) returns void
language plpgsql stable set search_path='' as $$
begin
 if not exists(select from public.consultar_sesion_directorio(token) s
 where s.perfil=59 and s.gestion_entidades is true) then
   raise insufficient_privilege;
 end if;
end $$;
create function public.listar_entidades_para_alta(token text)
returns table(ruc text,nombre_entidad text,siglas text)
language plpgsql stable security definer set search_path='' as $$
begin
 perform xped_acceso.validar_alta_entidad(token);
 return query select e.ruc::text,e.nombre_entidad::text,e.siglas::text from public.entidad e order by e.nombre_entidad,e.ruc;
end $$;
create function public.registrar_entidad_por_perfil(token text, identificador text, nombre text, abreviatura text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare resultado jsonb;
begin
 perform xped_acceso.validar_alta_entidad(token);
 if identificador is null or identificador !~ '^[0-9]{11}$' or coalesce(trim(nombre),'')='' or coalesce(trim(abreviatura),'')='' then
 raise exception 'Complete los datos de la entidad' using errcode='22023';
 end if;
 insert into public.entidad as e(ruc,nombre_entidad,siglas) values(identificador,trim(nombre),trim(abreviatura))
 returning jsonb_build_object('ruc',e.ruc,'nombre_entidad',e.nombre_entidad,'siglas',e.siglas) into resultado;
 return resultado;
end $$;
revoke all on function xped_acceso.validar_alta_entidad(text),public.listar_entidades_para_alta(text),public.registrar_entidad_por_perfil(text,text,text,text) from public,anon,authenticated;
grant execute on function public.listar_entidades_para_alta(text),public.registrar_entidad_por_perfil(text,text,text,text) to anon,authenticated;