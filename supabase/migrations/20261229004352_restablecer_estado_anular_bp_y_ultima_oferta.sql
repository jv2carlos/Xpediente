do $migration$
declare
  original text := pg_get_functiondef('xped_adjudicacion.cuadro(text,bigint,jsonb)'::regprocedure);
  borrar text := 'delete from public."ExpedienteOfertasCTZ2" where "Id"=o."Id";';
  anular text := $antes$"ESTADO"=case when e."ESTADO"='BUENA PRO' then 'COTIZADO' else e."ESTADO" end,
      "FECHA_ESTADO"=case when e."ESTADO"='BUENA PRO' then (now() at time zone 'America/Lima')::date else e."FECHA_ESTADO" end,$antes$;
begin
  if strpos(original,borrar)=0 or strpos(original,anular)=0 then
    raise exception 'Revise la versión de xped_adjudicacion.cuadro';
  end if;
  original:=replace(original,anular,$nuevo$"ESTADO"='CUADRO_C',"UsuarioId"=c.usuario,
      "FECHA_ESTADO"=(now() at time zone 'America/Lima')::date,$nuevo$);
  execute replace(original,borrar,borrar || $resto$
    if not exists (
      select 1 from public."ExpedienteOfertasCTZ2" x
      where x."RucEntidad"=c.entidad and x."EXP"=e."EXP" and x."CTZ"=e."CTZ"
    ) then
      update public."Expedientes" set "ESTADO"='COTIZADO',"UsuarioId"=c.usuario,
        "FECHA_ESTADO"=(now() at time zone 'America/Lima')::date,"ActualizadoEn"=now()
        where "Id"=expediente_id and "RucEntidad"=c.entidad;
    end if;$resto$);
end $migration$;
