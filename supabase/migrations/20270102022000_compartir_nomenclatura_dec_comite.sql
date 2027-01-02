-- La designación del comité comparte la nomenclatura de la DEC.
update public.nomenclatura set uso='DEC' where ruc='20172474501' and uso='COMITE';
CREATE OR REPLACE FUNCTION public.catalogos_aprobacion(token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  ruc_actual text;
begin
  select s.entidad into ruc_actual from public.consultar_sesion_directorio(token) s;
  if ruc_actual is null then raise insufficient_privilege; end if;
  return jsonb_build_object(
    'pagos',(select jsonb_agg(jsonb_build_object('id',id,'nombre',nombre) order by id) from public."ModalidadPago"),
    'segmentacion',(select jsonb_agg(jsonb_build_object('id',id,'nombre',nombre) order by id) from public."Segmentacion"),
    'dependencia',coalesce((select jsonb_agg(jsonb_build_object('id',id,'nombre',nombre) order by nombre,id)
      from public.dependencias where ruc=ruc_actual and clase='dependencia'),'[]'::jsonb),
    'nomenclatura',coalesce((select jsonb_agg(jsonb_build_object('id',id,'nombre',nomencl) order by nomencl,id)
      from public.nomenclatura where ruc=ruc_actual and uso='DEC'),'[]'::jsonb)
  );
end $function$
;

CREATE OR REPLACE FUNCTION public.gestionar_nomenclatura_conformacion(token text, entidad text, accion text, registro bigint, anterior text, valor text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p record; item public.nomenclatura%rowtype;
 nombre_nuevo text:=btrim(regexp_replace(upper(btrim(valor)),'^([12][0-9]{3}[[:space:]]*-[[:space:]]*)+',''));
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 if entidad is distinct from p.entidad then raise insufficient_privilege;end if;
 if accion is null or accion not in ('listar','crear','editar','eliminar') then raise invalid_parameter_value;end if;
 if accion in ('crear','editar') and (nullif(nombre_nuevo,'') is null or length(nombre_nuevo)>150) then raise invalid_parameter_value;end if;
 if accion in ('editar','eliminar') then
 select * into item from public.nomenclatura where uso='DEC' and ruc=entidad and id=registro for update;
 if not found or item.nomencl is distinct from anterior then raise serialization_failure;end if;
 end if;
 if accion='crear' then
 insert into public.nomenclatura(ruc,nomencl,areas,uso) values(entidad,nombre_nuevo,'DEC','DEC') returning * into item;
 elsif accion='editar' then
 update public.nomenclatura set nomencl=nombre_nuevo where id=item.id;
 elsif accion='eliminar' then
 delete from public.nomenclatura where id=item.id;
 end if;
 return jsonb_build_object('id',item.id,'filas',coalesce((select jsonb_agg(jsonb_build_object('id',n.id,'nombre',n.nomencl) order by n.nomencl) from public.nomenclatura n where n.ruc=entidad and n.uso='DEC'),'[]'::jsonb));
end $function$
;

CREATE OR REPLACE FUNCTION xped_acceso.normalizar_evaluador()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare campo text; valor text; entidad text; nombre text; anio text; dependencia_id bigint;
begin
 if coalesce(new.contenido->>'oficio','') !~ '^[0-9]+$' then raise exception 'Ingrese solo números en Oficio' using errcode='22023'; end if;
 select entidad_ruc into strict entidad from public.datos where id=new.expediente;
 for campo,valor in select key,value from jsonb_each_text(new.contenido - '_catalogo') loop
   new.contenido:=jsonb_set(new.contenido,array[campo],to_jsonb(upper(trim(valor))));
 end loop;
 anio:=to_char(statement_timestamp() at time zone 'America/Lima','YYYY');
 if tg_op='UPDATE' then anio:=coalesce(old.contenido->>'anio_nomenclatura',anio);end if;
 new.contenido:=new.contenido-'anio_nomenclatura'-'nomenclatura';
 new.nomenclatura_dec_id:=null;
 new.nomenclatura_conformacion_id:=null;
 new.contenido:=new.contenido-'conformacion';
 new.nomenclatura_comite_id:=null;
 if new.seccion='propuesta' then
   new.contenido:=jsonb_set(new.contenido,'{_catalogo}',coalesce((
     select jsonb_object_agg(key,value) from jsonb_each(coalesce(new.contenido->'_catalogo','{}'::jsonb))
     where key !~ '^dependencia_[0-5]$'
   ),'{}'::jsonb));
 end if;
 for campo,valor in select key,value from jsonb_each_text(coalesce(new.contenido->'_catalogo','{}')) loop
   if campo='nomenclatura_comite' and new.seccion='comite' then
     select n.id,n.nomencl into strict new.nomenclatura_comite_id,nombre from public.nomenclatura n where n.areas='DEC' and n.uso='DEC' and n.ruc=entidad and n.id=valor::bigint for key share;
     new.contenido:=new.contenido||jsonb_build_object('nomenclatura',nombre,'anio_nomenclatura',anio);
     continue;
   end if;
   if campo='nomenclatura_conformacion' and new.seccion='propuesta' then
     select n.id,n.nomencl into strict new.nomenclatura_conformacion_id,nombre from public.nomenclatura n where n.uso='DEC' and n.ruc=entidad and n.id=valor::bigint for key share;
     new.contenido:=new.contenido||jsonb_build_object('conformacion',nombre);
     continue;
   end if;
   if campo='nomenclatura_dec' and new.seccion='propuesta' then
     select n.id,n.nomencl into strict new.nomenclatura_dec_id,nombre from public.nomenclatura n where n.areas='DEC' and n.uso='DEC' and n.ruc=entidad and n.id=valor::bigint for key share;
     new.contenido:=new.contenido||jsonb_build_object('nomenclatura',nombre,'anio_nomenclatura',anio);
     continue;
   end if;
   if campo='nomenclatura' and new.seccion='propuesta' then raise invalid_parameter_value; end if;
   if campo not in ('nomenclatura','destino','solicitante','area') and campo !~ '^dependencia_[0-5]$' then raise invalid_parameter_value; end if;
   if campo='nomenclatura' then
     select upper(k.nomencl) into strict nombre from public.nomenclatura k where k.ruc=entidad and k.id=valor::bigint and k.uso='DEC' for key share;
   else
     select upper(k.nombre) into strict nombre from public.dependencias k where k.ruc=entidad and k.id=valor::bigint and k.clase='dependencia' for key share;
   end if;
   if campo='nomenclatura' then
    nombre:=anio||'-'||regexp_replace(nombre,'^[12][0-9]{3}[[:space:]]*-[[:space:]]*','');
    new.contenido:=jsonb_set(new.contenido,'{anio_nomenclatura}',to_jsonb(anio));
   end if;
   new.contenido:=jsonb_set(new.contenido,array[campo],to_jsonb(nombre));
 end loop;
 return new;
end $function$
;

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
     select coalesce(n.nomencl,nullif(trim(ev.contenido->>'conformacion'),'')) into sufijo from xped_acceso.evaluadores_expediente ev
       left join public.nomenclatura n on n.id=ev.nomenclatura_conformacion_id and n.ruc=d.entidad_ruc and n.uso='DEC'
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
