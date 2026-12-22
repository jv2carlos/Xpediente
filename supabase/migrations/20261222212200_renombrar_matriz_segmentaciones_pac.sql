-- La matriz PAC y el catálogo public."Segmentacion" son tablas distintas.
alter table public.segmentacion rename to "SegmentacionesPAC";

-- Conservar las firmas, los permisos y los controles de entidad de ambas funciones.
do $migration$
declare
  funcion regprocedure;
  definicion text;
begin
  foreach funcion in array array[
    'public.gestion_segmentacion(text,text,bigint,jsonb,integer)'::regprocedure,
    'public.importar_segmentacion(text,jsonb)'::regprocedure
  ] loop
    definicion := pg_get_functiondef(funcion);
    if definicion !~ 'public\.segmentacion\M' then
      raise exception 'Referencia a la matriz no encontrada en %', funcion;
    end if;
    execute regexp_replace(definicion, 'public\.segmentacion\M', 'public."SegmentacionesPAC"', 'g');
  end loop;
end $migration$;

notify pgrst, 'reload schema';
