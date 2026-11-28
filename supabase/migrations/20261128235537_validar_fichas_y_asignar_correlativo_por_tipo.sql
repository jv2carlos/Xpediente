create function public.dni_ficha_usuario(token text,perfil integer,entidad text) returns text language plpgsql stable security definer set search_path='' as $$
declare valor text;
begin perform xped_acceso.validar_gestion_usuario(token);
select u.nro_dni into strict valor from public.usuarios u where u.id=perfil and u.ruc=entidad;
return valor;end $$;
revoke all on function public.dni_ficha_usuario(text,integer,text) from public,anon,authenticated;
grant execute on function public.dni_ficha_usuario(text,integer,text) to anon,authenticated;
create function xped_acceso.normalizar_ficha_usuario() returns trigger language plpgsql set search_path='' as $$
begin
 if new.nro_dni is null or new.nro_dni !~ '^[0-9]{8}$' then raise invalid_parameter_value;end if;
 new.nombre_usuario:=upper(trim(new.nombre_usuario));new.iniciales:=upper(trim(new.iniciales));return new;
end $$;
create trigger normalizar_ficha_usuario before insert or update of nombre_usuario,iniciales,nro_dni on public.usuarios for each row execute function xped_acceso.normalizar_ficha_usuario();
create table xped_acceso.convocatorias(orden integer primary key, nombre text not null unique);
insert into xped_acceso.convocatorias values (1,'PRIMERA'),(2,'SEGUNDA'),(3,'TERCERA'),(4,'CUARTA'),(5,'QUINTA'),(6,'SEXTA'),(7,'SETIMA'),(8,'OCTAVA'),(9,'NOVENA'),(10,'DECIMA');
create table xped_acceso.programacion_pac(valor text primary key);
insert into xped_acceso.programacion_pac values ('SI'),('NO');
create function xped_acceso.catalogos_ficha(ruc_entidad text) returns jsonb language sql stable set search_path='' as $$
select jsonb_build_object(
'tipos',(select jsonb_object_agg(tipo_procedimiento,tipo_procedimiento_abr order by id) from public.tipo_procedimientos where tipo_procedimiento is not null),
'orden_tipos',(select jsonb_agg(tipo_procedimiento order by id) from public.tipo_procedimientos where tipo_procedimiento is not null),
'objetos',(select jsonb_agg(objetoconv order by id) from public.objeto_conv),
'fuentes',(select jsonb_agg(f_financiamiento order by id) from public.f_financ),
'nomenclaturas',(select coalesce((select jsonb_agg(n.nomenclatura order by n.id) from public.nomenclaturas n where split_part(upper(n.nomenclatura),'-',1)=upper(e.siglas)),jsonb_build_array(e.siglas)) from public.entidad e where e.ruc=ruc_entidad),
'convocatorias',(select jsonb_agg(nombre order by orden) from xped_acceso.convocatorias),
'pac',(select jsonb_agg(valor order by valor desc) from xped_acceso.programacion_pac))
$$;
revoke all on function xped_acceso.catalogos_ficha(text) from public,anon,authenticated;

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
 'iniciales',inicial_actual,
 'registros',(select coalesce(jsonb_agg(to_jsonb(f) order by f.id desc),'[]') from
 (select id,version_ficha,tipo_procedimiento,tipo_procedimiento_abr,nro_procedimiento,objeto_contractual,fuente_f,nomenclatura,convocatoria,cuantia,denominacion,nro_rq,plazo_entrega,fecha_recepcion,meta,nro_ref_pac,req_prog_pac,etapa_seleccion,fecha_ccp_aprobado,nro_ccp_siaf from public.datos where creador_id=p.perfil and entidad_ruc=p.entidad
 and upper(btrim(ini))=upper(btrim(inicial_actual))
 and upper(btrim(sigla))=upper(btrim(sigla_actual))) f)) || xped_acceso.catalogos_ficha(p.entidad);
end $function$;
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
 if exists(select from unnest(array[d.tipo_procedimiento::text,d.objeto_contractual::text,d.fuente_f::text,d.nomenclatura::text,d.convocatoria::text,d.cuantia::text,d.denominacion::text,d.nro_rq::text,d.plazo_entrega::text,d.fecha_recepcion::text,d.meta::text,d.nro_ref_pac::text,d.req_prog_pac::text,d.etapa_seleccion::text,d.fecha_ccp_aprobado::text,d.nro_ccp_siaf::text]) valor where nullif(trim(valor),'') is null)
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
   update public.tipo_procedimientos t set nroproceso=greatest(coalesce(t.nroproceso,1),
      coalesce((select max(x.nro_procedimiento)+1 from public.datos x where upper(trim(x.tipo_procedimiento)) in (upper(t.tipo_procedimiento),upper(t.tipo_procedimiento_abr)) or upper(trim(x.tipo_procedimiento_abr))=upper(t.tipo_procedimiento_abr)),1))+1
   where t.tipo_procedimiento=d.tipo_procedimiento returning t.nroproceso-1,t.tipo_procedimiento_abr into strict d.nro_procedimiento,d.tipo_procedimiento_abr;
 else
   d.nro_procedimiento:=anterior.nro_procedimiento;
   d.tipo_procedimiento_abr:=anterior.tipo_procedimiento_abr;
 end if;
 if registro is null then
 if solicitud is null then raise exception 'Falta solicitud'; end if;
 insert into public.datos(creador_id,entidad_ruc,nombre_usuario,ini,solicitud_alta,tipo_procedimiento,tipo_procedimiento_abr,nro_procedimiento,objeto_contractual,fuente_f,nomenclatura,convocatoria,cuantia,denominacion,nro_rq,plazo_entrega,fecha_recepcion,meta,nro_ref_pac,req_prog_pac,etapa_seleccion,fecha_ccp_aprobado,nro_ccp_siaf)
 values(p.perfil,p.entidad,p.nombre,inicial,solicitud,d.tipo_procedimiento,d.tipo_procedimiento_abr,d.nro_procedimiento,d.objeto_contractual,d.fuente_f,d.nomenclatura,d.convocatoria,d.cuantia,d.denominacion,d.nro_rq,d.plazo_entrega,d.fecha_recepcion,d.meta,d.nro_ref_pac,d.req_prog_pac,d.etapa_seleccion,d.fecha_ccp_aprobado,d.nro_ccp_siaf)
 on conflict(solicitud_alta) do nothing returning id into resultado;
 if resultado is null then select id into strict resultado from public.datos where solicitud_alta=solicitud and creador_id=p.perfil and entidad_ruc=p.entidad; end if;
 else
 update public.datos set tipo_procedimiento=d.tipo_procedimiento,tipo_procedimiento_abr=d.tipo_procedimiento_abr,nro_procedimiento=d.nro_procedimiento,objeto_contractual=d.objeto_contractual,fuente_f=d.fuente_f,nomenclatura=d.nomenclatura,convocatoria=d.convocatoria,cuantia=d.cuantia,denominacion=d.denominacion,nro_rq=d.nro_rq,plazo_entrega=d.plazo_entrega,fecha_recepcion=d.fecha_recepcion,meta=d.meta,nro_ref_pac=d.nro_ref_pac,req_prog_pac=d.req_prog_pac,etapa_seleccion=d.etapa_seleccion,fecha_ccp_aprobado=d.fecha_ccp_aprobado,nro_ccp_siaf=d.nro_ccp_siaf,version_ficha=version_ficha+1
 where id=registro and creador_id=p.perfil and entidad_ruc=p.entidad and version_ficha=version_leida returning id into resultado;
 if resultado is null then raise exception 'Registro no disponible o modificado'; end if;
 end if;
 return resultado;
end $function$
;