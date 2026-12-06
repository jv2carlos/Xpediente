lock table public.datos,xped_acceso.certificaciones in access exclusive mode;
alter table public.datos rename column nro_solicitud_ccp to nro_solicitud_ccp_anterior;
alter table public.datos add column nro_solicitud_ccp text, add column fecha_solicitud_ccp date;
update public.datos set nro_solicitud_ccp=nro_solicitud_ccp_anterior::text where nro_solicitud_ccp_anterior is not null;
update public.datos d set nro_solicitud_ccp=c.informe,fecha_solicitud_ccp=c.fecha from xped_acceso.certificaciones c where c.expediente=d.id;
do $$ begin
 if exists(select from xped_acceso.certificaciones c left join public.datos d on d.id=c.expediente where d.id is null or (d.nro_solicitud_ccp,d.fecha_solicitud_ccp) is distinct from (c.informe,c.fecha)) then raise exception 'Traslado incompleto'; end if;
end $$;
CREATE OR REPLACE FUNCTION public.certificacion_expediente(token text, registro integer, ficha jsonb DEFAULT NULL::jsonb, revision integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p record; d public.datos%rowtype; c xped_acceso.certificaciones%rowtype; solicitud_nueva boolean;
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 select x.* into strict d from public.datos x join public.usuarios u on u.id=p.perfil
 join public.entidad e on e.ruc=p.entidad where x.id=registro and x.creador_id=p.perfil and x.entidad_ruc=p.entidad
 and upper(trim(x.ini))=upper(trim(u.iniciales)) and upper(trim(x.sigla))=upper(trim(e.siglas)) for update of x;
 select * into c from xped_acceso.certificaciones where expediente=registro;
 if ficha is not null then
   if c.version is distinct from revision then raise exception 'La solicitud cambió. Vuelva a abrirla.' using errcode='40001'; end if;
   if exists(select from unnest(array['informe','nomenclatura','fecha','destino','solicitante']) k where nullif(trim(ficha->>k),'') is null)
   then raise exception 'Complete los datos de la solicitud' using errcode='22023';end if;
   if exists(select from (values ('nomenclatura','nomenclatura'),('dependencia','destino'),('dependencia','solicitante')) as v(clase,campo)
     where not exists(select from xped_acceso.opciones_certificacion k where k.ruc=d.entidad_ruc and k.clase=v.clase and upper(k.nombre)=upper(trim(ficha->>v.campo)))) then
     raise exception 'Seleccione valores del catálogo de la entidad' using errcode='22023';
   end if;
   solicitud_nueva := c.expediente is null;
   insert into xped_acceso.certificaciones(expediente,nomenclatura,destino,solicitante,anio,monto)
   values(registro,trim(ficha->>'nomenclatura'),trim(ficha->>'destino'),trim(ficha->>'solicitante'),nullif(ficha->>'anio','')::integer,nullif(ficha->>'monto','')::numeric)
   on conflict(expediente) do update set nomenclatura=excluded.nomenclatura,destino=excluded.destino,solicitante=excluded.solicitante,anio=excluded.anio,monto=excluded.monto,version=certificaciones.version+1 returning * into c;
   update public.datos set nro_solicitud_ccp=trim(ficha->>'informe'), fecha_solicitud_ccp=(ficha->>'fecha')::date,
     etapa_seleccion=case when solicitud_nueva then 'CERTIFICACION' else etapa_seleccion end,
     fecha_estado=case when solicitud_nueva then (statement_timestamp() at time zone 'America/Lima')::date else fecha_estado end,
     version_ficha=version_ficha+1 where id=d.id returning * into strict d;
 end if;
 return jsonb_build_object('solicitud',case when c.expediente is not null then to_jsonb(c)||jsonb_build_object('informe',d.nro_solicitud_ccp,'fecha',d.fecha_solicitud_ccp) end,'informe_previo',d.nro_solicitud_ccp,'fecha_previa',d.fecha_solicitud_ccp,'hoy',(now() at time zone 'America/Lima')::date,
 'ruc',d.entidad_ruc,'etapa_seleccion',d.etapa_seleccion,'fecha_estado',d.fecha_estado,'version_ficha',d.version_ficha,
 'entidades_catalogo',(select jsonb_agg(jsonb_build_object('ruc',e.ruc,'nombre',e.nombre_entidad) order by e.nombre_entidad) from public.entidad e where e.ruc=p.entidad or p.gestion_entidades),
 'nomenclaturas',array(select nombre from xped_acceso.opciones_certificacion where ruc=d.entidad_ruc and clase='nomenclatura' order by nombre),
 'dependencias',array(select nombre from xped_acceso.opciones_certificacion where ruc=d.entidad_ruc and clase='dependencia' order by nombre));
end $function$
;
alter table public.datos drop column nro_solicitud_ccp_anterior;
alter table xped_acceso.certificaciones drop column informe, drop column fecha;
notify pgrst,'reload schema';