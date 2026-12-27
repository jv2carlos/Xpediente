create or replace function public.guardar_cotizacion_con_detalle(
  token text, expediente_id bigint, datos jsonb, p_filas jsonb, p_version text, p_cambio boolean
) returns jsonb language plpgsql security definer set search_path='' as $f$
declare c record; e public."Expedientes"%rowtype; q jsonb;
begin
  select * into c from xped_acceso.contexto_cotizacion(token,expediente_id);
  select * into e from public."Expedientes" x where x."Id"=expediente_id and x."RucEntidad"=c.entidad for update;
  if e."CTZ" is null then
    return public.guardar_cotizacion(token,expediente_id,datos||jsonb_build_object('items',coalesce(p_filas,'[]'::jsonb)));
  end if;
  if coalesce(p_cambio,false) then
    perform public.guardar_detalle_cotizacion(token,expediente_id,p_filas,p_version);
  end if;
  q:=public.obtener_cotizacion(token,expediente_id);
  return public.guardar_cotizacion(token,expediente_id,datos||jsonb_build_object('items',q->'items'));
end $f$;
revoke all on function public.guardar_cotizacion_con_detalle(text,bigint,jsonb,jsonb,text,boolean) from public;
grant execute on function public.guardar_cotizacion_con_detalle(text,bigint,jsonb,jsonb,text,boolean) to anon,authenticated,service_role;