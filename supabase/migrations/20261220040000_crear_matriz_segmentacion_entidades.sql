create table public.segmentacion (
 id bigint generated always as identity primary key,
 ruc_entidad text not null references public.entidad(ruc),
 expediente_id integer references public.datos(id) on delete set null,
 denominacion text not null,
 objeto text,
 tipo_procedimiento text,
 cuantia numeric(18,2),
 porcentaje numeric(8,4),
 tipo_cuantia text,
 nivel_riesgo text,
 matriz_segmentacion text,
 desierto text,
 promedio_postores text,
 disponibilidad text,
 tipo_interaccion text,
 version integer not null default 1,
 unique(ruc_entidad,expediente_id)
);
alter table public.segmentacion enable row level security;
revoke all on public.segmentacion from anon,authenticated;
insert into public.segmentacion(ruc_entidad,expediente_id,denominacion,objeto,tipo_procedimiento,cuantia)
select entidad_ruc,id,denominacion,objeto_contractual,tipo_procedimiento,cuantia
from public.datos where entidad_ruc='20172474501' and nullif(trim(denominacion),'') is not null;
create function public.gestion_segmentacion(token text, accion text default 'listar', registro bigint default null, datos jsonb default '{}'::jsonb, version_leida integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s record; d public.segmentacion%rowtype; resultado jsonb;
begin
 select * into strict s from public.consultar_sesion_directorio(token);
 if accion in ('agregar','editar') then
   if nullif(trim(datos->>'denominacion'),'') is null then raise invalid_parameter_value; end if;
   select * into d from jsonb_populate_record(null::public.segmentacion,datos);
   if accion='agregar' then
     insert into public.segmentacion(ruc_entidad,denominacion,objeto,tipo_procedimiento,cuantia,porcentaje,tipo_cuantia,nivel_riesgo,matriz_segmentacion,desierto,promedio_postores,disponibilidad,tipo_interaccion)
     values(s.entidad,upper(trim(d.denominacion)),d.objeto,d.tipo_procedimiento,d.cuantia,d.porcentaje,d.tipo_cuantia,d.nivel_riesgo,d.matriz_segmentacion,d.desierto,d.promedio_postores,d.disponibilidad,d.tipo_interaccion);
   else
     update public.segmentacion set denominacion=upper(trim(d.denominacion)),objeto=d.objeto,tipo_procedimiento=d.tipo_procedimiento,cuantia=d.cuantia,porcentaje=d.porcentaje,tipo_cuantia=d.tipo_cuantia,nivel_riesgo=d.nivel_riesgo,matriz_segmentacion=d.matriz_segmentacion,desierto=d.desierto,promedio_postores=d.promedio_postores,disponibilidad=d.disponibilidad,tipo_interaccion=d.tipo_interaccion,version=version+1
     where id=registro and ruc_entidad=s.entidad and version=version_leida;
     if not found then raise no_data_found; end if;
   end if;
 elsif accion='eliminar' then
   delete from public.segmentacion where id=registro and ruc_entidad=s.entidad and version=version_leida;
   if not found then raise no_data_found; end if;
 elsif accion<>'listar' then raise invalid_parameter_value;
 end if;
 select coalesce(jsonb_agg(to_jsonb(t) order by t.id),'[]'::jsonb) into resultado from public.segmentacion t where t.ruc_entidad=s.entidad;
 return jsonb_build_object('registros',resultado,'ruc',s.entidad);
end $$;
revoke all on function public.gestion_segmentacion(text,text,bigint,jsonb,integer) from public;
grant execute on function public.gestion_segmentacion(text,text,bigint,jsonb,integer) to anon,authenticated;
