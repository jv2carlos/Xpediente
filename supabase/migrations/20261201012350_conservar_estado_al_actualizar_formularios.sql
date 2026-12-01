CREATE OR REPLACE FUNCTION public.guardar_procedimiento(token text, ficha jsonb, registro integer, version_leida integer, solicitud uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p record; d public.datos%rowtype; resultado integer; inicial text; anterior public.datos%rowtype; catalogos jsonb;
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 select iniciales into strict inicial from public.usuarios where id=p.perfil;
 select * into d from jsonb_populate_record(null::public.datos,ficha);
 if registro is null then
   if solicitud is null then raise invalid_parameter_value;end if;
   perform pg_advisory_xact_lock(hashtextextended(solicitud::text,0));
   select id into resultado from public.datos where solicitud_alta=solicitud and creador_id=p.perfil and entidad_ruc=p.entidad;
   if found then return resultado;end if;
 else
   select * into strict anterior from public.datos where id=registro and creador_id=p.perfil and entidad_ruc=p.entidad and version_ficha=version_leida for update;
 end if;
 if exists(select from unnest(array[d.tipo_procedimiento::text,d.objeto_contractual::text,d.fuente_f::text,d.nomenclatura::text,d.convocatoria::text,d.cuantia::text,d.denominacion::text,d.nro_rq::text,d.plazo_entrega::text,d.fecha_recepcion::text,d.meta::text,d.nro_ref_pac::text,d.req_prog_pac::text]) valor where nullif(trim(valor),'') is null)
 then raise exception 'Complete todos los campos' using errcode='22023';end if;
 if d.cuantia<0 or d.cuantia::text in ('NaN','Infinity','-Infinity') or d.cuantia<>round(d.cuantia,2) then raise invalid_parameter_value;end if;
 catalogos:=xped_acceso.catalogos_ficha(p.entidad);
 if (d.tipo_procedimiento is distinct from anterior.tipo_procedimiento and not ((catalogos->'tipos') ? d.tipo_procedimiento))
 or (d.objeto_contractual is distinct from anterior.objeto_contractual and not ((catalogos->'objetos') ? d.objeto_contractual))
 or (d.fuente_f is distinct from anterior.fuente_f and not ((catalogos->'fuentes') ? d.fuente_f))
 or (d.nomenclatura is distinct from anterior.nomenclatura and not ((catalogos->'nomenclaturas') ? d.nomenclatura))
 or (d.convocatoria is distinct from anterior.convocatoria and not ((catalogos->'convocatorias') ? d.convocatoria))
 or (d.req_prog_pac is distinct from anterior.req_prog_pac and not ((catalogos->'pac') ? d.req_prog_pac)) then raise exception 'Opción fuera del catálogo' using errcode='22023';end if;
 if registro is null or d.tipo_procedimiento is distinct from anterior.tipo_procedimiento or anterior.nro_procedimiento is null then
   update public.tipo_procedimientos t
   set nroproceso=greatest(t.nroproceso,coalesce((
     select max(x.nro_procedimiento)+1 from public.datos x where x.entidad_ruc=p.entidad and
       (upper(trim(x.tipo_procedimiento)) in (upper(t.tipo_procedimiento),upper(t.tipo_procedimiento_abr))
        or upper(trim(x.tipo_procedimiento_abr))=upper(t.tipo_procedimiento_abr))),0))+1
   where t.ruc=p.entidad and t.tipo_procedimiento=d.tipo_procedimiento
   returning t.nroproceso-1,t.tipo_procedimiento_abr into strict d.nro_procedimiento,d.tipo_procedimiento_abr;
 else
   d.nro_procedimiento:=anterior.nro_procedimiento;
   d.tipo_procedimiento_abr:=anterior.tipo_procedimiento_abr;
 end if;
 if registro is null then
 if solicitud is null then raise exception 'Falta solicitud'; end if;
 insert into public.datos(creador_id,entidad_ruc,nombre_usuario,ini,solicitud_alta,tipo_procedimiento,tipo_procedimiento_abr,nro_procedimiento,objeto_contractual,fuente_f,nomenclatura,convocatoria,cuantia,denominacion,nro_rq,plazo_entrega,fecha_recepcion,meta,nro_ref_pac,req_prog_pac,etapa_seleccion,fecha_estado)
 values(p.perfil,p.entidad,p.nombre,inicial,solicitud,d.tipo_procedimiento,d.tipo_procedimiento_abr,d.nro_procedimiento,d.objeto_contractual,d.fuente_f,d.nomenclatura,d.convocatoria,d.cuantia,d.denominacion,d.nro_rq,d.plazo_entrega,d.fecha_recepcion,d.meta,d.nro_ref_pac,d.req_prog_pac,'REGISTRADO',(statement_timestamp() at time zone 'America/Lima')::date)
 on conflict(solicitud_alta) do nothing returning id into resultado;
 if resultado is null then select id into strict resultado from public.datos where solicitud_alta=solicitud and creador_id=p.perfil and entidad_ruc=p.entidad; end if;
 else
 update public.datos set tipo_procedimiento=d.tipo_procedimiento,tipo_procedimiento_abr=d.tipo_procedimiento_abr,nro_procedimiento=d.nro_procedimiento,objeto_contractual=d.objeto_contractual,fuente_f=d.fuente_f,nomenclatura=d.nomenclatura,convocatoria=d.convocatoria,cuantia=d.cuantia,denominacion=d.denominacion,nro_rq=d.nro_rq,plazo_entrega=d.plazo_entrega,fecha_recepcion=d.fecha_recepcion,meta=d.meta,nro_ref_pac=d.nro_ref_pac,req_prog_pac=d.req_prog_pac,version_ficha=version_ficha+1
 where id=registro and creador_id=p.perfil and entidad_ruc=p.entidad and version_ficha=version_leida returning id into resultado;
 if resultado is null then raise exception 'Registro no disponible o modificado'; end if;
 end if;
 return resultado;
end $function$
;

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
     where not exists(select from xped_acceso.catalogo_certificacion k where k.ruc=d.entidad_ruc and k.clase=v.clase and upper(k.nombre)=upper(trim(ficha->>v.campo)))) then
     raise exception 'Seleccione valores del catálogo de la entidad' using errcode='22023';
   end if;
   solicitud_nueva := c.expediente is null;
   insert into xped_acceso.certificaciones(expediente,informe,nomenclatura,fecha,destino,solicitante,anio,monto)
   values(registro,trim(ficha->>'informe'),trim(ficha->>'nomenclatura'),(ficha->>'fecha')::date,trim(ficha->>'destino'),trim(ficha->>'solicitante'),nullif(ficha->>'anio','')::integer,nullif(ficha->>'monto','')::numeric)
   on conflict(expediente) do update set informe=excluded.informe,nomenclatura=excluded.nomenclatura,fecha=excluded.fecha,destino=excluded.destino,solicitante=excluded.solicitante,anio=excluded.anio,monto=excluded.monto,version=certificaciones.version+1 returning * into c;
   if solicitud_nueva then
     update public.datos set etapa_seleccion='CERTIFICACION', fecha_estado=(statement_timestamp() at time zone 'America/Lima')::date, version_ficha=version_ficha+1 where id=d.id returning * into strict d;
   end if;
 end if;
 return jsonb_build_object('solicitud',case when c.expediente is not null then to_jsonb(c) end,'informe_previo',d.nro_solicitud_ccp,'hoy',(now() at time zone 'America/Lima')::date,
 'ruc',d.entidad_ruc,'etapa_seleccion',d.etapa_seleccion,'fecha_estado',d.fecha_estado,'version_ficha',d.version_ficha,
 'entidades_catalogo',(select jsonb_agg(jsonb_build_object('ruc',e.ruc,'nombre',e.nombre_entidad) order by e.nombre_entidad) from public.entidad e where e.ruc=p.entidad or p.gestion_entidades),
 'nomenclaturas',array(select nombre from xped_acceso.catalogo_certificacion where ruc=d.entidad_ruc and clase='nomenclatura' order by nombre),
 'dependencias',array(select nombre from xped_acceso.catalogo_certificacion where ruc=d.entidad_ruc and clase='dependencia' order by nombre));
end $function$
;
