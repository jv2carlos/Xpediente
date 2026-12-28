create or replace function xped_adjudicacion.calendario_alertas_ctz(token text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  ruc text;
  hoy date := (now() at time zone 'America/Lima')::date;
begin
  if not coalesce(public.autorizar_opcion_documentos(token,'cotizaciones'),false)
     and not coalesce(public.autorizar_opcion_documentos(token,'expedientes'),false) then
    raise exception 'Acceso no autorizado o sesión vencida' using errcode='42501';
  end if;
  select s.entidad into strict ruc from xped_acceso.sesiones s
    where s.huella=extensions.digest(token,'sha256') and s.vence>now();
  return (select jsonb_build_object('hoy',hoy,'fechas',coalesce(jsonb_agg(distinct h."Fecha"),'[]'::jsonb),
    'anios',coalesce(jsonb_agg(distinct extract(year from h."Fecha")::int) filter(where h."RucEntidad" is null),'[]'::jsonb))
    from public."CalendarioNoHabil" h where (h."RucEntidad" is null or h."RucEntidad"=ruc)
      and h."Fecha"<make_date(extract(year from hoy)::int+1,1,1));
end $$;
