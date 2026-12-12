alter table public.datos add column fecha_derivacion_consentido date;

create function public.derivar_consentido(token text, registro integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  postores jsonb;
  primera_fecha date;
  expediente public.datos%rowtype;
begin
  -- Verifica titular y entidad y bloquea el expediente, igual que el mantenimiento de ítems.
  postores := public.consentidos_bp(token, registro);
  if jsonb_array_length(postores) = 0 then
    raise exception using errcode='P0001', message='Ingrese postores Adjudicados';
  end if;
  select * into strict expediente from public.datos where id=registro;
  if expediente.fecha_derivacion_consentido is null then
    select min(nullif(postor->>'consentido','')::date) into primera_fecha
    from jsonb_array_elements(postores) postor;
    if primera_fecha is null then
      raise exception using errcode='22023', message='Ingrese una fecha de consentimiento para derivar el expediente.';
    end if;
    update public.datos set etapa_seleccion='CONSENTIDO', fecha_estado=primera_fecha,
      fecha_derivacion_consentido=(now() at time zone 'America/Lima')::date,
      version_ficha=version_ficha+1
    where id=registro returning * into expediente;
  end if;
  return jsonb_build_object('postores',postores,'fecha_documento',expediente.fecha_derivacion_consentido,
    'estado',expediente.etapa_seleccion,'fecha_estado',expediente.fecha_estado,'version',expediente.version_ficha);
end $$;
revoke all on function public.derivar_consentido(text,integer) from public;
grant execute on function public.derivar_consentido(text,integer) to anon,authenticated;