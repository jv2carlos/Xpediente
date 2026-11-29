lock table public.entidad, public.tipo_procedimientos in share row exclusive mode;
create table xped_acceso.plantilla_tipos_procedimiento (
 orden integer primary key, nombre text not null unique, abreviatura text not null unique
);
insert into xped_acceso.plantilla_tipos_procedimiento(orden,nombre,abreviatura)
 select id,tipo_procedimiento,tipo_procedimiento_abr from public.tipo_procedimientos;
alter table public.tipo_procedimientos add column ruc text references public.entidad(ruc) on update cascade on delete cascade;
-- Las filas originales proceden del catálogo de la UNSAAC.
update public.tipo_procedimientos set ruc='20172474501';
alter table public.tipo_procedimientos alter column ruc set not null,
 alter column nroproceso set default 0, alter column nroproceso set not null,
 add constraint tipo_procedimiento_por_ruc unique(ruc,tipo_procedimiento),
 add constraint abreviatura_procedimiento_por_ruc unique(ruc,tipo_procedimiento_abr),
 add constraint contador_no_negativo check(nroproceso>=0);
select setval(pg_get_serial_sequence('public.tipo_procedimientos','id'),
 greatest(coalesce(max(id),1),nextval(pg_get_serial_sequence('public.tipo_procedimientos','id')))) from public.tipo_procedimientos;
insert into public.tipo_procedimientos(ruc,tipo_procedimiento,tipo_procedimiento_abr,nroproceso)
 select e.ruc,p.nombre,p.abreviatura,0 from public.entidad e cross join xped_acceso.plantilla_tipos_procedimiento p
 order by e.ruc,p.orden on conflict(ruc,tipo_procedimiento) do nothing;
-- Conserva la numeración histórica, incluidos los expedientes importados sin RUC.
update public.tipo_procedimientos t set nroproceso=greatest(t.nroproceso,coalesce((
 select max(d.nro_procedimiento)+1 from public.datos d
 where (d.entidad_ruc=t.ruc or (d.entidad_ruc is null and t.ruc='20172474501' and upper(trim(d.sigla))='UNSAAC'))
 and (upper(trim(d.tipo_procedimiento)) in (upper(t.tipo_procedimiento),upper(t.tipo_procedimiento_abr))
 or upper(trim(d.tipo_procedimiento_abr))=upper(t.tipo_procedimiento_abr))),0));
create function xped_acceso.iniciar_tipos_entidad() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.tipo_procedimientos(ruc,tipo_procedimiento,tipo_procedimiento_abr,nroproceso)
 select new.ruc,nombre,abreviatura,0 from xped_acceso.plantilla_tipos_procedimiento order by orden;
 return new;
end $$;
create trigger iniciar_tipos_entidad after insert on public.entidad for each row execute function xped_acceso.iniciar_tipos_entidad();
CREATE OR REPLACE FUNCTION xped_acceso.catalogos_ficha(ruc_entidad text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
select jsonb_build_object(
'tipos',(select jsonb_object_agg(tipo_procedimiento,tipo_procedimiento_abr order by id) from public.tipo_procedimientos where ruc=ruc_entidad and tipo_procedimiento is not null),
'orden_tipos',(select jsonb_agg(tipo_procedimiento order by id) from public.tipo_procedimientos where ruc=ruc_entidad and tipo_procedimiento is not null),
'objetos',(select jsonb_agg(objetoconv order by id) from public.objeto_conv),
'fuentes',(select jsonb_agg(f_financiamiento order by id) from public.f_financ),
'nomenclaturas',(select coalesce(jsonb_agg(n.nomencl order by n.nomencl),'[]'::jsonb) from public.nomenclatura n where n.ruc=ruc_entidad and n.uso='procedimiento'),
'convocatorias',(select jsonb_agg(nombre order by orden) from xped_acceso.convocatorias),
'pac',(select jsonb_agg(valor order by valor desc) from xped_acceso.programacion_pac))
$function$
;
CREATE OR REPLACE FUNCTION public.guardar_procedimiento(token text, ficha jsonb, registro integer, version_leida integer, solicitud uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p record; d public.datos%rowtype; resultado integer; inicial text; anterior public.datos%rowtype; catalogos jsonb;
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 select iniciales into strict inicial from public.usuarios where id=p.perfil;
 select * into d from jsonb_populate_record(null::public.datos,ficha);
 if registro is null then
   if solicitud is null then raise invalid_parameter_value;end if;
   perform pg_advisory_xact_lock(hashtextextended(solicitud::text,0));
   select id into resultado from public.datos where solicitud_alta=solicitud and creador_id=p.perfil and entidad_ruc=p.entidad;
   if found then return resultado;end if;
 else
   select * into strict anterior from public.datos where id=registro and creador_id=p.perfil and entidad_ruc=p.entidad and version_ficha=version_leida for update;
 end if;
 if exists(select from unnest(array[d.tipo_procedimiento::text,d.objeto_contractual::text,d.fuente_f::text,d.nomenclatura::text,d.convocatoria::text,d.cuantia::text,d.denominacion::text,d.nro_rq::text,d.plazo_entrega::text,d.fecha_recepcion::text,d.meta::text,d.nro_ref_pac::text,d.req_prog_pac::text]) valor where nullif(trim(valor),'') is null)
 then raise exception 'Complete todos los campos' using errcode='22023';end if;
 if d.cuantia<0 or d.cuantia::text in ('NaN','Infinity','-Infinity') or d.cuantia<>round(d.cuantia,2) then raise invalid_parameter_value;end if;
 catalogos:=xped_acceso.catalogos_ficha(p.entidad);
 if (d.tipo_procedimiento is distinct from anterior.tipo_procedimiento and not ((catalogos->'tipos') ? d.tipo_procedimiento))
 or (d.objeto_contractual is distinct from anterior.objeto_contractual and not ((catalogos->'objetos') ? d.objeto_contractual))
 or (d.fuente_f is distinct from anterior.fuente_f and not ((catalogos->'fuentes') ? d.fuente_f))
 or (d.nomenclatura is distinct from anterior.nomenclatura and not ((catalogos->'nomenclaturas') ? d.nomenclatura))
 or (d.convocatoria is distinct from anterior.convocatoria and not ((catalogos->'convocatorias') ? d.convocatoria))
 or (d.req_prog_pac is distinct from anterior.req_prog_pac and not ((catalogos->'pac') ? d.req_prog_pac)) then raise exception 'Opción fuera del catálogo' using errcode='22023';end if;
 if registro is null or d.tipo_procedimiento is distinct from anterior.tipo_procedimiento or anterior.nro_procedimiento is null then
   update public.tipo_procedimientos t
   set nroproceso=greatest(t.nroproceso,coalesce((
     select max(x.nro_procedimiento)+1 from public.datos x where x.entidad_ruc=p.entidad and
       (upper(trim(x.tipo_procedimiento)) in (upper(t.tipo_procedimiento),upper(t.tipo_procedimiento_abr))
        or upper(trim(x.tipo_procedimiento_abr))=upper(t.tipo_procedimiento_abr))),0))+1
   where t.ruc=p.entidad and t.tipo_procedimiento=d.tipo_procedimiento
   returning t.nroproceso-1,t.tipo_procedimiento_abr into strict d.nro_procedimiento,d.tipo_procedimiento_abr;
 else
   d.nro_procedimiento:=anterior.nro_procedimiento;
   d.tipo_procedimiento_abr:=anterior.tipo_procedimiento_abr;
 end if;
 if registro is null then
 if solicitud is null then raise exception 'Falta solicitud'; end if;
 insert into public.datos(creador_id,entidad_ruc,nombre_usuario,ini,solicitud_alta,tipo_procedimiento,tipo_procedimiento_abr,nro_procedimiento,objeto_contractual,fuente_f,nomenclatura,convocatoria,cuantia,denominacion,nro_rq,plazo_entrega,fecha_recepcion,meta,nro_ref_pac,req_prog_pac,etapa_seleccion,fecha_estado)
 values(p.perfil,p.entidad,p.nombre,inicial,solicitud,d.tipo_procedimiento,d.tipo_procedimiento_abr,d.nro_procedimiento,d.objeto_contractual,d.fuente_f,d.nomenclatura,d.convocatoria,d.cuantia,d.denominacion,d.nro_rq,d.plazo_entrega,d.fecha_recepcion,d.meta,d.nro_ref_pac,d.req_prog_pac,'REGISTRADO',(statement_timestamp() at time zone 'America/Lima')::date)
 on conflict(solicitud_alta) do nothing returning id into resultado;
 if resultado is null then select id into strict resultado from public.datos where solicitud_alta=solicitud and creador_id=p.perfil and entidad_ruc=p.entidad; end if;
 else
 update public.datos set tipo_procedimiento=d.tipo_procedimiento,tipo_procedimiento_abr=d.tipo_procedimiento_abr,nro_procedimiento=d.nro_procedimiento,objeto_contractual=d.objeto_contractual,fuente_f=d.fuente_f,nomenclatura=d.nomenclatura,convocatoria=d.convocatoria,cuantia=d.cuantia,denominacion=d.denominacion,nro_rq=d.nro_rq,plazo_entrega=d.plazo_entrega,fecha_recepcion=d.fecha_recepcion,meta=d.meta,nro_ref_pac=d.nro_ref_pac,req_prog_pac=d.req_prog_pac,etapa_seleccion='REGISTRADO',fecha_estado=(statement_timestamp() at time zone 'America/Lima')::date,version_ficha=version_ficha+1
 where id=registro and creador_id=p.perfil and entidad_ruc=p.entidad and version_ficha=version_leida returning id into resultado;
 if resultado is null then raise exception 'Registro no disponible o modificado'; end if;
 end if;
 return resultado;
end $function$
;
