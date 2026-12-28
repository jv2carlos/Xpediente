CREATE OR REPLACE FUNCTION xped_adjudicacion.operar_expedientes_areas(token text, accion text, registro_id bigint DEFAULT NULL::bigint, datos jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  entidad text; usuario integer; actual public."Expedientes"%rowtype;
  numero integer; denom text; objeto text; fecha date; resultado jsonb;
begin
  if not coalesce(public.autorizar_opcion_documentos(token,'areas'),false) then
    raise exception 'Acceso no autorizado o sesión vencida' using errcode='42501';
  end if;
  select s.entidad,s.perfil::integer into entidad,usuario
  from xped_acceso.sesiones s join public.usuarios u on u.id=s.perfil and u.ruc=s.entidad
  where s.huella=extensions.digest(token,'sha256') and s.vence>now();
  if not found then raise exception 'Sesión vencida' using errcode='42501'; end if;
  if accion='listar' then
    select jsonb_build_object(
      'registros',coalesce((select jsonb_agg(jsonb_build_object('Id',e."Id",'EXP',e."EXP",'DENOMINACION',e."DENOMINACION",'OBJETO',e."OBJETO",'FECHA_EXP',e."FECHA_EXP",'CTZ',e."CTZ",'FECHA_CTZ',e."FECHA_CTZ",'CUADRO_C',e."CUADRO_C",'FECHA_CC',e."FECHA_CC",'ESTADO',e."ESTADO",'FECHA_ESTADO',e."FECHA_ESTADO",'USER',e."USER") order by e."FECHA_EXP" desc,e."Id" desc)
        from public."Expedientes" e where e."RucEntidad"=entidad
          and public.autorizar_opcion_documentos(token,'areas',coalesce(e."OBJETO",''))),'[]'::jsonb),
      'objetos',coalesce((select jsonb_agg(o order by o) from
        (select distinct upper(btrim(objetoconv)) o from public.objeto_conv where nullif(btrim(objetoconv),'') is not null) q
          where public.autorizar_opcion_documentos(token,'areas',o)),'[]'::jsonb)
    ) into resultado;
    return resultado;
  end if;
  if accion in ('editar','eliminar') then
    select * into actual from public."Expedientes" e where e."Id"=registro_id and e."RucEntidad"=entidad
      and public.autorizar_opcion_documentos(token,'areas',coalesce(e."OBJETO",'')) for update;
    if not found then raise exception 'Expediente no encontrado' using errcode='P0002'; end if;
  end if;
  if accion='eliminar' then
    if exists(select 1 from public."ExpedienteDetalle" d where d."RucEntidad"=entidad and d."EXP"=actual."EXP")
      or exists(select 1 from public."ExpedienteOfertasCTZ2" o where o."RucEntidad"=entidad and o."EXP"=actual."EXP")
      or exists(select 1 from public."ExpedienteBuenaPro" b where b."RucEntidad"=entidad and b."EXP"=actual."EXP") then
      raise exception 'El expediente tiene registros vinculados y no se puede eliminar' using errcode='23503';
    end if;
    delete from public."Expedientes" where "Id"=actual."Id" and "RucEntidad"=entidad;
    return jsonb_build_object('ok',true);
  end if;
  if accion not in ('crear','editar') or accion is null then raise exception 'Acción inválida' using errcode='22023'; end if;
  if coalesce(datos->>'expediente','') !~ '^[0-9]{1,10}$' then
    raise exception 'Ingrese un número de expediente válido' using errcode='22023';
  end if;
  begin numero:=(datos->>'expediente')::integer;
  exception when numeric_value_out_of_range then raise exception 'Número de expediente fuera de rango' using errcode='22023'; end;
  if numero<1 then raise exception 'El expediente debe ser mayor que cero' using errcode='22023'; end if;
  denom:=upper(btrim(coalesce(datos->>'denominacion','')));
  objeto:=upper(btrim(coalesce(datos->>'objeto','')));
  if not coalesce(public.autorizar_opcion_documentos(token,'areas',objeto),false) then
    raise exception 'Objeto fuera del alcance de su usuario' using errcode='42501';
  end if;
  if denom='' or length(denom)>5000 then raise exception 'Ingrese una denominación válida' using errcode='22023'; end if;
  if not exists(select 1 from public.objeto_conv o where upper(btrim(o.objetoconv))=objeto) then
    raise exception 'Seleccione un objeto válido' using errcode='22023';
  end if;
  if coalesce(datos->>'fecha','') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Ingrese una fecha válida' using errcode='22023'; end if;
  fecha:=(datos->>'fecha')::date;
  if accion='crear' then
    insert into public."Expedientes" ("RucEntidad","UsuarioId","EXP","DENOMINACION","OBJETO","FECHA_EXP")
      values(entidad,usuario,numero,denom,objeto,fecha) returning * into actual;
  else
    if numero<>actual."EXP" and (
      exists(select 1 from public."ExpedienteDetalle" d where d."RucEntidad"=entidad and d."EXP"=actual."EXP")
      or exists(select 1 from public."ExpedienteOfertasCTZ2" o where o."RucEntidad"=entidad and o."EXP"=actual."EXP")
      or exists(select 1 from public."ExpedienteBuenaPro" b where b."RucEntidad"=entidad and b."EXP"=actual."EXP")
    ) then raise exception 'No cambie el número de un expediente con registros vinculados' using errcode='23503'; end if;
    update public."Expedientes" set "EXP"=numero,"DENOMINACION"=denom,"OBJETO"=objeto,"FECHA_EXP"=fecha
      where "Id"=actual."Id" and "RucEntidad"=entidad returning * into actual;
  end if;
  return jsonb_build_object('Id',actual."Id");
end $function$;
revoke all on function xped_adjudicacion.operar_expedientes_areas(text,text,bigint,jsonb) from public;
grant execute on function xped_adjudicacion.operar_expedientes_areas(text,text,bigint,jsonb) to anon,authenticated;
create function public.operar_expedientes_areas(token text,accion text,registro_id bigint default null,datos jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select xped_adjudicacion.operar_expedientes_areas(token,accion,registro_id,datos);
$$;
revoke all on function public.operar_expedientes_areas(text,text,bigint,jsonb) from public;
grant execute on function public.operar_expedientes_areas(text,text,bigint,jsonb) to anon,authenticated;
