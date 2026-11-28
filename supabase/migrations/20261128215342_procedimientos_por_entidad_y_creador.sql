alter table public.datos add column creador_id bigint references public.usuarios(id), add column entidad_ruc text references public.entidad(ruc), add column version_ficha integer not null default 1, add column solicitud_alta uuid unique;
create index datos_entidad_creador on public.datos(entidad_ruc,creador_id,id);
-- Importación de la entidad original. Exige coincidencia de iniciales y nombre.
update public.datos d set creador_id=u.id, entidad_ruc=u.ruc
from public.usuarios u where u.id=59 and u.ruc='20172474501' and upper(u.nombre_usuario)='CARLOS VARGAS'
and upper(trim(d.ini))=upper(trim(u.iniciales)) and upper(trim(d.nombre_usuario)) in ('CARLOS','VARGAS','CARLOS VARGAS')
and split_part(upper(d.nomenclatura),'-',1)='UNSAAC';
create function public.panel_procedimientos(token text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p record;
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 return jsonb_build_object('nombre',p.nombre,'entidad',(select siglas from public.entidad where ruc=p.entidad),
 'iniciales',(select iniciales from public.usuarios where id=p.perfil),
 'registros',(select coalesce(jsonb_agg(to_jsonb(f) order by f.id desc),'[]') from
 (select id,version_ficha,tipo_procedimiento,tipo_procedimiento_abr,nro_procedimiento,objeto_contractual,fuente_f,nomenclatura,convocatoria,cuantia,denominacion,nro_rq,plazo_entrega,fecha_recepcion,meta,nro_ref_pac,req_prog_pac,etapa_seleccion,fecha_ccp_aprobado,nro_ccp_siaf from public.datos where creador_id=p.perfil and entidad_ruc=p.entidad) f),
 'tipos',(select jsonb_object_agg(tipo_procedimiento,tipo_procedimiento_abr) from public.tipo_procedimientos where tipo_procedimiento is not null),
 'objetos',(select jsonb_agg(distinct objetoconv) from public.objeto_conv),
 'fuentes',(select jsonb_agg(distinct f_financiamiento) from public.f_financ),
 'nomenclaturas',(select jsonb_agg(distinct nomenclatura) from public.nomenclaturas where split_part(upper(nomenclatura),'-',1)=(select upper(siglas) from public.entidad where ruc=p.entidad)));
end $$;
create function public.guardar_procedimiento(token text, ficha jsonb, registro integer, version_leida integer, solicitud uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare p record; d public.datos%rowtype; resultado integer; inicial text;
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 select iniciales into strict inicial from public.usuarios where id=p.perfil;
 select * into d from jsonb_populate_record(null::public.datos,ficha);
 if nullif(trim(d.denominacion),'') is null then raise exception 'Falta denominación'; end if;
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
end $$;
revoke all on function public.panel_procedimientos(text),public.guardar_procedimiento(text,jsonb,integer,integer,uuid) from public;
grant execute on function public.panel_procedimientos(text),public.guardar_procedimiento(text,jsonb,integer,integer,uuid) to anon,authenticated;