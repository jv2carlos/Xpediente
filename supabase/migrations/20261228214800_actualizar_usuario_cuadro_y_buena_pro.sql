do $migration$
declare
  cc text := pg_get_functiondef('public.guardar_cuadro_cotizacion(text,bigint,jsonb)'::regprocedure);
  bp text := pg_get_functiondef('xped_adjudicacion.cuadro(text,bigint,jsonb)'::regprocedure);
  punto_cc text := 'update public."Expedientes" x set "CUADRO_C"=n,"FECHA_CC"=hoy,"ActualizadoEn"=now() where x."Id"=expediente_id;';
  punto_bp text := 'update public."Expedientes" set "BuenaProId"=b."Id"';
begin
  if strpos(cc,punto_cc)=0 or strpos(bp,punto_bp)=0 then raise exception 'Revise las funciones de cuadro y buena pro'; end if;
  execute replace(cc,punto_cc,$cambio$update public."Expedientes" x set "UsuarioId"=c.usuario,"CUADRO_C"=n,"FECHA_CC"=hoy,"ActualizadoEn"=now() where x."Id"=expediente_id;
  else
    update public."Expedientes" x set "UsuarioId"=c.usuario where x."Id"=expediente_id;$cambio$);
  execute replace(bp,punto_bp,punto_bp || ',"UsuarioId"=c.usuario');
end $migration$;
