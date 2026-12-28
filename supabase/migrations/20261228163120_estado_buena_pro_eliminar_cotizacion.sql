create or replace function xped_adjudicacion.cuadro(token text, expediente_id bigint, seleccion jsonb)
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
  if seleccion->>'accion'='eliminar_cotizacion' then
    if b."Id" is not null then raise exception 'Anule la buena pro antes de eliminar una cotización.'; end if;
    if not exists (
      select 1 from jsonb_array_elements(public.obtener_cuadro_cotizacion(token,expediente_id)->'proveedores') p
      where p=seleccion->'proveedor'
    ) then raise exception 'La cotización cambió. Vuelva a abrir el cuadro.'; end if;
    select * into strict o from public."ExpedienteOfertasCTZ2" x
      where x."RucEntidad"=c.entidad and x."EXP"=e."EXP" and x."CTZ"=e."CTZ"
        and x."RUC"=seleccion->'proveedor'->>'ruc';
    delete from public."ExpedienteOfertasCTZ1" where "OfertaId"=o."Id" and "RucEntidad"=c.entidad and "EXP"=e."EXP";
    delete from public."ExpedienteOfertasCTZ2" where "Id"=o."Id";
  elsif seleccion->>'accion'='anular' then
    if b."Id" is null or b."Id"::text is distinct from seleccion->>'id'
       or b."RUC" is distinct from seleccion->>'ruc'
       or e."BuenaProId" is distinct from b."Id" then
      raise exception 'La buena pro cambió. Vuelva a abrir el cuadro antes de anular.';
    end if;
    update public."Expedientes" set "BuenaProId"=null,
      "ESTADO"=case when e."ESTADO"='BUENA PRO' then 'COTIZADO' else e."ESTADO" end,
      "FECHA_ESTADO"=case when e."ESTADO"='BUENA PRO' then (now() at time zone 'America/Lima')::date else e."FECHA_ESTADO" end,
      "ActualizadoEn"=now()
      where "Id"=expediente_id;
    delete from public."ExpedienteBuenaPro" where "Id"=b."Id";
    b:=null;
  elsif seleccion is not null then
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
    -- Comparar únicamente ofertas completas dentro de la cotización bloqueada.
    if exists (
      select 1 from public."ExpedienteOfertasCTZ2" x
      join public."ExpedienteDetalle" d on d."RucEntidad"=x."RucEntidad" and d."EXP"=x."EXP"
      left join public."ExpedienteOfertasCTZ1" l on l."DetalleId"=d."Id" and l."OfertaId"=x."Id"
      where x."RucEntidad"=c.entidad and x."EXP"=e."EXP" and x."CTZ"=e."CTZ"
      group by x."Id"
      having bool_and(l."PRECIO_UNITARIO" is not null and l."CANTIDAD"=d."CANTIDAD")
         and sum(l."SUBTOTAL") < monto
    ) then
      raise exception 'Existe una oferta completa de menor precio. Vuelva a abrir el cuadro.';
    end if;
    insert into public."ExpedienteBuenaPro" ("RucEntidad","UsuarioId","EXP","OfertaId","RUC","RAZON_SOCIAL","TOTAL","USER","ESTADO")
      values(c.entidad,c.usuario,e."EXP",o."Id",o."RUC",o."RAZON_SOCIAL",monto,c.iniciales,'BUENA PRO')
      returning * into b;
    update public."Expedientes" set "BuenaProId"=b."Id","ESTADO"='BUENA PRO',"FECHA_ESTADO"=b."FECHA_BP","ActualizadoEn"=now() where "Id"=expediente_id;
  end if;
  return public.obtener_cuadro_cotizacion(token,expediente_id) ||
    jsonb_build_object('ganador',b."RUC",'buena_pro_id',b."Id"::text,
      'fecha_bp',b."FECHA_BP",'monto_bp',b."TOTAL"::text,'razon_bp',b."RAZON_SOCIAL");
end $$;
