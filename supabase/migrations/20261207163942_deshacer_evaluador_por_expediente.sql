create function public.deshacer_evaluador(token text, registro integer, revision jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  p record;
  d public.datos%rowtype;
  actual jsonb;
begin
  select * into strict p from public.consultar_sesion_directorio(token);
  select x.* into strict d from public.datos x
    join public.usuarios u on u.id=p.perfil
    join public.entidad e on e.ruc=p.entidad
    where x.id=registro and x.creador_id=p.perfil and x.entidad_ruc=p.entidad
      and upper(trim(x.ini))=upper(trim(u.iniciales))
      and upper(trim(x.sigla))=upper(trim(e.siglas)) for update of x;

  select jsonb_build_object('version',d.version_ficha,'tipo',d.tipo_evaluadores,
    'oficial',d.version_solic_oficial,'secciones',jsonb_object_agg(seccion,version))
    into actual from xped_acceso.evaluadores_expediente where expediente=registro;
  if revision is null then return actual; end if;
  if revision is distinct from actual then raise serialization_failure; end if;

  delete from xped_acceso.evaluadores_expediente where expediente=registro;
  update public.datos set
    tipo_evaluadores=null,
    nro_solic_eval_dec=null,
    fecha_solic_eval_dec=null,
    presidente_titular_dec=null,
    dni_1=null,
    dependencia_titular_dec=null,
    presidente_suplente_dec=null,
    dni_2=null,
    dependencia_suplente_dec=null,
    primer_miembro_titular=null,
    dni_3=null,
    dependencia_primer_miembro_titular=null,
    primer_miembro_suplente=null,
    dni_4=null,
    dependencia_primer_miembro_suplente=null,
    segundo_miembro_titular=null,
    dni_5=null,
    dependencia_segundo_miembro_titular=null,
    segundo_miembro_suplente=null,
    dni_6=null,
    dependencia_segundo_miembro_suplente=null,
    nro_docum_comite_au=null,
    fecha_docum_comite_au=null,
    nro_designacion=null,
    documento_designacion=null,
    fecha_designacion=null,
    oficial_propuesto_dependencia_id=null,
    fecha_solic_oficial=null,
    nomenclatura_oficial_id=null,
    destino_oficial_id=null,
    solicitante_oficial_id=null,
    version_solic_oficial=null,
    nomenclatura=case when nomenclatura is distinct from nomenclatura_procedimiento then null else nomenclatura end,
    version_ficha=version_ficha+1
    where id=registro returning version_ficha into d.version_ficha;
  return jsonb_build_object('version_ficha',d.version_ficha);
end $$;
revoke all on function public.deshacer_evaluador(text,integer,jsonb) from public, anon, authenticated;
grant execute on function public.deshacer_evaluador(text,integer,jsonb) to anon, authenticated;