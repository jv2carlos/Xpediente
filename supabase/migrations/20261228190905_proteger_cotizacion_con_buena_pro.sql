do $migration$
declare
  original text := pg_get_functiondef('public.guardar_cotizacion(text,bigint,jsonb)'::regprocedure);
  punto text := 'if not found then raise exception ''Expediente no encontrado''; end if;';
begin
  if strpos(original,punto)=0 then raise exception 'Verifique la versión de guardar_cotizacion'; end if;
  execute replace(original,punto,punto || $guard$
  if upper(btrim(e."ESTADO"))='BUENA PRO' or e."BuenaProId" is not null
    or exists(select 1 from public."ExpedienteBuenaPro" bp where bp."RucEntidad"=c.entidad and bp."EXP"=e."EXP") then
    raise exception 'El expediente tiene BUENA PRO. No se puede crear ni editar la cotización.';
  end if;
$guard$);
end $migration$;
