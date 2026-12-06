lock table public.datos,xped_acceso.evaluadores_expediente in access exclusive mode;
alter table public.datos
 alter column dni_1 type text using (case when btrim(dni_1::text) ~ '^[0-9]{1,8}$' then lpad(btrim(dni_1::text),8,'0') else dni_1::text end),
 alter column dni_2 type text using (case when btrim(dni_2::text) ~ '^[0-9]{1,8}$' then lpad(btrim(dni_2::text),8,'0') else dni_2::text end),
 alter column dni_3 type text using (case when btrim(dni_3::text) ~ '^[0-9]{1,8}$' then lpad(btrim(dni_3::text),8,'0') else dni_3::text end),
 alter column dni_4 type text using (case when btrim(dni_4::text) ~ '^[0-9]{1,8}$' then lpad(btrim(dni_4::text),8,'0') else dni_4::text end),
 alter column dni_5 type text using (case when btrim(dni_5::text) ~ '^[0-9]{1,8}$' then lpad(btrim(dni_5::text),8,'0') else dni_5::text end),
 alter column dni_6 type text using (case when btrim(dni_6::text) ~ '^[0-9]{1,8}$' then lpad(btrim(dni_6::text),8,'0') else dni_6::text end);
update public.datos d set presidente_titular_dec=coalesce(nullif(v.contenido->>'integrante_0',''),d.presidente_titular_dec),
 dni_1=coalesce(nullif(v.contenido->>'dni_0',''),d.dni_1),
 dependencia_titular_dec=coalesce(nullif(v.contenido->>'dependencia_0',''),d.dependencia_titular_dec),
 presidente_suplente_dec=coalesce(nullif(v.contenido->>'integrante_1',''),d.presidente_suplente_dec),
 dni_2=coalesce(nullif(v.contenido->>'dni_1',''),d.dni_2),
 dependencia_suplente_dec=coalesce(nullif(v.contenido->>'dependencia_1',''),d.dependencia_suplente_dec),
 primer_miembro_titular=coalesce(nullif(v.contenido->>'integrante_2',''),d.primer_miembro_titular),
 dni_3=coalesce(nullif(v.contenido->>'dni_2',''),d.dni_3),
 dependencia_primer_miembro_titular=coalesce(nullif(v.contenido->>'dependencia_2',''),d.dependencia_primer_miembro_titular),
 primer_miembro_suplente=coalesce(nullif(v.contenido->>'integrante_3',''),d.primer_miembro_suplente),
 dni_4=coalesce(nullif(v.contenido->>'dni_3',''),d.dni_4),
 dependencia_primer_miembro_suplente=coalesce(nullif(v.contenido->>'dependencia_3',''),d.dependencia_primer_miembro_suplente),
 segundo_miembro_titular=coalesce(nullif(v.contenido->>'integrante_4',''),d.segundo_miembro_titular),
 dni_5=coalesce(nullif(v.contenido->>'dni_4',''),d.dni_5),
 dependencia_segundo_miembro_titular=coalesce(nullif(v.contenido->>'dependencia_4',''),d.dependencia_segundo_miembro_titular),
 segundo_miembro_suplente=coalesce(nullif(v.contenido->>'integrante_5',''),d.segundo_miembro_suplente),
 dni_6=coalesce(nullif(v.contenido->>'dni_5',''),d.dni_6),
 dependencia_segundo_miembro_suplente=coalesce(nullif(v.contenido->>'dependencia_5',''),d.dependencia_segundo_miembro_suplente),tipo_evaluadores=coalesce(d.tipo_evaluadores,'COMITÉ') from xped_acceso.evaluadores_expediente v where v.expediente=d.id and v.seccion='propuesta';
update public.datos d set tipo_evaluadores='COMITÉ' where tipo_evaluadores is null and exists(select from xped_acceso.evaluadores_expediente v where v.expediente=d.id and seccion='comite');
CREATE OR REPLACE FUNCTION public.evaluadores_expediente(token text, registro integer, bloque text DEFAULT NULL::text, ficha jsonb DEFAULT NULL::jsonb, revision integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p record; previa integer; estado_actualizado jsonb; guardado jsonb; miembros jsonb; tipo text;
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 perform 1 from public.datos d join public.usuarios u on u.id=p.perfil join public.entidad e on e.ruc=p.entidad
 where d.id=registro and d.creador_id=p.perfil and d.entidad_ruc=p.entidad and upper(trim(d.ini))=upper(trim(u.iniciales)) and upper(trim(d.sigla))=upper(trim(e.siglas)) for update of d;
 if not found then raise insufficient_privilege; end if;
 if bloque='tipo' then
   tipo:=ficha->>'tipo';
   if tipo is null or tipo not in ('COMITÉ','OFICIAL DE COMPRAS','JURADO') then raise invalid_parameter_value; end if;
   update public.datos set tipo_evaluadores=tipo where id=registro and tipo_evaluadores is distinct from tipo;
   return jsonb_build_object('tipo_evaluadores',tipo);
 end if;
 if ficha is not null then
  if bloque is null or bloque not in ('propuesta','comite') or jsonb_typeof(ficha)<>'object' or nullif(trim(ficha->>'oficio'),'') is null then raise invalid_parameter_value; end if;
  if bloque='comite' and (exists(select from unnest(array['area','referencia','fecha']) k where nullif(trim(ficha->>k),'') is null)
    or nullif(trim(ficha->'_catalogo'->>'nomenclatura_comite'),'') is null) then
    raise exception 'Complete la nomenclatura, el área usuaria, la referencia y la fecha del oficio.' using errcode='22023';
  end if;
  if bloque='propuesta' then
   if exists(select from unnest(array['referencia','fecha']) k where nullif(trim(ficha->>k),'') is null)
      or exists(select from unnest(array['nomenclatura_dec','destino','solicitante']) k where nullif(ficha->'_catalogo'->>k,'') is null)
      or exists(select from generate_series(0,5) i where nullif(trim(ficha->>('integrante_'||i)),'') is null
       or coalesce(ficha->>('dni_'||i),'') !~ '^[0-9]{8}$' or nullif(trim(ficha->>('dependencia_'||i)),'') is null)
   then raise exception 'Complete el oficio y los seis integrantes de la propuesta DEC.' using errcode='22023'; end if;
  end if;
  select version into previa from xped_acceso.evaluadores_expediente where expediente=registro and seccion=bloque;
  if previa is distinct from revision then raise serialization_failure; end if;
  insert into xped_acceso.evaluadores_expediente as v(expediente,seccion,contenido) values(registro,bloque,ficha)
  on conflict(expediente,seccion) do update set contenido=excluded.contenido,version=v.version+1 returning contenido into guardado;
  if bloque='propuesta' then
    update public.datos set presidente_titular_dec=guardado->>'integrante_0',
      dni_1=guardado->>'dni_0',
      dependencia_titular_dec=guardado->>'dependencia_0',
      presidente_suplente_dec=guardado->>'integrante_1',
      dni_2=guardado->>'dni_1',
      dependencia_suplente_dec=guardado->>'dependencia_1',
      primer_miembro_titular=guardado->>'integrante_2',
      dni_3=guardado->>'dni_2',
      dependencia_primer_miembro_titular=guardado->>'dependencia_2',
      primer_miembro_suplente=guardado->>'integrante_3',
      dni_4=guardado->>'dni_3',
      dependencia_primer_miembro_suplente=guardado->>'dependencia_3',
      segundo_miembro_titular=guardado->>'integrante_4',
      dni_5=guardado->>'dni_4',
      dependencia_segundo_miembro_titular=guardado->>'dependencia_4',
      segundo_miembro_suplente=guardado->>'integrante_5',
      dni_6=guardado->>'dni_5',
      dependencia_segundo_miembro_suplente=guardado->>'dependencia_5',tipo_evaluadores='COMITÉ' where id=registro;
  else
    update public.datos set tipo_evaluadores='COMITÉ' where id=registro and tipo_evaluadores is distinct from 'COMITÉ';
  end if;
  if previa is null then
   update public.datos set etapa_seleccion=case when bloque='propuesta' then 'COMITE' else 'SOLIC-COMITE-AU' end, fecha_estado=(statement_timestamp() at time zone 'America/Lima')::date, version_ficha=version_ficha+1 where id=registro
   returning jsonb_build_object('etapa_seleccion',etapa_seleccion,'fecha_estado',fecha_estado,'version_ficha',version_ficha) into estado_actualizado;
  end if;
 end if;
 select jsonb_build_object(
   'integrante_0',d.presidente_titular_dec,
   'dni_0',d.dni_1,
   'dependencia_0',d.dependencia_titular_dec,
   'integrante_1',d.presidente_suplente_dec,
   'dni_1',d.dni_2,
   'dependencia_1',d.dependencia_suplente_dec,
   'integrante_2',d.primer_miembro_titular,
   'dni_2',d.dni_3,
   'dependencia_2',d.dependencia_primer_miembro_titular,
   'integrante_3',d.primer_miembro_suplente,
   'dni_3',d.dni_4,
   'dependencia_3',d.dependencia_primer_miembro_suplente,
   'integrante_4',d.segundo_miembro_titular,
   'dni_4',d.dni_5,
   'dependencia_4',d.dependencia_segundo_miembro_titular,
   'integrante_5',d.segundo_miembro_suplente,
   'dni_5',d.dni_6,
   'dependencia_5',d.dependencia_segundo_miembro_suplente) into miembros from public.datos d where id=registro;
 return jsonb_build_object('miembros',miembros) || coalesce((select jsonb_object_agg(seccion,jsonb_build_object('ficha',case when seccion='propuesta' then contenido||miembros else contenido end,'version',version)) from xped_acceso.evaluadores_expediente where expediente=registro),'{}'::jsonb) || case when estado_actualizado is null then '{}'::jsonb else jsonb_build_object('expediente',estado_actualizado) end;
end $function$
;
CREATE OR REPLACE FUNCTION public.panel_procedimientos(token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p record; inicial_actual text; sigla_actual text;
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 select u.iniciales,e.siglas into strict inicial_actual,sigla_actual
 from public.usuarios u join public.entidad e on e.ruc=u.ruc
 where u.id=p.perfil and e.ruc=p.entidad;
 return jsonb_build_object('nombre',p.nombre,'entidad',sigla_actual,
 'iniciales',inicial_actual,'ruc',p.entidad,
 'registros',(select coalesce(jsonb_agg(to_jsonb(f) order by f.id desc),'[]') from
 (select id,tipo_evaluadores,version_ficha,anio_expediente,tipo_procedimiento,tipo_procedimiento_abr,nro_procedimiento,objeto_contractual,fuente_f,nomenclatura,convocatoria,cuantia,denominacion,nro_rq,plazo_entrega,fecha_recepcion,meta,nro_ref_pac,req_prog_pac,etapa_seleccion,fecha_estado from public.datos where creador_id=p.perfil and entidad_ruc=p.entidad
 and upper(btrim(ini))=upper(btrim(inicial_actual))
 and upper(btrim(sigla))=upper(btrim(sigla_actual))) f)) || xped_acceso.catalogos_ficha(p.entidad);
end $function$
;
notify pgrst, 'reload schema';