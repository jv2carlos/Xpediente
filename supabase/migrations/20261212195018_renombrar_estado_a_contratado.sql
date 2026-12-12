create or replace function public.derivar_contrato_publicado(token text, registro integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  expediente public.datos%rowtype;
  hoy date := (now() at time zone 'America/Lima')::date;
begin
  perform public.consentidos_bp(token,registro);
  if not exists (select 1 from public."Consentidos_BP" c where c.id_expediente=registro
    and nullif(btrim(c."DocumentoFormalizado"),'') is not null and c."FechaFormalizado" is not null and c."Plazo" is not null)
  then raise exception 'Guarde al menos un contrato del grid antes de derivar.'; end if;
  select * into strict expediente from public.datos where id=registro;
  if expediente.fecha_derivacion_contrato_publicado is null then
    update public.datos set etapa_seleccion='CONTRATADO',fecha_estado=hoy,
      fecha_derivacion_contrato_publicado=hoy,version_ficha=version_ficha+1
    where id=registro returning * into expediente;
  end if;
  return jsonb_build_object('estado',expediente.etapa_seleccion,'fecha_estado',expediente.fecha_estado,'version',expediente.version_ficha,'fecha_documento',expediente.fecha_derivacion_contrato_publicado);
end $$;
revoke all on function public.derivar_contrato_publicado(text,integer) from public;
grant execute on function public.derivar_contrato_publicado(text,integer) to anon,authenticated;

update public.datos set etapa_seleccion='CONTRATADO', version_ficha=version_ficha+1
where etapa_seleccion='CONTRATO PUBLICADO';
