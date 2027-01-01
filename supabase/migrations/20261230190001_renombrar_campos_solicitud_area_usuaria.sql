ALTER TABLE public.datos RENAME COLUMN nro_docum_comite_au TO nro_docum_solic_au;
ALTER TABLE public.datos RENAME COLUMN fecha_docum_comite_au TO fecha_docum_solic_au;
CREATE OR REPLACE FUNCTION public.evaluadores_expediente(token text, registro integer, bloque text DEFAULT NULL::text, ficha jsonb DEFAULT NULL::jsonb, revision integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p record; previa integer; estado_actualizado jsonb; guardado jsonb; miembros jsonb; tipo text; numero_asignado integer; codigo_doc text;
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 perform 1 from public.datos d join public.usuarios u on u.id=p.perfil join public.entidad e on e.ruc=p.entidad
 where d.id=registro and d.creador_id=p.perfil and d.entidad_ruc=p.entidad and upper(trim(d.ini))=upper(trim(u.iniciales)) and upper(trim(d.sigla))=upper(trim(e.siglas)) for update of d;
 if not found then raise insufficient_privilege; end if;
 if bloque='tipo' then
   tipo:=ficha->>'tipo';
   if tipo is null or tipo not in ('COMITÉ','OFICIAL DE COMPRAS','JURADO') then raise invalid_parameter_value; end if;
   if tipo in ('COMITÉ', 'OFICIAL DE COMPRAS') then
     return (select jsonb_build_object('tipo_evaluadores', d.tipo_evaluadores) from public.datos d where d.id=registro);
   end if;
   update public.datos set tipo_evaluadores=tipo where id=registro and tipo_evaluadores is distinct from tipo;
   return jsonb_build_object('tipo_evaluadores',tipo);
 end if;
 if ficha is not null then
  if bloque is null or bloque not in ('propuesta','comite') or jsonb_typeof(ficha)<>'object' then raise invalid_parameter_value; end if;
  if bloque='comite' and (exists(select from unnest(array['area','referencia','fecha']) k where nullif(trim(ficha->>k),'') is null)
    or nullif(trim(ficha->'_catalogo'->>'nomenclatura_comite'),'') is null) then
    raise exception 'Complete la nomenclatura, el área usuaria, la referencia y la fecha del documento.' using errcode='22023';
  end if;
  if bloque='propuesta' then
   if exists(select from unnest(array['referencia','fecha']) k where nullif(trim(ficha->>k),'') is null)
      or exists(select from unnest(array['nomenclatura_dec','destino','solicitante']) k where nullif(ficha->'_catalogo'->>k,'') is null)
      or exists(select from generate_series(0,5) i where nullif(trim(ficha->>('integrante_'||i)),'') is null
       or coalesce(ficha->>('dni_'||i),'') !~ '^[0-9]{8}$' or nullif(trim(ficha->>('dependencia_'||i)),'') is null)
   then raise exception 'Complete los seis integrantes de la propuesta DEC.' using errcode='22023'; end if;
  end if;
  select version into previa from xped_acceso.evaluadores_expediente where expediente=registro and seccion=bloque;
  if previa is distinct from revision then raise serialization_failure; end if;
  codigo_doc:=case bloque when 'propuesta' then 'Solic_Comite' when 'comite' then 'Solic_AU' end;
  numero_asignado:=xped_acceso.reservar_numero_documento(registro,codigo_doc);
  ficha:=jsonb_set(ficha,'{oficio}',to_jsonb(numero_asignado::text));
  if bloque='propuesta' then perform xped_acceso.reservar_numero_documento(registro,'Conform_Comite'); end if;
  insert into xped_acceso.evaluadores_expediente as v(expediente,seccion,contenido) values(registro,bloque,ficha)
  on conflict(expediente,seccion) do update set contenido=excluded.contenido,version=v.version+1 returning contenido into guardado;
  if bloque='propuesta' then
    update public.datos set nomenclatura=case when guardado ? 'conformacion' then guardado->>'conformacion' when ficha ? 'conformacion' and nomenclatura is distinct from nomenclatura_procedimiento then null else nomenclatura end,
      fecha_solic_eval_dec=(guardado->>'fecha')::date,
      nro_solic_eval_dec=(guardado->>'oficio')::integer,
      presidente_titular_dec=guardado->>'integrante_0',
      dni_1=guardado->>'dni_0',
      dependencia_titular_dec=guardado->>'dependencia_0',
      presidente_suplente_dec=guardado->>'integrante_1',
      dni_2=guardado->>'dni_1',
      dependencia_suplente_dec=guardado->>'dependencia_1',
      primer_miembro_titular=guardado->>'integrante_2',
      dni_3=guardado->>'dni_2',
      dependencia_primer_miembro_titular=guardado->>'dependencia_2',
      primer_miembro_suplente=guardado->>'integrante_3',
      dni_4=guardado->>'dni_3',
      dependencia_primer_miembro_suplente=guardado->>'dependencia_3',
      segundo_miembro_titular=guardado->>'integrante_4',
      dni_5=guardado->>'dni_4',
      dependencia_segundo_miembro_titular=guardado->>'dependencia_4',
      segundo_miembro_suplente=guardado->>'integrante_5',
      dni_6=guardado->>'dni_5',
      dependencia_segundo_miembro_suplente=guardado->>'dependencia_5' where id=registro;
  else
    update public.datos set nro_docum_solic_au=guardado->>'oficio', fecha_docum_solic_au=(guardado->>'fecha')::date where id=registro;
  end if;
  if previa is null then
   update public.datos set tipo_evaluadores='COMITÉ', etapa_seleccion=case when bloque='propuesta' then 'COMITE' else 'SOLIC-COMITE-AU' end, fecha_estado=(statement_timestamp() at time zone 'America/Lima')::date, version_ficha=version_ficha+1 where id=registro
   returning jsonb_build_object('etapa_seleccion',etapa_seleccion,'fecha_estado',fecha_estado,'version_ficha',version_ficha) into estado_actualizado;
  end if;
 end if;
 select jsonb_build_object(
   'oficio',coalesce(d.nro_solic_eval_dec::text,(select contenido->>'oficio' from xped_acceso.evaluadores_expediente where expediente=registro and seccion='propuesta')),
   'fecha',coalesce(to_char(d.fecha_solic_eval_dec,'YYYY-MM-DD'),(select contenido->>'fecha' from xped_acceso.evaluadores_expediente where expediente=registro and seccion='propuesta')),
   'integrante_0',d.presidente_titular_dec,
   'dni_0',d.dni_1,
   'dependencia_0',d.dependencia_titular_dec,
   'integrante_1',d.presidente_suplente_dec,
   'dni_1',d.dni_2,
   'dependencia_1',d.dependencia_suplente_dec,
   'integrante_2',d.primer_miembro_titular,
   'dni_2',d.dni_3,
   'dependencia_2',d.dependencia_primer_miembro_titular,
   'integrante_3',d.primer_miembro_suplente,
   'dni_3',d.dni_4,
   'dependencia_3',d.dependencia_primer_miembro_suplente,
   'integrante_4',d.segundo_miembro_titular,
   'dni_4',d.dni_5,
   'dependencia_4',d.dependencia_segundo_miembro_titular,
   'integrante_5',d.segundo_miembro_suplente,
   'dni_5',d.dni_6,
   'dependencia_5',d.dependencia_segundo_miembro_suplente) into miembros from public.datos d where id=registro;
 return jsonb_build_object('miembros',miembros) || coalesce((select jsonb_object_agg(seccion,jsonb_build_object('ficha',case when seccion='propuesta' then contenido||miembros else contenido || jsonb_strip_nulls((select jsonb_build_object('oficio',d.nro_docum_solic_au,'fecha',d.fecha_docum_solic_au) from public.datos d where d.id=registro)) end,'version',version)) from xped_acceso.evaluadores_expediente where expediente=registro),'{}'::jsonb) || case when estado_actualizado is null then '{}'::jsonb else jsonb_build_object('expediente',estado_actualizado) end
   || case when numero_asignado is null then '{}'::jsonb else jsonb_build_object('numero_documento',numero_asignado::text) end;
end $function$
;
CREATE OR REPLACE FUNCTION public.deshacer_evaluador(token text, registro integer, revision jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  p record;
  d public.datos%rowtype;
  actual jsonb;
begin
  select * into strict p from public.consultar_sesion_directorio(token);
  select x.* into strict d from public.datos x
    join public.usuarios u on u.id=p.perfil
    join public.entidad e on e.ruc=p.entidad
    where x.id=registro and x.creador_id=p.perfil and x.entidad_ruc=p.entidad
      and upper(trim(x.ini))=upper(trim(u.iniciales))
      and upper(trim(x.sigla))=upper(trim(e.siglas)) for update of x;

  select jsonb_build_object('version',d.version_ficha,'tipo',d.tipo_evaluadores,
    'oficial',d.version_solic_oficial,'secciones',jsonb_object_agg(seccion,version))
    into actual from xped_acceso.evaluadores_expediente where expediente=registro;
  if revision is null then return actual; end if;
  if revision is distinct from actual then raise serialization_failure; end if;

  delete from xped_acceso.evaluadores_expediente where expediente=registro;
  update public.datos set
    tipo_evaluadores=null,
    nro_solic_eval_dec=null,
    fecha_solic_eval_dec=null,
    presidente_titular_dec=null,
    dni_1=null,
    dependencia_titular_dec=null,
    presidente_suplente_dec=null,
    dni_2=null,
    dependencia_suplente_dec=null,
    primer_miembro_titular=null,
    dni_3=null,
    dependencia_primer_miembro_titular=null,
    primer_miembro_suplente=null,
    dni_4=null,
    dependencia_primer_miembro_suplente=null,
    segundo_miembro_titular=null,
    dni_5=null,
    dependencia_segundo_miembro_titular=null,
    segundo_miembro_suplente=null,
    dni_6=null,
    dependencia_segundo_miembro_suplente=null,
    nro_docum_solic_au=null,
    fecha_docum_solic_au=null,
    nro_designacion=null,
    documento_designacion=null,
    fecha_designacion=null,
    oficial_propuesto_dependencia_id=null,
    fecha_solic_oficial=null,
    nomenclatura_oficial_id=null,
    destino_oficial_id=null,
    solicitante_oficial_id=null,
    version_solic_oficial=null,
    nomenclatura=case when nomenclatura is distinct from nomenclatura_procedimiento then null else nomenclatura end,
    version_ficha=version_ficha+1
    where id=registro returning version_ficha into d.version_ficha;
  return jsonb_build_object('version_ficha',d.version_ficha);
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
 if nullif(btrim(origen."DerivadoA"),'') is not null then
   raise exception 'Este proceso ya se derivó. Revise el expediente %.', origen."DerivadoA" using errcode='XD001';
 end if;
 if exists(select 1 from public.datos where derivado_de_id=registro) then
   raise exception 'Este proceso ya se derivó. Revise el expediente de destino.' using errcode='XD001';
 end if;
 if upper(trim(origen.etapa_seleccion)) is distinct from 'DESIERTO' then raise exception 'Realice el Informe de Analisis de Desierto'; end if;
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
 insert into public.datos("DerivadoDe",derivado_de_id,"nombre_usuario","ini","nomenclatura","meta","nro_rq","fecha_recepcion","fuente_f","req_prog_pac","nro_ref_pac","plazo_entrega","tipo_procedimiento","tipo_procedimiento_abr","nro_procedimiento","objeto_contractual","convocatoria","denominacion","cuantia","fecha_ccp_aprobado","tipo_evaluadores","presidente_titular_dec","dependencia_titular_dec","presidente_suplente_dec","dependencia_suplente_dec","primer_miembro_titular","dependencia_primer_miembro_titular","primer_miembro_suplente","dependencia_primer_miembro_suplente","segundo_miembro_titular","dependencia_segundo_miembro_titular","segundo_miembro_suplente","dependencia_segundo_miembro_suplente","nro_designacion","documento_designacion","fecha_designacion","proc_seleccion_competitivo_si_no","clasificacion_segmentacion","objetivo_meta_poi_vinculado","area_usuaria_no_objecion","cuantia_punto_referencia","contratacion_basica_si_no","modalidad_pagos","nro_solicitud_expediente","nro_acta_1","ruc_destino","razon_social","monto_adjudicado_s","fecha_adjudicado","fecha_consentido","nro_documento_perfeccionado","fecha_contrato","etapa_seleccion","dni_2","dni_3","dni_4","dni_5","dni_6","nro_ccp_siaf","dni_1","creador_id","entidad_ruc","version_ficha","solicitud_alta","sigla","fecha_estado","nomenclatura_procedimiento_id","anio_expediente","nro_solicitud_ccp","fecha_solicitud_ccp","fecha_solic_eval_dec","nro_solic_eval_dec","nro_docum_solic_au","fecha_docum_solic_au","nomenclatura_procedimiento","fecha_solic_oficial","nomenclatura_oficial_id","destino_oficial_id","solicitante_oficial_id","version_solic_oficial","oficial_propuesto_dependencia_id","fecha_solicitud_expediente","ap_nomenclatura_id","ap_dependencia_id","fecha_aprobación_Anexo2","ClasificadorGasto","fecha_conformidad_bases","fecha_solicitud_no_objecion_au","fecha_derivacion_consentido","fecha_derivacion_contrato_publicado","fecha_generacion_informe_desierto")
 values(upper(trim(origen.tipo_procedimiento_abr))||'-'||lpad(origen.nro_procedimiento::text,greatest(3,length(origen.nro_procedimiento::text)),'0')||'-'||orden_origen::text,registro,copia."nombre_usuario",copia."ini",copia."nomenclatura",copia."meta",copia."nro_rq",copia."fecha_recepcion",copia."fuente_f",copia."req_prog_pac",copia."nro_ref_pac",copia."plazo_entrega",copia."tipo_procedimiento",copia."tipo_procedimiento_abr",copia."nro_procedimiento",copia."objeto_contractual",copia."convocatoria",copia."denominacion",copia."cuantia",copia."fecha_ccp_aprobado",copia."tipo_evaluadores",copia."presidente_titular_dec",copia."dependencia_titular_dec",copia."presidente_suplente_dec",copia."dependencia_suplente_dec",copia."primer_miembro_titular",copia."dependencia_primer_miembro_titular",copia."primer_miembro_suplente",copia."dependencia_primer_miembro_suplente",copia."segundo_miembro_titular",copia."dependencia_segundo_miembro_titular",copia."segundo_miembro_suplente",copia."dependencia_segundo_miembro_suplente",copia."nro_designacion",copia."documento_designacion",copia."fecha_designacion",copia."proc_seleccion_competitivo_si_no",copia."clasificacion_segmentacion",copia."objetivo_meta_poi_vinculado",copia."area_usuaria_no_objecion",copia."cuantia_punto_referencia",copia."contratacion_basica_si_no",copia."modalidad_pagos",copia."nro_solicitud_expediente",copia."nro_acta_1",copia."ruc_destino",copia."razon_social",copia."monto_adjudicado_s",copia."fecha_adjudicado",copia."fecha_consentido",copia."nro_documento_perfeccionado",copia."fecha_contrato",copia."etapa_seleccion",copia."dni_2",copia."dni_3",copia."dni_4",copia."dni_5",copia."dni_6",copia."nro_ccp_siaf",copia."dni_1",copia."creador_id",copia."entidad_ruc",copia."version_ficha",copia."solicitud_alta",copia."sigla",copia."fecha_estado",copia."nomenclatura_procedimiento_id",copia."anio_expediente",copia."nro_solicitud_ccp",copia."fecha_solicitud_ccp",copia."fecha_solic_eval_dec",copia."nro_solic_eval_dec",copia."nro_docum_solic_au",copia."fecha_docum_solic_au",copia."nomenclatura_procedimiento",copia."fecha_solic_oficial",copia."nomenclatura_oficial_id",copia."destino_oficial_id",copia."solicitante_oficial_id",copia."version_solic_oficial",copia."oficial_propuesto_dependencia_id",copia."fecha_solicitud_expediente",copia."ap_nomenclatura_id",copia."ap_dependencia_id",copia."fecha_aprobación_Anexo2",copia."ClasificadorGasto",copia."fecha_conformidad_bases",copia."fecha_solicitud_no_objecion_au",copia."fecha_derivacion_consentido",copia."fecha_derivacion_contrato_publicado",copia."fecha_generacion_informe_desierto") returning id into destino;
 insert into public."Certificaciones"(expediente_id,fila,nro_ccp_prevision,monto_asignado,fecha,meta,clasificador,f_financiamiento)
 select destino,fila,nro_ccp_prevision,monto_asignado,fecha,meta,clasificador,f_financiamiento from public."Certificaciones" where expediente_id=registro;
 update public.datos padre set "DerivadoA"=upper(trim(hijo.tipo_procedimiento_abr))||'-'||lpad(hijo.nro_procedimiento::text,greatest(3,length(hijo.nro_procedimiento::text)),'0')||'-'||c.orden::text
 from public.datos hijo join xped_acceso.convocatorias c on c.nombre=upper(trim(hijo.convocatoria))
 where padre.id=hijo.derivado_de_id and hijo.id=destino;
 return destino;
end $function$
;