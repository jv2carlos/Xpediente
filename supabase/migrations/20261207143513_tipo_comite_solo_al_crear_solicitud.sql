do $migration$
declare
  original text := pg_get_functiondef('public.evaluadores_expediente(text,integer,text,jsonb,integer)'::regprocedure);
  nueva text;
begin
  nueva := replace(original, ',tipo_evaluadores=''COMITÉ'' where id=registro', ' where id=registro');
  nueva := replace(nueva, 'set tipo_evaluadores=''COMITÉ'', nro_docum_comite_au', 'set nro_docum_comite_au');
  if strpos(nueva, 'tipo_evaluadores=''COMITÉ''') > 0 or strpos(nueva, 'if previa is null then') = 0 then
    raise exception 'Definición inesperada de evaluadores_expediente';
  end if;
  nueva := replace(nueva, 'if previa is null then' || chr(10) || '   update public.datos set etapa_seleccion=',
    'if previa is null then' || chr(10) || '   update public.datos set tipo_evaluadores=''COMITÉ'', etapa_seleccion=');
  if strpos(nueva, 'tipo_evaluadores=''COMITÉ'', etapa_seleccion=') = 0 then raise exception 'No se encontró el alta'; end if;
  execute nueva;
end
$migration$;