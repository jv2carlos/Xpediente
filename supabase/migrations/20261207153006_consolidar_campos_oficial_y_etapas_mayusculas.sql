lock table public.datos in access exclusive mode;
do $verificar$
begin
  if exists(select from public.datos where
    (nro_solic_oficial is not null and nro_solic_oficial is distinct from nro_solic_eval_dec::text)
    or (oficial_propuesto_nombre is not null and oficial_propuesto_nombre is distinct from presidente_titular_dec)
    or (oficial_propuesto_dni is not null and oficial_propuesto_dni is distinct from dni_1)) then
    raise exception 'Hay datos de Oficial de Compras pendientes de conciliar';
  end if;
end $verificar$;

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
   if coalesce(ficha->>'informe','') !~ '^[0-9]{1,100}$' or nullif(ficha->>'fecha','') is null then raise invalid_parameter_value;end if;
   select id into strict n from public.nomenclatura where ruc=p.entidad and areas='DEC' and uso='evaluadores_dec' and nomencl=ficha->>'nomenclatura';
   select id into strict dst from public.dependencias where ruc=p.entidad and nombre=ficha->>'destino';
   select id into strict src from public.dependencias where ruc=p.entidad and nombre=ficha->>'solicitante';
   if nullif(trim(ficha->>'oficial_nombre'),'') is null or length(trim(ficha->>'oficial_nombre'))>200 or coalesce(ficha->>'oficial_dni','') !~ '^[0-9]{8}$' then raise invalid_parameter_value;end if;
   select id into strict dep from public.dependencias where ruc=p.entidad and clase='dependencia' and nombre=ficha->>'oficial_dependencia';
   update public.datos set
   nro_solic_eval_dec=(ficha->>'informe')::integer,
   presidente_titular_dec=upper(trim(ficha->>'oficial_nombre')),
   dni_1=ficha->>'oficial_dni',
   dependencia_titular_dec=case when revision is null then 'DEC' else dependencia_titular_dec end,
   fecha_solic_eval_dec=case when revision is null then (ficha->>'fecha')::date else fecha_solic_eval_dec end,
   oficial_propuesto_dependencia_id=dep,fecha_solic_oficial=(ficha->>'fecha')::date,
   nomenclatura_oficial_id=n,destino_oficial_id=dst,solicitante_oficial_id=src,version_solic_oficial=coalesce(revision,0)+1,
   tipo_evaluadores=case when revision is null then 'OFICIAL DE COMPRAS' else tipo_evaluadores end,
   etapa_seleccion=case when revision is null then 'DESIGNACION_OFICIALCOMPRAS' else etapa_seleccion end,
   fecha_estado=case when revision is null then (now() at time zone 'America/Lima')::date else fecha_estado end,version_ficha=version_ficha+1
   where id=registro returning * into strict d;
 end if;
 return jsonb_build_object('solicitud',case when d.version_solic_oficial is not null then jsonb_build_object('oficial_nombre',d.presidente_titular_dec,'oficial_dni',d.dni_1,'oficial_dependencia',(select nombre from public.dependencias where id=d.oficial_propuesto_dependencia_id),'informe',d.nro_solic_eval_dec::text,'fecha',d.fecha_solic_oficial,'version',d.version_solic_oficial,'nomenclatura',(select nomencl from public.nomenclatura where id=d.nomenclatura_oficial_id),'destino',(select nombre from public.dependencias where id=d.destino_oficial_id),'solicitante',(select nombre from public.dependencias where id=d.solicitante_oficial_id)) end,
 'tipo_evaluadores',d.tipo_evaluadores,'hoy',(now() at time zone 'America/Lima')::date,'ruc',p.entidad,'etapa_seleccion',d.etapa_seleccion,'fecha_estado',d.fecha_estado,'version_ficha',d.version_ficha,
 'entidades_catalogo',(select jsonb_agg(jsonb_build_object('ruc',ruc,'nombre',nombre_entidad)) from public.entidad where ruc=p.entidad),
 'nomenclaturas',array(select nomencl from public.nomenclatura where ruc=p.entidad and areas='DEC' and uso='evaluadores_dec' order by nomencl),
 'dependencias',array(select nombre from public.dependencias where ruc=p.entidad and clase='dependencia' order by nombre));
end $function$;

alter table public.datos drop column nro_solic_oficial, drop column oficial_propuesto_nombre, drop column oficial_propuesto_dni;

create function xped_acceso.mayusculas_etapa_seleccion() returns trigger
language plpgsql set search_path='' as $$
begin
  new.etapa_seleccion := upper(new.etapa_seleccion);
  return new;
end $$;

create trigger mayusculas_etapa_seleccion before insert or update of etapa_seleccion on public.datos
for each row execute function xped_acceso.mayusculas_etapa_seleccion();

update public.datos set etapa_seleccion=upper(etapa_seleccion) where etapa_seleccion<>upper(etapa_seleccion);