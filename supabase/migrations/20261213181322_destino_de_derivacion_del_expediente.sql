alter table public.datos add column "DerivadoA" text;
update public.datos origen set "DerivadoA"=upper(trim(hijo.tipo_procedimiento_abr))||'-'||lpad(hijo.nro_procedimiento::text,greatest(3,length(hijo.nro_procedimiento::text)),'0')||'-'||c.orden::text
 from public.datos hijo join xped_acceso.convocatorias c on c.nombre=upper(trim(hijo.convocatoria))
 where origen.id=hijo.derivado_de_id;
CREATE OR REPLACE FUNCTION public.derivar_proceso_desierto(token text, registro integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare origen public.datos%rowtype; copia public.datos%rowtype; destino integer; abreviada text; orden_origen integer;
begin
 select d.* into origen from public.datos d
 join public.consultar_sesion_directorio(token) s on s.perfil=d.creador_id and s.entidad=d.entidad_ruc
 join public.usuarios u on u.id=s.perfil and upper(trim(u.iniciales))=upper(trim(d.ini))
 join public.entidad e on e.ruc=s.entidad and upper(trim(e.siglas))=upper(trim(d.sigla))
 where d.id=registro for update of d;
 if not found then raise insufficient_privilege; end if;
 select id into destino from public.datos where derivado_de_id=registro;
 if found then return destino; end if;
 if upper(trim(origen.etapa_seleccion)) is distinct from 'DESIERTO' then raise exception 'El expediente debe estar en estado DESIERTO.'; end if;
 select orden into strict orden_origen from xped_acceso.convocatorias where nombre=upper(trim(origen.convocatoria));
 copia:=origen;
 if upper(trim(origen.tipo_procedimiento_abr)) in ('LP','CP') then
   abreviada:=upper(trim(origen.tipo_procedimiento_abr))||'-ABR';
   update public.tipo_procedimientos t set nroproceso=greatest(1,t.nroproceso,
     (select max(x.nro_procedimiento)+1 from public.datos x where x.entidad_ruc=origen.entidad_ruc and
     (upper(trim(x.tipo_procedimiento_abr))=abreviada or upper(trim(x.tipo_procedimiento)) in (abreviada,upper(trim(t.tipo_procedimiento))))))+1
   where t.ruc=origen.entidad_ruc and upper(trim(t.tipo_procedimiento_abr))=abreviada
   returning t.tipo_procedimiento,t.tipo_procedimiento_abr,t.nroproceso-1 into copia.tipo_procedimiento,copia.tipo_procedimiento_abr,copia.nro_procedimiento;
   if not found then raise exception 'Falta el tipo de procedimiento % en esta entidad.',abreviada; end if;
   copia.convocatoria:='PRIMERA';
 else
   select siguiente.nombre into copia.convocatoria from xped_acceso.convocatorias c
   join xped_acceso.convocatorias siguiente on siguiente.orden=c.orden+1
   where c.nombre=upper(trim(origen.convocatoria));
   if not found then raise exception 'No hay una convocatoria siguiente en el catálogo.'; end if;
   if exists(select from public.datos d where d.entidad_ruc=origen.entidad_ruc and d.anio_expediente is not distinct from origen.anio_expediente
     and d.tipo_procedimiento_abr=origen.tipo_procedimiento_abr and d.nro_procedimiento=origen.nro_procedimiento
     and d.nomenclatura_procedimiento is not distinct from origen.nomenclatura_procedimiento and d.convocatoria=copia.convocatoria)
   then raise exception 'Ya existe un expediente con la convocatoria siguiente.'; end if;
 end if;
 copia.etapa_seleccion:='DERIVADO'; copia.fecha_estado:=(now() at time zone 'America/Lima')::date;
 copia.fecha_conformidad_bases:=null; copia.version_ficha:=1; copia.solicitud_alta:=gen_random_uuid();
 copia.fecha_generacion_informe_desierto:=null; copia.fecha_derivacion_consentido:=null; copia.fecha_derivacion_contrato_publicado:=null;
 insert into public.datos("DerivadoDe",derivado_de_id,"nombre_usuario","ini","nomenclatura","meta","nro_rq","fecha_recepcion","fuente_f","req_prog_pac","nro_ref_pac","plazo_entrega","tipo_procedimiento","tipo_procedimiento_abr","nro_procedimiento","objeto_contractual","convocatoria","denominacion","cuantia","fecha_ccp_aprobado","tipo_evaluadores","presidente_titular_dec","dependencia_titular_dec","presidente_suplente_dec","dependencia_suplente_dec","primer_miembro_titular","dependencia_primer_miembro_titular","primer_miembro_suplente","dependencia_primer_miembro_suplente","segundo_miembro_titular","dependencia_segundo_miembro_titular","segundo_miembro_suplente","dependencia_segundo_miembro_suplente","nro_designacion","documento_designacion","fecha_designacion","proc_seleccion_competitivo_si_no","clasificacion_segmentacion","objetivo_meta_poi_vinculado","area_usuaria_no_objecion","cuantia_punto_referencia","contratacion_basica_si_no","contratacion_avanzada_si_no","fecha_solicitud_indagacion","modalidad_pagos","formula_reajuste_si_no","nro_solicitud_expediente","aprobacion_Anexo02_fecha","nro_acta_1","acta_fecha_1","nro_acta_2","fecha_convocatoria","nro_acta_3","nro_solicitud_adjudicacion","nro_informe","ruc_destino","razon_social","monto_adjudicado_s","fecha_adjudicado","fecha_consentido","perfeccionar_contrato","documentos_perfeccionar_contrato","nro_documento_perfeccionado","fecha_contrato","publicado_a_siaf","fecha_actividades","etapa_seleccion","docum_au","responsable_au","dependencia_au","dni_2","dni_3","dni_4","dni_5","dni_6","fecha_sol_au","nro_ccp_siaf","dni_1","creador_id","entidad_ruc","version_ficha","solicitud_alta","sigla","fecha_estado","nomenclatura_procedimiento_id","anio_expediente","nro_solicitud_ccp","fecha_solicitud_ccp","fecha_solic_eval_dec","nro_solic_eval_dec","nro_docum_comite_au","fecha_docum_comite_au","nomenclatura_procedimiento","fecha_solic_oficial","nomenclatura_oficial_id","destino_oficial_id","solicitante_oficial_id","version_solic_oficial","oficial_propuesto_dependencia_id","fecha_solicitud_expediente","ap_nomenclatura_id","ap_dependencia_id","fecha_aprobación_Anexo2","ClasificadorGasto","fecha_conformidad_bases","fecha_solicitud_no_objecion_au","fecha_derivacion_consentido","fecha_derivacion_contrato_publicado","fecha_generacion_informe_desierto")
 values(upper(trim(origen.tipo_procedimiento_abr))||'-'||lpad(origen.nro_procedimiento::text,greatest(3,length(origen.nro_procedimiento::text)),'0')||'-'||orden_origen::text,registro,copia."nombre_usuario",copia."ini",copia."nomenclatura",copia."meta",copia."nro_rq",copia."fecha_recepcion",copia."fuente_f",copia."req_prog_pac",copia."nro_ref_pac",copia."plazo_entrega",copia."tipo_procedimiento",copia."tipo_procedimiento_abr",copia."nro_procedimiento",copia."objeto_contractual",copia."convocatoria",copia."denominacion",copia."cuantia",copia."fecha_ccp_aprobado",copia."tipo_evaluadores",copia."presidente_titular_dec",copia."dependencia_titular_dec",copia."presidente_suplente_dec",copia."dependencia_suplente_dec",copia."primer_miembro_titular",copia."dependencia_primer_miembro_titular",copia."primer_miembro_suplente",copia."dependencia_primer_miembro_suplente",copia."segundo_miembro_titular",copia."dependencia_segundo_miembro_titular",copia."segundo_miembro_suplente",copia."dependencia_segundo_miembro_suplente",copia."nro_designacion",copia."documento_designacion",copia."fecha_designacion",copia."proc_seleccion_competitivo_si_no",copia."clasificacion_segmentacion",copia."objetivo_meta_poi_vinculado",copia."area_usuaria_no_objecion",copia."cuantia_punto_referencia",copia."contratacion_basica_si_no",copia."contratacion_avanzada_si_no",copia."fecha_solicitud_indagacion",copia."modalidad_pagos",copia."formula_reajuste_si_no",copia."nro_solicitud_expediente",copia."aprobacion_Anexo02_fecha",copia."nro_acta_1",copia."acta_fecha_1",copia."nro_acta_2",copia."fecha_convocatoria",copia."nro_acta_3",copia."nro_solicitud_adjudicacion",copia."nro_informe",copia."ruc_destino",copia."razon_social",copia."monto_adjudicado_s",copia."fecha_adjudicado",copia."fecha_consentido",copia."perfeccionar_contrato",copia."documentos_perfeccionar_contrato",copia."nro_documento_perfeccionado",copia."fecha_contrato",copia."publicado_a_siaf",copia."fecha_actividades",copia."etapa_seleccion",copia."docum_au",copia."responsable_au",copia."dependencia_au",copia."dni_2",copia."dni_3",copia."dni_4",copia."dni_5",copia."dni_6",copia."fecha_sol_au",copia."nro_ccp_siaf",copia."dni_1",copia."creador_id",copia."entidad_ruc",copia."version_ficha",copia."solicitud_alta",copia."sigla",copia."fecha_estado",copia."nomenclatura_procedimiento_id",copia."anio_expediente",copia."nro_solicitud_ccp",copia."fecha_solicitud_ccp",copia."fecha_solic_eval_dec",copia."nro_solic_eval_dec",copia."nro_docum_comite_au",copia."fecha_docum_comite_au",copia."nomenclatura_procedimiento",copia."fecha_solic_oficial",copia."nomenclatura_oficial_id",copia."destino_oficial_id",copia."solicitante_oficial_id",copia."version_solic_oficial",copia."oficial_propuesto_dependencia_id",copia."fecha_solicitud_expediente",copia."ap_nomenclatura_id",copia."ap_dependencia_id",copia."fecha_aprobación_Anexo2",copia."ClasificadorGasto",copia."fecha_conformidad_bases",copia."fecha_solicitud_no_objecion_au",copia."fecha_derivacion_consentido",copia."fecha_derivacion_contrato_publicado",copia."fecha_generacion_informe_desierto") returning id into destino;
 insert into public."Certificaciones"(expediente_id,fila,nro_ccp_prevision,monto_asignado,fecha,meta,clasificador,f_financiamiento)
 select destino,fila,nro_ccp_prevision,monto_asignado,fecha,meta,clasificador,f_financiamiento from public."Certificaciones" where expediente_id=registro;
 update public.datos origen set "DerivadoA"=upper(trim(hijo.tipo_procedimiento_abr))||'-'||lpad(hijo.nro_procedimiento::text,greatest(3,length(hijo.nro_procedimiento::text)),'0')||'-'||c.orden::text
 from public.datos hijo join xped_acceso.convocatorias c on c.nombre=upper(trim(hijo.convocatoria))
 where origen.id=hijo.derivado_de_id and hijo.id=destino;
 return destino;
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
 'iniciales',inicial_actual,'ruc',p.entidad,
 'registros',(select coalesce(jsonb_agg(to_jsonb(f) order by f.id desc),'[]') from
 (select id,"DerivadoDe","DerivadoA",tipo_evaluadores,version_ficha,anio_expediente,tipo_procedimiento,tipo_procedimiento_abr,nro_procedimiento,objeto_contractual,fuente_f,nomenclatura_procedimiento as nomenclatura,convocatoria,cuantia,denominacion,nro_rq,plazo_entrega,fecha_recepcion,meta,nro_ref_pac,req_prog_pac,etapa_seleccion,fecha_estado from public.datos where creador_id=p.perfil and entidad_ruc=p.entidad
 and upper(btrim(ini))=upper(btrim(inicial_actual))
 and upper(btrim(sigla))=upper(btrim(sigla_actual))) f)) || xped_acceso.catalogos_ficha(p.entidad);
end $function$
;
