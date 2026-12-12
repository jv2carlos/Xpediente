alter table public."Consentidos_BP"
  add column "DocumentoFormalizado" text,
  add column "FechaFormalizado" date,
  add column "Plazo" integer check ("Plazo" >= 0);

create function public.contratos_publicados(token text, registro integer, numero_item text default null,
  revision text default null, ficha jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  -- La misma comprobación de titular y entidad bloquea el expediente hasta terminar.
  perform public.consentidos_bp(token, registro);
  if ficha is not null then
    if nullif(trim(ficha->>'documento'),'') is null or nullif(ficha->>'fecha','') is null
      or coalesce(ficha->>'plazo','') !~ '^[0-9]+$' then raise invalid_parameter_value; end if;
    update public."Consentidos_BP" c set "DocumentoFormalizado"=trim(ficha->>'documento'),
      "FechaFormalizado"=(ficha->>'fecha')::date, "Plazo"=(ficha->>'plazo')::integer
    where c.id_expediente=registro and c.item=numero_item and c.xmin::text=revision;
    if not found then raise serialization_failure; end if;
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
    'item',c.item,'ruc',c.ruc_destinatario,'razon',c.razon_social,'monto',c.monto_adjudicado_s::text,
    'documento',c."DocumentoFormalizado",'fecha',c."FechaFormalizado",'plazo',c."Plazo",
    'revision',c.xmin::text) order by c.item)
    from public."Consentidos_BP" c where c.id_expediente=registro),'[]'::jsonb);
end $$;
revoke all on function public.contratos_publicados(text,integer,text,text,jsonb) from public;
grant execute on function public.contratos_publicados(text,integer,text,text,jsonb) to anon,authenticated;