alter table public.datos add column anio_expediente integer;
update public.datos set anio_expediente=extract(year from fecha_recepcion)::integer where fecha_recepcion is not null;
alter table public.datos alter column anio_expediente set default (extract(year from statement_timestamp() at time zone 'America/Lima')::integer);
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
 'iniciales',inicial_actual,'ruc',p.entidad,
 'registros',(select coalesce(jsonb_agg(to_jsonb(f) order by f.id desc),'[]') from
 (select id,version_ficha,anio_expediente,tipo_procedimiento,tipo_procedimiento_abr,nro_procedimiento,objeto_contractual,fuente_f,nomenclatura,convocatoria,cuantia,denominacion,nro_rq,plazo_entrega,fecha_recepcion,meta,nro_ref_pac,req_prog_pac,etapa_seleccion,fecha_estado from public.datos where creador_id=p.perfil and entidad_ruc=p.entidad
 and upper(btrim(ini))=upper(btrim(inicial_actual))
 and upper(btrim(sigla))=upper(btrim(sigla_actual))) f)) || xped_acceso.catalogos_ficha(p.entidad);
end $function$
;
