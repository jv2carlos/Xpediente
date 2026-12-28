do $migration$
declare
  original text := pg_get_functiondef('public.guardar_cotizacion(text,bigint,jsonb)'::regprocedure);
  punto text := 'update public."Expedientes" x set "FECHA_PUBLIC"=pub';
begin
  if strpos(original,punto)=0 then raise exception 'Revise la versión de guardar_cotizacion'; end if;
  execute replace(original,punto,$cambio$
  if datos ? 'denominacion' then
    if nullif(btrim(datos->>'denominacion'),'') is null then
      raise exception 'Ingrese la denominación del expediente.';
    end if;
    if e."DENOMINACION" is distinct from (datos->>'denominacion_original') then
      raise exception 'La denominación cambió. Vuelva a abrir el expediente.';
    end if;
    e."DENOMINACION":=upper(btrim(datos->>'denominacion'));
  end if;
  update public."Expedientes" x set "DENOMINACION"=e."DENOMINACION","FECHA_PUBLIC"=pub$cambio$);
end $migration$;
