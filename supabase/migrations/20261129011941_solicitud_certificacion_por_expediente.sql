create table xped_acceso.certificaciones (
  expediente integer primary key references public.datos(id) on delete cascade,
  informe text not null, nomenclatura text not null, fecha date not null,
  destino text not null, solicitante text not null, anio integer check(anio between 1000 and 9999),
  monto numeric check(monto >= 0 and monto = round(monto,2)), version integer not null default 1
);
alter table xped_acceso.certificaciones enable row level security;

create function public.certificacion_expediente(token text, registro integer, ficha jsonb default null, revision integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p record; d public.datos%rowtype; c xped_acceso.certificaciones%rowtype; siglas_entidad text;
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 select x.* into strict d from public.datos x join public.usuarios u on u.id=p.perfil
 join public.entidad e on e.ruc=p.entidad where x.id=registro and x.creador_id=p.perfil and x.entidad_ruc=p.entidad
 and upper(trim(x.ini))=upper(trim(u.iniciales)) and upper(trim(x.sigla))=upper(trim(e.siglas)) for update of x;
 siglas_entidad:=upper(trim(d.sigla));
 select * into c from xped_acceso.certificaciones where expediente=registro;
 if ficha is not null then
   if c.version is distinct from revision then raise exception 'La solicitud cambió. Vuelva a abrirla.' using errcode='40001'; end if;
   if exists(select from unnest(array['informe','nomenclatura','fecha','destino','solicitante']) k where nullif(trim(ficha->>k),'') is null)
   then raise exception 'Complete los datos de la solicitud' using errcode='22023';end if;
   insert into xped_acceso.certificaciones(expediente,informe,nomenclatura,fecha,destino,solicitante,anio,monto)
   values(registro,trim(ficha->>'informe'),trim(ficha->>'nomenclatura'),(ficha->>'fecha')::date,trim(ficha->>'destino'),trim(ficha->>'solicitante'),nullif(ficha->>'anio','')::integer,nullif(ficha->>'monto','')::numeric)
   on conflict(expediente) do update set informe=excluded.informe,nomenclatura=excluded.nomenclatura,fecha=excluded.fecha,destino=excluded.destino,solicitante=excluded.solicitante,anio=excluded.anio,monto=excluded.monto,version=certificaciones.version+1 returning * into c;
 end if;
 return jsonb_build_object('solicitud',case when c.expediente is not null then to_jsonb(c) end,'informe_previo',d.nro_solicitud_ccp,'hoy',(now() at time zone 'America/Lima')::date,
 'nomenclaturas',array(select distinct n.nomencl from public.nomenclatura n where right(upper(trim(n.nomencl)),length(siglas_entidad)+1)='-'||siglas_entidad order by 1),
 'dependencias',array(select distinct valor from (
 select dependencia_au as valor from public.datos where entidad_ruc=p.entidad union all
 select s.destino from xped_acceso.certificaciones s join public.datos x on x.id=s.expediente where x.entidad_ruc=p.entidad union all
 select s.solicitante from xped_acceso.certificaciones s join public.datos x on x.id=s.expediente where x.entidad_ruc=p.entidad union all
 select n.areas from public.nomenclatura n where right(upper(trim(n.nomencl)),length(siglas_entidad)+1)='-'||siglas_entidad
 ) opciones where nullif(trim(valor),'') is not null order by 1));
end $$;
revoke all on function public.certificacion_expediente(text,integer,jsonb,integer) from public;
grant execute on function public.certificacion_expediente(text,integer,jsonb,integer) to anon,authenticated;
