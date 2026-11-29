alter table public.datos add column fecha_estado date;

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
   update public.tipo_procedimientos t set nroproceso=greatest(coalesce(t.nroproceso,1),
      coalesce((select max(x.nro_procedimiento)+1 from public.datos x where upper(trim(x.tipo_procedimiento)) in (upper(t.tipo_procedimiento),upper(t.tipo_procedimiento_abr)) or upper(trim(x.tipo_procedimiento_abr))=upper(t.tipo_procedimiento_abr)),1))+1
   where t.tipo_procedimiento=d.tipo_procedimiento returning t.nroproceso-1,t.tipo_procedimiento_abr into strict d.nro_procedimiento,d.tipo_procedimiento_abr;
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
 update public.datos set tipo_procedimiento=d.tipo_procedimiento,tipo_procedimiento_abr=d.tipo_procedimiento_abr,nro_procedimiento=d.nro_procedimiento,objeto_contractual=d.objeto_contractual,fuente_f=d.fuente_f,nomenclatura=d.nomenclatura,convocatoria=d.convocatoria,cuantia=d.cuantia,denominacion=d.denominacion,nro_rq=d.nro_rq,plazo_entrega=d.plazo_entrega,fecha_recepcion=d.fecha_recepcion,meta=d.meta,nro_ref_pac=d.nro_ref_pac,req_prog_pac=d.req_prog_pac,etapa_seleccion='REGISTRADO',fecha_estado=(statement_timestamp() at time zone 'America/Lima')::date,version_ficha=version_ficha+1
 where id=registro and creador_id=p.perfil and entidad_ruc=p.entidad and version_ficha=version_leida returning id into resultado;
 if resultado is null then raise exception 'Registro no disponible o modificado'; end if;
 end if;
 return resultado;
end $function$
;

CREATE OR REPLACE FUNCTION public.panel_procedimientos(token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p record; inicial_actual text; sigla_actual text;
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 select u.iniciales,e.siglas into strict inicial_actual,sigla_actual
 from public.usuarios u join public.entidad e on e.ruc=u.ruc
 where u.id=p.perfil and e.ruc=p.entidad;
 return jsonb_build_object('nombre',p.nombre,'entidad',sigla_actual,
 'iniciales',inicial_actual,
 'registros',(select coalesce(jsonb_agg(to_jsonb(f) order by f.id desc),'[]') from
 (select id,version_ficha,tipo_procedimiento,tipo_procedimiento_abr,nro_procedimiento,objeto_contractual,fuente_f,nomenclatura,convocatoria,cuantia,denominacion,nro_rq,plazo_entrega,fecha_recepcion,meta,nro_ref_pac,req_prog_pac,etapa_seleccion,fecha_estado from public.datos where creador_id=p.perfil and entidad_ruc=p.entidad
 and upper(btrim(ini))=upper(btrim(inicial_actual))
 and upper(btrim(sigla))=upper(btrim(sigla_actual))) f)) || xped_acceso.catalogos_ficha(p.entidad);
end $function$
;
