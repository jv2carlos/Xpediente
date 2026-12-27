create or replace function public.calcular_fin_cotizacion(token text,expediente_id bigint,fecha_publicacion date)
returns date language plpgsql stable security definer set search_path='' as $f$
declare c record; d date:=fecha_publicacion; dias integer:=0;
begin
  select * into c from xped_acceso.contexto_cotizacion(token,expediente_id);
  if d is null then raise exception 'Ingrese fecha de publicación'; end if;
  while dias<3 loop
    d:=d+1;
    if not exists(select 1 from public."CalendarioNoHabil" h where h."RucEntidad" is null and h."Fecha">=make_date(extract(year from d)::integer,1,1) and h."Fecha"<make_date(extract(year from d)::integer+1,1,1)) then
      raise exception 'Complete el calendario de días no hábiles para el año %',extract(year from d)::integer; end if;
    if extract(isodow from d)<6 and not exists(select 1 from public."CalendarioNoHabil" h
      where h."Fecha"=d and (h."RucEntidad" is null or h."RucEntidad"=c.entidad)) then dias:=dias+1; end if;
  end loop;
  return d;
end $f$;
