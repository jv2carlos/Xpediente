create or replace function public.listar_expedientes_cotizaciones(token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $function$
declare entidad text; resultado jsonb;
begin
  if not coalesce(public.autorizar_opcion_documentos(token,'cotizaciones'),false) then
    raise exception 'Acceso no autorizado o sesión vencida' using errcode='42501';
  end if;
  select s.entidad into entidad from xped_acceso.sesiones s
  where s.huella=extensions.digest(token,'sha256') and s.vence>now();
  if not found then raise exception 'Sesión vencida' using errcode='42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'Id',e."Id",'EXP',e."EXP",'DENOMINACION',e."DENOMINACION",'OBJETO',e."OBJETO",
    'FECHA_EXP',e."FECHA_EXP",'CTZ',e."CTZ",'FECHA_CTZ',e."FECHA_CTZ",
    'CUADRO_C',e."CUADRO_C",'FECHA_CC',e."FECHA_CC",'ESTADO',e."ESTADO",
    'FECHA_ESTADO',e."FECHA_ESTADO",'FECHA_PUBLIC',e."FECHA_PUBLIC",
    'FECHA_FIN',e."FECHA_FIN",'HORA_FIN',e."HORA_FIN"
  ) order by e."FECHA_EXP" desc nulls last,e."Id" desc),'[]'::jsonb)
  into resultado from public."Expedientes" e
  where e."RucEntidad"=entidad and public.autorizar_opcion_documentos(token,'cotizaciones',e."OBJETO");
  return resultado;
end $function$;
revoke all on function public.listar_expedientes_cotizaciones(text) from public;
grant execute on function public.listar_expedientes_cotizaciones(text) to anon, authenticated, service_role;