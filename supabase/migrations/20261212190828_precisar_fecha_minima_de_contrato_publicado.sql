create or replace function public.derivar_contrato_publicado(token text, registro integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  expediente public.datos%rowtype;
  primera_fecha_formalizada date;
begin
  perform public.consentidos_bp(token,registro);
  select min(c."FechaFormalizado") into primera_fecha_formalizada from public."Consentidos_BP" c
    where c.id_expediente=registro and c."DocumentoFormalizado" is not null and c."Plazo" is not null;
  if primera_fecha_formalizada is null then raise exception 'Guarde los datos de un contrato antes de derivar.'; end if;
  select * into strict expediente from public.datos where id=registro;
  if expediente.fecha_derivacion_contrato_publicado is null then
    update public.datos set etapa_seleccion='CONTRATO PUBLICADO',fecha_estado=primera_fecha_formalizada,
      fecha_derivacion_contrato_publicado=(now() at time zone 'America/Lima')::date,version_ficha=version_ficha+1
    where id=registro returning * into expediente;
  end if;
  return jsonb_build_object('estado',expediente.etapa_seleccion,'fecha_estado',expediente.fecha_estado,'version',expediente.version_ficha);
end $$;
revoke all on function public.derivar_contrato_publicado(text,integer) from public;
grant execute on function public.derivar_contrato_publicado(text,integer) to anon,authenticated;