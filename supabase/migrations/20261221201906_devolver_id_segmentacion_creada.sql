create or replace function public.gestion_segmentacion(token text, accion text default 'listar', registro bigint default null, datos jsonb default '{}'::jsonb, version_leida integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s record; d public.segmentacion%rowtype; resultado jsonb;
begin
 select * into strict s from public.consultar_sesion_directorio(token);
 if accion in ('agregar','editar') then
   if exists (
     select 1 from unnest(array[
       'denominacion','objeto','tipo_procedimiento','cuantia','porcentaje','tipo_cuantia',
       'nivel_riesgo','matriz_segmentacion','desierto','promedio_postores','disponibilidad','tipo_interaccion'
     ]) as campo where coalesce(datos->>campo,'') !~ '[^[:space:]]'
   ) then raise invalid_parameter_value; end if;
   select * into d from jsonb_populate_record(null::public.segmentacion,datos);
   if d.cuantia < 0 then raise invalid_parameter_value; end if;
   if accion='agregar' then
     insert into public.segmentacion(ruc_entidad,denominacion,objeto,tipo_procedimiento,cuantia,porcentaje,tipo_cuantia,nivel_riesgo,matriz_segmentacion,desierto,promedio_postores,disponibilidad,tipo_interaccion)
     values(s.entidad,upper(trim(d.denominacion)),d.objeto,d.tipo_procedimiento,d.cuantia,d.porcentaje,d.tipo_cuantia,d.nivel_riesgo,d.matriz_segmentacion,d.desierto,d.promedio_postores,d.disponibilidad,d.tipo_interaccion)
     returning id into d.id;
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
 return jsonb_build_object(
   'id_creado',case when accion='agregar' then d.id end,
   'registros',resultado,'ruc',s.entidad,
   'objetos',(select jsonb_agg(objetoconv order by id) from public.objeto_conv),
   'tipos',(select jsonb_agg(tipo_procedimiento order by id)
            from public.tipo_procedimientos where ruc=s.entidad)
 );
end $$;
