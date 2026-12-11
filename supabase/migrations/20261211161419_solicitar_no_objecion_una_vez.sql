alter table public.datos add column fecha_solicitud_no_objecion_au date;

create function public.solicitar_no_objecion(token text, registro integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  ficha jsonb;
  d public.datos%rowtype;
  hoy date := (statement_timestamp() at time zone 'America/Lima')::date;
begin
  -- La consulta comprueba el acceso al expediente y bloquea su fila hasta el fin de esta transacción.
  ficha := public.conformidad_bases(token, registro);
  select * into strict d from public.datos where id = registro;
  if upper(trim(d.tipo_procedimiento_abr)) in ('SIE','COMPRE')
     or translate(upper(trim(d.tipo_procedimiento)), 'ÁÉÍÓÚ','AEIOU') ~ '^(SUBASTA\y|COMPARACION\s+DE\s+PRECIOS\y)'
     or translate(upper(trim(coalesce(d.tipo_evaluadores,''))), 'É','E') not in ('COMITE','OFICIAL DE COMPRAS') then
    raise invalid_parameter_value;
  end if;
  if d.fecha_solicitud_no_objecion_au is null then
    update public.datos set fecha_solicitud_no_objecion_au = hoy,
      etapa_seleccion = 'NO_OBJECION_SOLICITADO_AU', fecha_estado = hoy, version_ficha = version_ficha + 1
      where id = registro returning * into d;
  end if;
  return ficha || jsonb_build_object('estado',d.etapa_seleccion,'fecha_estado',d.fecha_estado,
    'version',d.version_ficha,'fecha_solicitud',d.fecha_solicitud_no_objecion_au);
end;
$$;
revoke all on function public.solicitar_no_objecion(text,integer) from public;
grant execute on function public.solicitar_no_objecion(text,integer) to anon, authenticated;
