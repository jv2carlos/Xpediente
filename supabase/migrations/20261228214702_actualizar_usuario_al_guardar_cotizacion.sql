do $migration$
declare
  original text := pg_get_functiondef('public.guardar_cotizacion(text,bigint,jsonb)'::regprocedure);
  punto text := 'update public."Expedientes" x set "DENOMINACION"=e."DENOMINACION"';
begin
  if strpos(original,punto)=0 then raise exception 'Revise la versión de guardar_cotizacion'; end if;
  -- El trigger expedientes_usuario obtiene USER a partir del usuario de la sesión.
  execute replace(original,punto,punto || ',"UsuarioId"=c.usuario');
end $migration$;
