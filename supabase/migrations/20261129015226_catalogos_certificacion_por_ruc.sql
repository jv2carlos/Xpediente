create table xped_acceso.catalogo_certificacion (
 ruc text not null references public.entidad(ruc) on update cascade on delete cascade,
 clase text not null check(clase in ('nomenclatura','dependencia')),
 nombre text not null check(nombre=trim(nombre) and nombre<>'')
);
create unique index catalogo_certificacion_nombre on xped_acceso.catalogo_certificacion(ruc,clase,upper(nombre));
alter table xped_acceso.catalogo_certificacion enable row level security;
with heredados as (
 select e.ruc,n.nomencl,n.areas from public.nomenclatura n join public.entidad e
 on right(upper(trim(n.nomencl)),length(trim(e.siglas))+1)='-'||upper(trim(e.siglas))
 where (select count(*) from public.entidad otra where upper(trim(otra.siglas))=upper(trim(e.siglas)))=1
), semillas as (
 select ruc,'nomenclatura' as clase,nomencl as nombre from heredados union all
 select ruc,'dependencia',areas from heredados union all
 select entidad_ruc,'dependencia',dependencia_au from public.datos union all
 select d.entidad_ruc,v.clase,v.nombre from xped_acceso.certificaciones c join public.datos d on d.id=c.expediente
 cross join lateral (values ('nomenclatura',c.nomenclatura),('dependencia',c.destino),('dependencia',c.solicitante)) v(clase,nombre)
)
insert into xped_acceso.catalogo_certificacion select ruc,clase,trim(nombre) from semillas where ruc is not null and nullif(trim(nombre),'') is not null on conflict do nothing;

create function public.crear_opcion_certificacion(token text, entidad text, tipo text, valor text) returns text
language plpgsql security definer set search_path='' as $$
declare p record; resultado text;
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 if entidad is distinct from p.entidad and not p.gestion_entidades then raise insufficient_privilege; end if;
 if tipo not in ('nomenclatura','dependencia') or tipo is null or nullif(trim(valor),'') is null or length(trim(valor))>500 then raise invalid_parameter_value;end if;
 insert into xped_acceso.catalogo_certificacion(ruc,clase,nombre) values(entidad,tipo,upper(trim(valor))) on conflict do nothing;
 select nombre into strict resultado from xped_acceso.catalogo_certificacion where ruc=entidad and clase=tipo and upper(nombre)=upper(trim(valor));
 return resultado;
end $$;
revoke all on function public.crear_opcion_certificacion(text,text,text,text) from public;
grant execute on function public.crear_opcion_certificacion(text,text,text,text) to anon,authenticated;
CREATE OR REPLACE FUNCTION public.certificacion_expediente(token text, registro integer, ficha jsonb DEFAULT NULL::jsonb, revision integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p record; d public.datos%rowtype; c xped_acceso.certificaciones%rowtype;
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 select x.* into strict d from public.datos x join public.usuarios u on u.id=p.perfil
 join public.entidad e on e.ruc=p.entidad where x.id=registro and x.creador_id=p.perfil and x.entidad_ruc=p.entidad
 and upper(trim(x.ini))=upper(trim(u.iniciales)) and upper(trim(x.sigla))=upper(trim(e.siglas)) for update of x;
 select * into c from xped_acceso.certificaciones where expediente=registro;
 if ficha is not null then
   if c.version is distinct from revision then raise exception 'La solicitud cambió. Vuelva a abrirla.' using errcode='40001'; end if;
   if exists(select from unnest(array['informe','nomenclatura','fecha','destino','solicitante']) k where nullif(trim(ficha->>k),'') is null)
   then raise exception 'Complete los datos de la solicitud' using errcode='22023';end if;
   if exists(select from (values ('nomenclatura','nomenclatura'),('dependencia','destino'),('dependencia','solicitante')) as v(clase,campo)
     where not exists(select from xped_acceso.catalogo_certificacion k where k.ruc=d.entidad_ruc and k.clase=v.clase and upper(k.nombre)=upper(trim(ficha->>v.campo)))) then
     raise exception 'Seleccione valores del catálogo de la entidad' using errcode='22023';
   end if;
   insert into xped_acceso.certificaciones(expediente,informe,nomenclatura,fecha,destino,solicitante,anio,monto)
   values(registro,trim(ficha->>'informe'),trim(ficha->>'nomenclatura'),(ficha->>'fecha')::date,trim(ficha->>'destino'),trim(ficha->>'solicitante'),nullif(ficha->>'anio','')::integer,nullif(ficha->>'monto','')::numeric)
   on conflict(expediente) do update set informe=excluded.informe,nomenclatura=excluded.nomenclatura,fecha=excluded.fecha,destino=excluded.destino,solicitante=excluded.solicitante,anio=excluded.anio,monto=excluded.monto,version=certificaciones.version+1 returning * into c;
 end if;
 return jsonb_build_object('solicitud',case when c.expediente is not null then to_jsonb(c) end,'informe_previo',d.nro_solicitud_ccp,'hoy',(now() at time zone 'America/Lima')::date,
 'ruc',d.entidad_ruc,
 'entidades_catalogo',(select jsonb_agg(jsonb_build_object('ruc',e.ruc,'nombre',e.nombre_entidad) order by e.nombre_entidad) from public.entidad e where e.ruc=p.entidad or p.gestion_entidades),
 'nomenclaturas',array(select nombre from xped_acceso.catalogo_certificacion where ruc=d.entidad_ruc and clase='nomenclatura' order by nombre),
 'dependencias',array(select nombre from xped_acceso.catalogo_certificacion where ruc=d.entidad_ruc and clase='dependencia' order by nombre));
end $function$
;
