alter table public.datos
 add column nro_solic_oficial text,
 add column fecha_solic_oficial date,
 add column nomenclatura_oficial_id integer references public.nomenclatura(id),
 add column destino_oficial_id bigint references public.dependencias(id),
 add column solicitante_oficial_id bigint references public.dependencias(id),
 add column version_solic_oficial integer;
create function public.solicitud_oficial_expediente(token text, registro integer, ficha jsonb default null, revision integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p record; d public.datos%rowtype; n integer; dst bigint; src bigint;
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 select x.* into strict d from public.datos x join public.usuarios u on u.id=p.perfil join public.entidad e on e.ruc=p.entidad
 where x.id=registro and x.creador_id=p.perfil and x.entidad_ruc=p.entidad and upper(trim(x.ini))=upper(trim(u.iniciales)) and upper(trim(x.sigla))=upper(trim(e.siglas)) for update of x;
 if ficha is not null then
   if d.tipo_evaluadores is distinct from 'OFICIAL DE COMPRAS' or d.version_solic_oficial is distinct from revision then raise serialization_failure;end if;
   if coalesce(ficha->>'informe','') !~ '^[0-9]{1,100}$' or nullif(ficha->>'fecha','') is null then raise invalid_parameter_value;end if;
   select id into strict n from public.nomenclatura where ruc=p.entidad and uso='certificacion' and nomencl=ficha->>'nomenclatura';
   select id into strict dst from public.dependencias where ruc=p.entidad and nombre=ficha->>'destino';
   select id into strict src from public.dependencias where ruc=p.entidad and nombre=ficha->>'solicitante';
   update public.datos set nro_solic_oficial=ficha->>'informe',fecha_solic_oficial=(ficha->>'fecha')::date,
   nomenclatura_oficial_id=n,destino_oficial_id=dst,solicitante_oficial_id=src,version_solic_oficial=coalesce(revision,0)+1,
   etapa_seleccion=case when revision is null then 'OFICIAL DE COMPRAS' else etapa_seleccion end,
   fecha_estado=case when revision is null then (now() at time zone 'America/Lima')::date else fecha_estado end,version_ficha=version_ficha+1
   where id=registro returning * into strict d;
 end if;
 return jsonb_build_object('solicitud',case when d.version_solic_oficial is not null then jsonb_build_object('informe',d.nro_solic_oficial,'fecha',d.fecha_solic_oficial,'version',d.version_solic_oficial,'nomenclatura',(select nomencl from public.nomenclatura where id=d.nomenclatura_oficial_id),'destino',(select nombre from public.dependencias where id=d.destino_oficial_id),'solicitante',(select nombre from public.dependencias where id=d.solicitante_oficial_id)) end,
 'hoy',(now() at time zone 'America/Lima')::date,'ruc',p.entidad,'etapa_seleccion',d.etapa_seleccion,'fecha_estado',d.fecha_estado,'version_ficha',d.version_ficha,
 'entidades_catalogo',(select jsonb_agg(jsonb_build_object('ruc',ruc,'nombre',nombre_entidad)) from public.entidad where ruc=p.entidad),
 'nomenclaturas',array(select nomencl from public.nomenclatura where ruc=p.entidad and uso='certificacion' order by nomencl),
 'dependencias',array(select nombre from public.dependencias where ruc=p.entidad and clase='dependencia' order by nombre));
end $$;
revoke all on function public.solicitud_oficial_expediente(text,integer,jsonb,integer) from public;
grant execute on function public.solicitud_oficial_expediente(text,integer,jsonb,integer) to anon,authenticated;