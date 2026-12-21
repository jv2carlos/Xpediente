create function public.importar_segmentacion(token text, filas jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  sesion record;
  ultimo bigint;
  cantidad integer;
begin
  select * into strict sesion from public.consultar_sesion_directorio(token);
  if jsonb_typeof(filas) is distinct from 'array' or jsonb_array_length(filas) not between 1 and 5000 then
    raise invalid_parameter_value;
  end if;
  perform pg_advisory_xact_lock(hashtext('importar_segmentacion'), hashtext(sesion.entidad));
  if exists (
    select from jsonb_to_recordset(filas) as f(denominacion text, objeto text, tipo_procedimiento text, cuantia text)
    where nullif(trim(f.denominacion),'') is null
       or not exists (select from public.objeto_conv o where o.objetoconv=f.objeto)
       or not exists (select from public.tipo_procedimientos t where t.ruc=sesion.entidad and t.tipo_procedimiento=f.tipo_procedimiento)
       or coalesce(f.cuantia,'') !~ '^[0-9]{1,16}([.][0-9]{1,2})?$'
  ) then raise invalid_parameter_value; end if;

  with lote as (
    select upper(trim(f->>'denominacion')) as denominacion, f->>'objeto' as objeto,
           f->>'tipo_procedimiento' as tipo_procedimiento, (f->>'cuantia')::numeric as cuantia,
           min(posicion) as orden
    from jsonb_array_elements(filas) with ordinality as entrada(f,posicion)
    group by 1,2,3,4
  ), nuevos as (
    insert into public.segmentacion(ruc_entidad,denominacion,objeto,tipo_procedimiento,cuantia)
    select sesion.entidad,l.denominacion,l.objeto,l.tipo_procedimiento,l.cuantia
    from lote l
    where not exists (
      select from public.segmentacion s where s.ruc_entidad=sesion.entidad
      and upper(trim(s.denominacion))=l.denominacion and s.objeto=l.objeto
      and s.tipo_procedimiento=l.tipo_procedimiento and s.cuantia=l.cuantia
    )
    order by l.orden returning id
  )
  select max(id),count(*) into ultimo,cantidad from nuevos;
  return public.gestion_segmentacion(token) ||
    jsonb_build_object('id_creado',ultimo,'importados',cantidad);
end $$;
revoke all on function public.importar_segmentacion(text,jsonb) from public;
grant execute on function public.importar_segmentacion(text,jsonb) to anon, authenticated;
