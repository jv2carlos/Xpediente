alter table public.datos
 add column fecha_solicitud_expediente date,
 add column ap_nomenclatura_id integer references public.nomenclatura(id),
 add column ap_dependencia_id bigint references public.dependencias(id);
create function public.solicitud_aprobacion_expediente(token text, registro integer, ficha jsonb default null, revision integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p record; d public.datos%rowtype; catalogos jsonb; clave text; elemento jsonb; nueva boolean;
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 select x.* into strict d from public.datos x join public.usuarios u on u.id=p.perfil join public.entidad e on e.ruc=p.entidad
 where x.id=registro and x.creador_id=p.perfil and x.entidad_ruc=p.entidad and upper(trim(x.ini))=upper(trim(u.iniciales)) and upper(trim(x.sigla))=upper(trim(e.siglas)) for update of x;
 catalogos:=public.catalogos_aprobacion(token);
 if ficha is not null then
   if d.version_ficha is distinct from revision then raise serialization_failure;end if;
   foreach clave in array array['ccp','fecha_ccp','designacion','fecha_designacion','numero','competitivo','segmentacion','poi','no_objecion','referencia','clase','fecha','pagos','nomenclatura','dependencia'] loop
     if nullif(trim(ficha->>clave),'') is null then raise invalid_parameter_value;end if;
   end loop;
   foreach clave in array array['competitivo','poi','no_objecion','referencia','clase'] loop
     if lower(ficha->>clave) not in ('sí','no','si') then raise invalid_parameter_value;end if;
   end loop;
   foreach clave in array array['segmentacion','pagos','nomenclatura','dependencia'] loop
     select value into strict elemento from jsonb_array_elements(catalogos->clave) where value->>'id'=ficha->>clave;
     if clave in ('segmentacion','pagos') then ficha:=jsonb_set(ficha,array[clave],elemento->'nombre');end if;
   end loop;
   if ficha->>'ccp' !~ '^[0-9]+$' then raise invalid_parameter_value;end if;
   nueva:=nullif(trim(d.nro_solicitud_expediente),'') is null and d.fecha_solicitud_expediente is null;
   update public.datos set
     nro_ccp_siaf=trim(ficha->>'ccp')::smallint,
     fecha_ccp_aprobado=trim(ficha->>'fecha_ccp')::date,
     documento_designacion=trim(ficha->>'designacion'),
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
 return jsonb_build_object('catalogos',catalogos,'version',d.version_ficha,'estado',d.etapa_seleccion,'fecha_estado',d.fecha_estado,
 'existe',nullif(trim(d.nro_solicitud_expediente),'') is not null or d.fecha_solicitud_expediente is not null,'valores',jsonb_build_object(
   'ccp',d.nro_ccp_siaf,
   'fecha_ccp',d.fecha_ccp_aprobado::date,
   'designacion',d.documento_designacion,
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
end $$;
revoke all on function public.solicitud_aprobacion_expediente(text,integer,jsonb,integer) from public;
grant execute on function public.solicitud_aprobacion_expediente(text,integer,jsonb,integer) to anon,authenticated;