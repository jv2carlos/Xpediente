CREATE OR REPLACE FUNCTION public.evaluadores_expediente(token text, registro integer, bloque text DEFAULT NULL::text, ficha jsonb DEFAULT NULL::jsonb, revision integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p record; previa integer; estado_actualizado jsonb;
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 perform 1 from public.datos d join public.usuarios u on u.id=p.perfil join public.entidad e on e.ruc=p.entidad
 where d.id=registro and d.creador_id=p.perfil and d.entidad_ruc=p.entidad and upper(trim(d.ini))=upper(trim(u.iniciales)) and upper(trim(d.sigla))=upper(trim(e.siglas)) for update of d;
 if not found then raise insufficient_privilege; end if;
 if ficha is not null then
  if bloque is null or bloque not in ('propuesta','comite') or jsonb_typeof(ficha)<>'object' or nullif(trim(ficha->>'oficio'),'') is null then raise invalid_parameter_value; end if;
  if bloque='comite' and (exists(select from unnest(array['area','referencia','fecha']) k where nullif(trim(ficha->>k),'') is null)
    or nullif(trim(ficha->'_catalogo'->>'nomenclatura_comite'),'') is null) then
    raise exception 'Complete la nomenclatura, el área usuaria, la referencia y la fecha del oficio.' using errcode='22023';
  end if;
  if bloque='propuesta' then
   if exists(select from unnest(array['referencia','fecha']) k where nullif(trim(ficha->>k),'') is null)
      or exists(select from unnest(array['nomenclatura_dec','destino','solicitante']) k where nullif(ficha->'_catalogo'->>k,'') is null)
      or exists(select from generate_series(0,5) i where nullif(trim(ficha->>('integrante_'||i)),'') is null
       or coalesce(ficha->>('dni_'||i),'') !~ '^[0-9]{8}$' or nullif(trim(ficha->>('dependencia_'||i)),'') is null)
   then raise exception 'Complete el oficio y los seis integrantes de la propuesta DEC.' using errcode='22023'; end if;
  end if;
  select version into previa from xped_acceso.evaluadores_expediente where expediente=registro and seccion=bloque;
  if previa is distinct from revision then raise serialization_failure; end if;
  insert into xped_acceso.evaluadores_expediente as v(expediente,seccion,contenido) values(registro,bloque,ficha)
  on conflict(expediente,seccion) do update set contenido=excluded.contenido,version=v.version+1;
  if bloque='comite' or (bloque='propuesta' and previa is null) then
   update public.datos set etapa_seleccion=case when bloque='propuesta' then 'COMITE' else 'SOLIC-COMITE-AU' end, fecha_estado=(statement_timestamp() at time zone 'America/Lima')::date, version_ficha=version_ficha+1 where id=registro
   returning jsonb_build_object('etapa_seleccion',etapa_seleccion,'fecha_estado',fecha_estado,'version_ficha',version_ficha) into estado_actualizado;
  end if;
 end if;
 return coalesce((select jsonb_object_agg(seccion,jsonb_build_object('ficha',contenido,'version',version)) from xped_acceso.evaluadores_expediente where expediente=registro),'{}'::jsonb) || case when estado_actualizado is null then '{}'::jsonb else jsonb_build_object('expediente',estado_actualizado) end;
end $function$
;
