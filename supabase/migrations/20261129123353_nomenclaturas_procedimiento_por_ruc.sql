alter table public.nomenclatura add column ruc text references public.entidad(ruc) on update cascade on delete cascade,
 add column uso text not null default 'informe' check(uso in ('informe','procedimiento'));
update public.nomenclatura n set ruc=(select e.ruc from public.entidad e where right(upper(trim(n.nomencl)),length(trim(e.siglas))+1)='-'||upper(trim(e.siglas)));
alter table public.nomenclatura alter column ruc set not null;
create unique index nomenclatura_procedimiento_por_entidad on public.nomenclatura(ruc,upper(trim(nomencl))) where uso='procedimiento';
select setval(pg_get_serial_sequence('public.nomenclatura','id'),greatest(coalesce(max(id),1),nextval(pg_get_serial_sequence('public.nomenclatura','id')))) from public.nomenclatura;
insert into public.nomenclatura(ruc,nomencl,uso)
select e.ruc,n.nomenclatura,'procedimiento' from public.nomenclaturas n join public.entidad e on upper(trim(e.siglas))=split_part(upper(trim(n.nomenclatura)),'-',1)
on conflict do nothing;
insert into public.nomenclatura(ruc,nomencl,uso)
select e.ruc,e.siglas,'procedimiento' from public.entidad e where not exists(select from public.nomenclatura n where n.ruc=e.ruc and n.uso='procedimiento');
CREATE OR REPLACE FUNCTION xped_acceso.catalogos_ficha(ruc_entidad text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
select jsonb_build_object(
'tipos',(select jsonb_object_agg(tipo_procedimiento,tipo_procedimiento_abr order by id) from public.tipo_procedimientos where tipo_procedimiento is not null),
'orden_tipos',(select jsonb_agg(tipo_procedimiento order by id) from public.tipo_procedimientos where tipo_procedimiento is not null),
'objetos',(select jsonb_agg(objetoconv order by id) from public.objeto_conv),
'fuentes',(select jsonb_agg(f_financiamiento order by id) from public.f_financ),
'nomenclaturas',(select coalesce(jsonb_agg(n.nomencl order by n.nomencl),'[]'::jsonb) from public.nomenclatura n where n.ruc=ruc_entidad and n.uso='procedimiento'),
'convocatorias',(select jsonb_agg(nombre order by orden) from xped_acceso.convocatorias),
'pac',(select jsonb_agg(valor order by valor desc) from xped_acceso.programacion_pac))
$function$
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
 (select id,version_ficha,tipo_procedimiento,tipo_procedimiento_abr,nro_procedimiento,objeto_contractual,fuente_f,nomenclatura,convocatoria,cuantia,denominacion,nro_rq,plazo_entrega,fecha_recepcion,meta,nro_ref_pac,req_prog_pac,etapa_seleccion,fecha_estado from public.datos where creador_id=p.perfil and entidad_ruc=p.entidad
 and upper(btrim(ini))=upper(btrim(inicial_actual))
 and upper(btrim(sigla))=upper(btrim(sigla_actual))) f)) || xped_acceso.catalogos_ficha(p.entidad);
end $function$
;
create function public.crear_nomenclatura_procedimiento(token text, nombre text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare p record; valor text:=upper(trim(nombre));
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 if nullif(valor,'') is null or length(valor)>150 then raise invalid_parameter_value;end if;
 insert into public.nomenclatura(ruc,nomencl,uso) values(p.entidad,valor,'procedimiento') on conflict do nothing;
 select nomencl into strict valor from public.nomenclatura n where n.ruc=p.entidad and n.uso='procedimiento' and upper(trim(n.nomencl))=valor;
 return jsonb_build_object('nombre',valor,'opciones',xped_acceso.catalogos_ficha(p.entidad)->'nomenclaturas');
end $$;
revoke all on function public.crear_nomenclatura_procedimiento(text,text) from public;
grant execute on function public.crear_nomenclatura_procedimiento(text,text) to anon,authenticated;
