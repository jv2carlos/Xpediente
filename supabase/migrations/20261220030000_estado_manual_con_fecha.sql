create function public.actualizar_estado_manual(token text, registro integer, estado text, fecha date, version_leida integer)
returns void language plpgsql security definer set search_path='' as $$
declare p record;
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 if estado is null or estado not in ('CONSULTAS Y OBSERVACIONES','INTEGRACION','OFERTAS','BUENA PRO','CONSENTIR') or fecha is null then
   raise invalid_parameter_value;
 end if;
 update public.datos set etapa_seleccion=estado, fecha_estado=fecha, version_ficha=version_ficha+1
 where id=registro and creador_id=p.perfil and entidad_ruc=p.entidad and version_ficha=version_leida;
 if not found then raise exception 'El expediente cambió o no está disponible' using errcode='P0002'; end if;
end $$;
revoke all on function public.actualizar_estado_manual(text,integer,text,date,integer) from public;
grant execute on function public.actualizar_estado_manual(text,integer,text,date,integer) to anon,authenticated;
