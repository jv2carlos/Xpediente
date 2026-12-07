do $migration$
declare
  original text := pg_get_functiondef('public.evaluadores_expediente(text,integer,text,jsonb,integer)'::regprocedure);
  anterior text := '   update public.datos set tipo_evaluadores=tipo where id=registro and tipo_evaluadores is distinct from tipo;';
  nuevo text := $sql$   if tipo = 'COMITÉ' then
     return (select jsonb_build_object('tipo_evaluadores', d.tipo_evaluadores) from public.datos d where d.id=registro);
   end if;
$sql$ || anterior;
begin
  if strpos(original, anterior) = 0 then raise exception 'Definición inesperada de evaluadores_expediente'; end if;
  execute replace(original, anterior, nuevo);
end
$migration$;