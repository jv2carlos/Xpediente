CREATE OR REPLACE FUNCTION public.herramientas_xped(accion text, confirmacion text DEFAULT ''::text, revision text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  operativas constant text[] := array[
    'public."Consentidos_BP"',
    'public."Certificaciones"',
    'public."SegmentacionesPAC"',
    'xped_acceso.evaluador_catalogo_usado',
    'xped_acceso.evaluadores_expediente',
    'xped_acceso.certificaciones',
    'public.datos',
    'public.dependencias',
    'public.nomenclatura',
    'xped_acceso.sesiones',
    'xped_acceso.claves',
    'public.usuario_entidad',
    'public.usuarios',
    'public."CorreoDestino"',
    'public."NombreContacto"',
    'public."NumeroContacto"',
    'public."Expedientes"',
    'public."ExpedienteDetalle"',
    'public."ExpedienteNumeracion"',
    'public."ExpedienteOfertasCTZ1"',
    'public."ExpedienteOfertasCTZ2"',
    'public."ExpedienteBuenaPro"',
    'xped_acceso.contactos_cotizaciones',
    'xped_acceso.cotizaciones_expedientes'];
  tablas text[] := array[
    'public.entidad','public.usuarios','public.usuario_entidad','public.tipo_procedimientos',
    'public."ModalidadPago"','public."Segmentacion"','public.f_financ','public.objeto_conv',
    'public.dependencias','public.nomenclatura','public.datos','public."Certificaciones"',
    'public."Consentidos_BP"','public."SegmentacionesPAC"','xped_acceso.convocatorias',
    'xped_acceso.programacion_pac','xped_acceso.plantilla_tipos_procedimiento',
    'xped_acceso.certificaciones','xped_acceso.evaluadores_expediente','xped_acceso.evaluador_catalogo_usado'];
  tabla text; filas text; datos jsonb := '{}'; resumen jsonb := '{}'; n bigint;
  migraciones jsonb; secuencias text; sello text; conserva bigint; modificados bigint;
begin
  if not exists (
    select from auth.users u join auth.sessions s on s.user_id=u.id
    where u.id=auth.uid() and s.id::text=auth.jwt()->>'session_id'
      and not coalesce(u.is_anonymous,false) and u.email='jv2carlos@gmail.com'
      and u.raw_app_meta_data @> '{"admin_usuarios":true,"admin_entidades":true}'
      and s.created_at > now()-interval '10 minutes'
      and (auth.jwt()->'amr') @> '[{"method":"password"}]'
  ) then raise insufficient_privilege; end if;
  if accion is null or accion not in ('previsualizar_limpieza','resumen','respaldo','limpiar','contadores') then raise invalid_parameter_value; end if;
  if accion in ('limpiar','contadores') and confirmacion is distinct from upper(accion) then
    raise exception 'CONFIRMACION_REQUERIDA';
  end if;
  perform set_config('lock_timeout','4s',true);
  if accion in ('limpiar','previsualizar_limpieza') then
    tablas:=operativas||array['public.entidad','public.tipo_procedimientos','public."ModalidadPago"',
      'public."Segmentacion"','public.f_financ','public.objeto_conv','public."CalendarioNoHabil"',
      'xped_acceso.convocatorias','xped_acceso.programacion_pac','xped_acceso.plantilla_tipos_procedimiento'];
    if (select count(*) from pg_catalog.pg_tables where schemaname in ('public','xped_acceso','xped_adjudicacion')) <> cardinality(tablas) then
      raise exception 'REVISAR_TABLAS_LIMPIEZA';
    end if;
    if accion='limpiar' then
      execute 'lock table '||array_to_string(tablas,',')||' in access exclusive mode';
    end if;
  elsif accion='contadores' then
    execute 'lock table '||array_to_string(tablas,',')||',xped_acceso.claves,xped_acceso.sesiones in share row exclusive mode';
  elsif accion='respaldo' then
    execute 'lock table '||array_to_string(tablas,',')||' in share mode';
  end if;
  foreach tabla in array tablas loop
    if accion in ('limpiar','previsualizar_limpieza') then
      execute format($q$select count(*),coalesce(string_agg(h,'' order by h),'')
        from (select encode(extensions.digest(to_jsonb(t)::text,'sha256'),'hex') h from %s t) d$q$,tabla)
        into n,filas;
    else
      execute format('select count(*),coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),''[]''::jsonb)::text from %s t',tabla)
        into n, filas;
    end if;
    resumen:=resumen||jsonb_build_object(tabla,n);
    datos:=datos||jsonb_build_object(tabla,filas);
  end loop;
  sello:=encode(extensions.digest(datos::text,'sha256'),'hex');
  select count(*) into conserva from public.entidad e where exists
    (select from public.tipo_procedimientos t where t.ruc=e.ruc);
  resumen:=jsonb_build_object('revision',sello,'tablas',resumen,'conservar',conserva,
    'contadores',(select count(*) from public.tipo_procedimientos where nroproceso is distinct from 0));
  if accion='previsualizar_limpieza' then
    return resumen||jsonb_build_object('calendario',(select count(*) from public."CalendarioNoHabil" where "RucEntidad" is null));
  end if;
  if accion='resumen' then return resumen; end if;
  if accion='respaldo' then
    select jsonb_agg(jsonb_build_object('version',version,'nombre',name,'sql',array_to_string(statements,E';\n')) order by version)
      into migraciones from supabase_migrations.schema_migrations;
    select string_agg(format('alter sequence %I.%I restart with %s;',schemaname,sequencename,last_value+increment_by),E'\n')
      into secuencias from pg_sequences where schemaname in ('public','xped_acceso') and last_value is not null;
    return resumen||jsonb_build_object('datos',datos,'migraciones',migraciones,'secuencias',secuencias);
  end if;
  if revision is distinct from sello then raise exception 'DATOS_CAMBIARON'; end if;
  if accion='limpiar' then
    execute 'truncate table '||array_to_string(operativas,',')||' restart identity restrict';
    delete from public."CalendarioNoHabil" where "RucEntidad" is not null;
    delete from public.entidad e where not exists (select from public.tipo_procedimientos t where t.ruc=e.ruc);
  end if;
  update public.tipo_procedimientos set nroproceso=0 where nroproceso is distinct from 0;
  get diagnostics modificados=row_count;
  return jsonb_build_object('accion',accion,'modificados',modificados);
end $function$;
notify pgrst, 'reload schema';
