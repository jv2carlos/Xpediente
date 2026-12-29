do $migration$
declare
  original text := pg_get_functiondef('public.identidad_documentos(text)'::regprocedure);
  punto text := $clave$'entidad',e.siglas$clave$;
begin
  if strpos(original,punto)=0 then raise exception 'Revise identidad_documentos'; end if;
  execute replace(original,punto,punto || $extra$,'nombre_entidad',e.nombre_entidad$extra$);
end $migration$;
