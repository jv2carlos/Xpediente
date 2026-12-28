do $migration$
declare
  original text := pg_get_functiondef('public.guardar_cuadro_cotizacion(text,bigint,jsonb)'::regprocedure);
  punto text := 'n:=e."CUADRO_C";';
begin
  if strpos(original,punto)=0 then raise exception 'Revise guardar_cuadro_cotizacion'; end if;
  if strpos(original,'declare c record;')=0 or strpos(original,'x set "UsuarioId"=c.usuario')=0 then
    raise exception 'Revise la actualización del cuadro';
  end if;
  original:=replace(original,'declare c record;','declare agrega_oferta boolean:=false; c record;');
  original:=replace(original,'x set "UsuarioId"=c.usuario',$estado$x set "UsuarioId"=c.usuario,
      "ESTADO"=case when agrega_oferta then 'CUADRO_C' else x."ESTADO" end,
      "FECHA_ESTADO"=case when agrega_oferta then hoy else x."FECHA_ESTADO" end$estado$);
  execute replace(original,punto,$nuevo$
  for prov in select p from jsonb_array_elements(a) p
      where not exists (select 1 from public."ExpedienteOfertasCTZ2" o
        where o."RucEntidad"=c.entidad and o."EXP"=e."EXP" and o."CTZ"=e."CTZ" and o."RUC"=p->>'ruc')
  loop
    if (nullif(btrim(prov->>'telefono'),'') is null or nullif(btrim(prov->>'garantia'),'') is null
        or nullif(btrim(prov->>'plazo'),'') is null or coalesce(jsonb_array_length(prov->'precios'),0)=0
        or jsonb_array_length(prov->'precios')<>(select count(*) from public."ExpedienteDetalle" x where x."RucEntidad"=c.entidad and x."EXP"=e."EXP")
        or exists (select 1 from jsonb_array_elements_text(prov->'precios') v where nullif(btrim(v),'') is null))
    then raise exception 'Complete todos los datos obligatorios de la cotización.'; end if;
    agrega_oferta:=true;
  end loop;
  n:=e."CUADRO_C";$nuevo$);
end $migration$;
