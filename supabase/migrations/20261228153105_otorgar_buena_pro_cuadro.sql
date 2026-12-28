create schema if not exists xped_adjudicacion;
revoke all on schema xped_adjudicacion from public;
grant usage on schema xped_adjudicacion to anon, authenticated;

-- Xpediente autentica con el token de sesión de contexto_cotizacion.
create function xped_adjudicacion.cuadro(token text, expediente_id bigint, seleccion jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c record;
  e public."Expedientes"%rowtype;
  o public."ExpedienteOfertasCTZ2"%rowtype;
  b public."ExpedienteBuenaPro"%rowtype;
  monto numeric;
  completo boolean;
begin
  select * into strict c from xped_acceso.contexto_cotizacion(token,expediente_id);
  select * into strict e from public."Expedientes" x
    where x."Id"=expediente_id and x."RucEntidad"=c.entidad for update;
  select * into b from public."ExpedienteBuenaPro" x
    where x."RucEntidad"=c.entidad and x."EXP"=e."EXP" order by x."Id" limit 1;
  if seleccion is not null then
    if b."Id" is not null then raise exception 'Ya se otorgó la buena pro. Vuelva a abrir el cuadro.'; end if;
    select * into o from public."ExpedienteOfertasCTZ2" x
      where x."RucEntidad"=c.entidad and x."EXP"=e."EXP" and x."CTZ"=e."CTZ"
        and x."RUC"=seleccion->>'ruc' and x."RAZON_SOCIAL"=seleccion->>'razon';
    if not found or e."CUADRO_C" is null then raise exception 'La oferta ya no está disponible.'; end if;
    select sum(l."SUBTOTAL"), bool_and(l."PRECIO_UNITARIO" is not null and l."CANTIDAD"=d."CANTIDAD")
      into monto,completo from public."ExpedienteDetalle" d
      left join public."ExpedienteOfertasCTZ1" l on l."DetalleId"=d."Id" and l."OfertaId"=o."Id"
      where d."RucEntidad"=c.entidad and d."EXP"=e."EXP";
    if completo is not true or monto is null or monto is distinct from (seleccion->>'total')::numeric then
      raise exception 'La oferta está incompleta o cambió el total. Revise el cuadro actualizado.';
    end if;
    insert into public."ExpedienteBuenaPro" ("RucEntidad","UsuarioId","EXP","OfertaId","RUC","RAZON_SOCIAL","TOTAL","USER")
      values(c.entidad,c.usuario,e."EXP",o."Id",o."RUC",o."RAZON_SOCIAL",monto,c.iniciales)
      returning * into b;
    update public."Expedientes" set "BuenaProId"=b."Id","ActualizadoEn"=now() where "Id"=expediente_id;
  end if;
  return public.obtener_cuadro_cotizacion(token,expediente_id) ||
    jsonb_build_object('ganador',b."RUC");
end $$;
revoke all on function xped_adjudicacion.cuadro(text,bigint,jsonb) from public;
grant execute on function xped_adjudicacion.cuadro(text,bigint,jsonb) to anon,authenticated;

create function public.cuadro_buena_pro(token text, expediente_id bigint, seleccion jsonb)
returns jsonb language sql security invoker set search_path = '' as $$
  select xped_adjudicacion.cuadro(token,expediente_id,seleccion);
$$;
revoke all on function public.cuadro_buena_pro(text,bigint,jsonb) from public;
grant execute on function public.cuadro_buena_pro(text,bigint,jsonb) to anon,authenticated;
