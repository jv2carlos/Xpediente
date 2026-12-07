create or replace function public.catalogos_aprobacion(token text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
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
      from public.nomenclatura where ruc=ruc_actual and uso='COMITE'),'[]'::jsonb)
  );
end $$;
