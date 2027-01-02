alter table public.datos add column if not exists oficial_nombre text, add column if not exists oficial_dni text;
update public.datos set oficial_nombre=presidente_titular_dec, oficial_dni=dni_1 where version_solic_oficial is not null and oficial_nombre is null;
CREATE OR REPLACE FUNCTION xped_acceso.numerar_datos_documento()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n integer;
begin
 if new.version_solic_oficial is not null and old.version_solic_oficial is null then
   perform xped_acceso.reservar_numero_documento(new.id,'Sol_OficialC');
   perform xped_acceso.reservar_numero_documento(new.id,'Desig_OC');

 end if;
 if new.nro_solicitud_ccp is distinct from old.nro_solicitud_ccp then
   select numero into n from xped_acceso.numeros_documento where expediente=new.id and documento='SOL-CERT';
   if n is not null then new.nro_solicitud_ccp:=n::text; end if;
 end if;
 if nullif(trim(old.nro_solicitud_expediente),'') is null and old.fecha_solicitud_expediente is null
    and new.fecha_solicitud_expediente is not null then
   new.nro_solicitud_expediente:=xped_acceso.reservar_numero_documento(new.id,'Sol_AprobExp')::text;
 elsif new.nro_solicitud_expediente is distinct from old.nro_solicitud_expediente then
   select numero into n from xped_acceso.numeros_documento where expediente=new.id and documento='Sol_AprobExp';
   if n is not null then new.nro_solicitud_expediente:=n::text; end if;
 end if;
 if old.fecha_generacion_informe_desierto is null and new.fecha_generacion_informe_desierto is not null then
   perform xped_acceso.reservar_numero_documento(new.id,'Inf_Desierto');
 end if;
 return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.solicitud_oficial_expediente(token text, registro integer, ficha jsonb DEFAULT NULL::jsonb, revision integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p record; d public.datos%rowtype; n integer; dst bigint; src bigint; dep bigint;
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 select x.* into strict d from public.datos x join public.usuarios u on u.id=p.perfil join public.entidad e on e.ruc=p.entidad
 where x.id=registro and x.creador_id=p.perfil and x.entidad_ruc=p.entidad and upper(trim(x.ini))=upper(trim(u.iniciales)) and upper(trim(x.sigla))=upper(trim(e.siglas)) for update of x;
 if ficha is not null then
   if d.version_solic_oficial is distinct from revision then raise serialization_failure;end if;
   if nullif(ficha->>'fecha','') is null then raise invalid_parameter_value;end if;
   select id into strict n from public.nomenclatura where ruc=p.entidad and areas='DEC' and uso in ('evaluadores_dec','evaluadores_AU') and nomencl=ficha->>'nomenclatura';
   select id into strict dst from public.dependencias where ruc=p.entidad and nombre=ficha->>'destino';
   select id into strict src from public.dependencias where ruc=p.entidad and nombre=ficha->>'solicitante';
   if nullif(trim(ficha->>'oficial_nombre'),'') is null or length(trim(ficha->>'oficial_nombre'))>200 or coalesce(ficha->>'oficial_dni','') !~ '^[0-9]{8}$' then raise invalid_parameter_value;end if;
   select id into strict dep from public.dependencias where ruc=p.entidad and clase='dependencia' and nombre=ficha->>'oficial_dependencia';
   update public.datos set
   oficial_nombre=upper(trim(ficha->>'oficial_nombre')),
   oficial_dni=ficha->>'oficial_dni',
   oficial_propuesto_dependencia_id=dep,fecha_solic_oficial=(ficha->>'fecha')::date,
   nomenclatura_oficial_id=n,destino_oficial_id=dst,solicitante_oficial_id=src,version_solic_oficial=coalesce(revision,0)+1,
   tipo_evaluadores=case when revision is null then 'OFICIAL DE COMPRAS' else tipo_evaluadores end,
   etapa_seleccion=case when revision is null then 'DESIGNACION_OFICIALCOMPRAS' else etapa_seleccion end,
   fecha_estado=case when revision is null then (now() at time zone 'America/Lima')::date else fecha_estado end,version_ficha=version_ficha+1
   where id=registro returning * into strict d;
 end if;
 return jsonb_build_object('solicitud',case when d.version_solic_oficial is not null then jsonb_build_object('oficial_nombre',d.oficial_nombre,'oficial_dni',d.oficial_dni,'oficial_dependencia',(select nombre from public.dependencias where id=d.oficial_propuesto_dependencia_id),'informe',coalesce((select numero::text from xped_acceso.numeros_documento where expediente=d.id and documento='Sol_OficialC'),d.nro_solic_eval_dec::text),'fecha',d.fecha_solic_oficial,'version',d.version_solic_oficial,'nomenclatura',(select nomencl from public.nomenclatura where id=d.nomenclatura_oficial_id),'destino',(select nombre from public.dependencias where id=d.destino_oficial_id),'solicitante',(select nombre from public.dependencias where id=d.solicitante_oficial_id)) end,
 'tipo_evaluadores',d.tipo_evaluadores,'hoy',(now() at time zone 'America/Lima')::date,'ruc',p.entidad,'etapa_seleccion',d.etapa_seleccion,'fecha_estado',d.fecha_estado,'version_ficha',d.version_ficha,
 'entidades_catalogo',(select jsonb_agg(jsonb_build_object('ruc',ruc,'nombre',nombre_entidad)) from public.entidad where ruc=p.entidad),
 'nomenclaturas',array(select nomencl from public.nomenclatura where ruc=p.entidad and areas='DEC' and uso in ('evaluadores_dec','evaluadores_AU') order by nomencl),
 'dependencias',array(select nombre from public.dependencias where ruc=p.entidad and clase='dependencia' order by nombre));
end $function$
;
