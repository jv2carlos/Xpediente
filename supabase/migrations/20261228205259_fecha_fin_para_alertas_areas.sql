do $migration$
declare
  original text := pg_get_functiondef('xped_adjudicacion.operar_expedientes_areas(text,text,bigint,jsonb)'::regprocedure);
  campo text := $sql$'FECHA_CTZ',e."FECHA_CTZ"$sql$;
begin
  if strpos(original,campo)=0 then raise exception 'Revise la consulta de áreas'; end if;
  execute replace(original,campo,campo || $sql$,'FECHA_FIN',e."FECHA_FIN"$sql$);
end $migration$;
