alter table public.f_financ add constraint f_financ_codigo_unico unique(f_financiamiento);
alter table public."Certificaciones" add column f_financiamiento text not null default '09' references public.f_financ(f_financiamiento) on update cascade;
CREATE OR REPLACE FUNCTION public.solicitud_aprobacion_expediente(token text, registro integer, ficha jsonb DEFAULT NULL::jsonb, revision integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p record; d public.datos%rowtype; catalogos jsonb; clave text; elemento jsonb; nueva boolean; designacion_origen text; sufijo text;
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 select x.* into strict d from public.datos x join public.usuarios u on u.id=p.perfil join public.entidad e on e.ruc=p.entidad
 where x.id=registro and x.creador_id=p.perfil and x.entidad_ruc=p.entidad and upper(trim(x.ini))=upper(trim(u.iniciales)) and upper(trim(x.sigla))=upper(trim(e.siglas)) for update of x;
 -- Usar la numeración del documento de designación del expediente seleccionado.
 if d.nro_procedimiento is not null and d.anio_expediente is not null and d.tipo_procedimiento_abr is not null then
   if upper(trim(d.tipo_evaluadores))='OFICIAL DE COMPRAS' and d.version_solic_oficial is not null then
     sufijo:=d.sigla;
     designacion_origen:=concat_ws('-',case when length(d.nro_procedimiento::text)<3 then lpad(d.nro_procedimiento::text,3,'0') else d.nro_procedimiento::text end,
       d.anio_expediente,'OC',d.tipo_procedimiento_abr,sufijo);
   elsif upper(trim(d.tipo_evaluadores)) in ('COMITÉ','COMITE') then
     select coalesce(n.nomencl,nullif(trim(ev.contenido->>'conformacion'),''),
       (select nc.nomencl from public.nomenclatura nc where nc.ruc=d.entidad_ruc and nc.uso='COMITE' order by nc.nomencl,nc.id limit 1))
       into sufijo from xped_acceso.evaluadores_expediente ev
       left join public.nomenclatura n on n.id=ev.nomenclatura_conformacion_id and n.ruc=d.entidad_ruc and n.uso='COMITE'
       where ev.expediente=d.id and ev.seccion='propuesta';
     if sufijo is not null then
       sufijo:=regexp_replace(trim(regexp_replace(sufijo,'^([12][0-9]{3}[[:space:]]*-[[:space:]]*)+','')),'[[:space:]-]+','-','g');
       designacion_origen:=concat_ws('-',case when length(d.nro_procedimiento::text)<3 then lpad(d.nro_procedimiento::text,3,'0') else d.nro_procedimiento::text end,
         d.anio_expediente,d.tipo_procedimiento_abr,sufijo);
     end if;
   end if;
 end if;
 catalogos:=public.catalogos_aprobacion(token);
 if ficha is not null then
   if d.version_ficha is distinct from revision then raise serialization_failure;end if;
   if designacion_origen is not null then ficha:=jsonb_set(ficha,'{designacion}',to_jsonb(designacion_origen));end if;
   foreach clave in array array['clasificador_gasto','ccp','fecha_ccp','designacion','fecha_designacion','numero','competitivo','segmentacion','poi','no_objecion','referencia','clase','fecha','pagos','nomenclatura','dependencia'] loop
     if nullif(trim(ficha->>clave),'') is null then raise invalid_parameter_value;end if;
   end loop;
   foreach clave in array array['competitivo','poi','no_objecion','referencia','clase'] loop
     if lower(ficha->>clave) not in ('sí','no','si') then raise invalid_parameter_value;end if;
   end loop;
   foreach clave in array array['segmentacion','pagos','nomenclatura','dependencia'] loop
     select value into strict elemento from jsonb_array_elements(catalogos->clave) where value->>'id'=ficha->>clave;
     if clave in ('segmentacion','pagos') then ficha:=jsonb_set(ficha,array[clave],elemento->'nombre');end if;
   end loop;
   if ficha ? 'certificaciones' then
     if jsonb_typeof(ficha->'certificaciones') <> 'array' or jsonb_array_length(ficha->'certificaciones')=0 then raise invalid_parameter_value; end if;
     -- Los clientes anteriores no envían FuenteF. Conservar su código al actualizar.
     ficha:=jsonb_set(ficha,'{certificaciones}',(select jsonb_agg(case when v ? 'f_financiamiento' then v else v || jsonb_build_object('f_financiamiento',coalesce(c.f_financiamiento,'09')) end order by n)
       from jsonb_array_elements(ficha->'certificaciones') with ordinality a(v,n)
       left join public."Certificaciones" c on c.expediente_id=registro and c.fila=n));
     delete from public."Certificaciones" where expediente_id=registro;
     insert into public."Certificaciones"(expediente_id,fila,nro_ccp_prevision,monto_asignado,fecha,meta,clasificador,f_financiamiento)
       select registro,n,btrim(v->>'ccp'),(v->>'monto')::numeric,(v->>'fecha')::date,btrim(v->>'meta'),btrim(v->>'clasificador'),v->>'f_financiamiento'
       from jsonb_array_elements(ficha->'certificaciones') with ordinality as c(v,n);
     elemento:=ficha->'certificaciones'->0;
     ficha:=ficha || jsonb_build_object('ccp',elemento->>'ccp','fecha_ccp',elemento->>'fecha','clasificador_gasto',elemento->>'clasificador');
   else
     update public."Certificaciones" set nro_ccp_prevision=trim(ficha->>'ccp'),fecha=(ficha->>'fecha_ccp')::date,
       clasificador=trim(ficha->>'clasificador_gasto') where expediente_id=registro and fila=1;
   end if;
   nueva:=nullif(trim(d.nro_solicitud_expediente),'') is null and d.fecha_solicitud_expediente is null;
   update public.datos set
     "ClasificadorGasto"=trim(ficha->>'clasificador_gasto'),
     nro_ccp_siaf=trim(ficha->>'ccp'),
     fecha_ccp_aprobado=trim(ficha->>'fecha_ccp')::date,
     documento_designacion=upper(trim(ficha->>'designacion')),
     fecha_designacion=trim(ficha->>'fecha_designacion')::date,
     nro_solicitud_expediente=trim(ficha->>'numero'),
     proc_seleccion_competitivo_si_no=case when lower(ficha->>'competitivo')='no' then 'No' else 'Sí' end,
     clasificacion_segmentacion=trim(ficha->>'segmentacion'),
     objetivo_meta_poi_vinculado=case when lower(ficha->>'poi')='no' then 'No' else 'Sí' end,
     area_usuaria_no_objecion=case when lower(ficha->>'no_objecion')='no' then 'No' else 'Sí' end,
     cuantia_punto_referencia=case when lower(ficha->>'referencia')='no' then 'No' else 'Sí' end,
     contratacion_basica_si_no=case when lower(ficha->>'clase')='no' then 'No' else 'Sí' end,
     fecha_solicitud_expediente=trim(ficha->>'fecha')::date,
     modalidad_pagos=trim(ficha->>'pagos'),
     ap_nomenclatura_id=trim(ficha->>'nomenclatura')::integer,
     ap_dependencia_id=trim(ficha->>'dependencia')::bigint,
     etapa_seleccion=case when nueva then 'SOLIC-EXPEDIENTE' else etapa_seleccion end,
     fecha_estado=case when nueva then (now() at time zone 'America/Lima')::date else fecha_estado end,
     version_ficha=version_ficha+1 where id=registro returning * into d;
 end if;
 return jsonb_build_object('fuentes_financiamiento',(select coalesce(jsonb_agg(jsonb_build_object('codigo',f.f_financiamiento,'rubro',f.rubro) order by f.f_financiamiento),'[]'::jsonb) from public.f_financ f),'designacion_automatica',designacion_origen is not null,'certificaciones',(select coalesce(jsonb_agg(jsonb_build_object('ccp',c.nro_ccp_prevision,'monto',c.monto_asignado,'fecha',c.fecha,'meta',c.meta,'clasificador',c.clasificador,'f_financiamiento',c.f_financiamiento) order by c.fila),'[]'::jsonb) from public."Certificaciones" c where c.expediente_id=registro),'catalogos',catalogos,'clasificador_gasto',d."ClasificadorGasto",'version',d.version_ficha,'estado',d.etapa_seleccion,'fecha_estado',d.fecha_estado,
 'existe',nullif(trim(d.nro_solicitud_expediente),'') is not null or d.fecha_solicitud_expediente is not null,'valores',jsonb_build_object(
   'ccp',d.nro_ccp_siaf,
   'fecha_ccp',d.fecha_ccp_aprobado::date,
   'designacion',coalesce(designacion_origen,d.documento_designacion),
   'fecha_designacion',d.fecha_designacion::date,
   'numero',d.nro_solicitud_expediente,
   'competitivo',case lower(trim(d.proc_seleccion_competitivo_si_no)) when 'sí' then 'Sí' when 'si' then 'Sí' when 'no' then 'No' end,
   'segmentacion',(select value->>'id' from jsonb_array_elements(catalogos->'segmentacion') where value->>'nombre'=d.clasificacion_segmentacion limit 1),
   'poi',case lower(trim(d.objetivo_meta_poi_vinculado)) when 'sí' then 'Sí' when 'si' then 'Sí' when 'no' then 'No' end,
   'no_objecion',case lower(trim(d.area_usuaria_no_objecion)) when 'sí' then 'Sí' when 'si' then 'Sí' when 'no' then 'No' end,
   'referencia',case lower(trim(d.cuantia_punto_referencia)) when 'sí' then 'Sí' when 'si' then 'Sí' when 'no' then 'No' end,
   'clase',case lower(trim(d.contratacion_basica_si_no)) when 'sí' then 'si' when 'si' then 'si' when 'no' then 'no' end,
   'fecha',d.fecha_solicitud_expediente::date,
   'pagos',(select value->>'id' from jsonb_array_elements(catalogos->'pagos') where value->>'nombre'=d.modalidad_pagos limit 1),
   'nomenclatura',d.ap_nomenclatura_id,
   'dependencia',d.ap_dependencia_id));
end $function$
;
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
 return destino;
end $function$
;
