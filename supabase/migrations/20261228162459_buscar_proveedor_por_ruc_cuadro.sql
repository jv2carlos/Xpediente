create function xped_adjudicacion.proveedor_por_ruc(token text, expediente_id bigint, ruc_proveedor text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c record;
begin
  select * into strict c from xped_acceso.contexto_cotizacion(token, expediente_id);
  if ruc_proveedor is null or ruc_proveedor !~ '^[0-9]{11}$' then
    raise exception 'Ingrese un RUC de 11 dígitos';
  end if;
  return (
    select jsonb_build_object('razon',upper(btrim(o."RAZON_SOCIAL")),'telefono',btrim(o."TELEFONO"))
    from public."ExpedienteOfertasCTZ2" o
    where o."RucEntidad"=c.entidad and o."RUC"=ruc_proveedor
    order by o."ActualizadoEn" desc nulls last, o."Id" desc
    limit 1
  );
end $$;
revoke all on function xped_adjudicacion.proveedor_por_ruc(text,bigint,text) from public;
grant execute on function xped_adjudicacion.proveedor_por_ruc(text,bigint,text) to anon,authenticated;

create function public.proveedor_por_ruc(token text, expediente_id bigint, ruc_proveedor text)
returns jsonb language sql security invoker set search_path = '' as $$
  select xped_adjudicacion.proveedor_por_ruc(token, expediente_id, ruc_proveedor);
$$;
revoke all on function public.proveedor_por_ruc(text,bigint,text) from public;
grant execute on function public.proveedor_por_ruc(text,bigint,text) to anon,authenticated;
