do $do$ declare definicion text; begin
 select pg_get_functiondef('public.informe_reporte_entidad(text,text)'::regprocedure) into definicion;
 definicion:=replace(definicion, 'b."FechaFormalizado")', 'b."FechaFormalizado",b."Plazo")');
 if position('b."Plazo"' in definicion)=0 then raise exception 'No se pudo actualizar el reporte'; end if;
 execute definicion;
end $do$;