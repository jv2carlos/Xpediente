do $migration$
declare
  oficial text := pg_get_functiondef('public.solicitud_oficial_expediente(text,integer,jsonb,integer)'::regprocedure);
  catalogo text := pg_get_functiondef('public.gestionar_nomenclatura_dec(text,text,text,bigint,text,text)'::regprocedure);
begin
  if regexp_count(oficial, 'uso=''certificacion''') <> 2
    or strpos(catalogo, 'where uso=''evaluadores_dec''') = 0
    or strpos(catalogo, 'and n.uso=''evaluadores_dec''') = 0 then
    raise exception 'Revise la definición vigente del catálogo de nomenclaturas';
  end if;
  execute replace(oficial, 'uso=''certificacion''', 'areas=''DEC'' and uso=''evaluadores_dec''');
  catalogo := replace(catalogo, 'where uso=''evaluadores_dec''', 'where areas=''DEC'' and uso=''evaluadores_dec''');
  execute replace(catalogo, 'and n.uso=''evaluadores_dec''', 'and n.areas=''DEC'' and n.uso=''evaluadores_dec''');
end
$migration$;