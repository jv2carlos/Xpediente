create table xped_acceso.nomenclatura_solicitud_comite (
 id bigint generated always as identity primary key,
 ruc text not null references public.entidad(ruc) on update cascade on delete cascade,
 nombre text not null, unique(ruc,nombre)
);
revoke all on xped_acceso.nomenclatura_solicitud_comite from public,anon,authenticated;
alter table xped_acceso.evaluadores_expediente add column nomenclatura_comite_id bigint references xped_acceso.nomenclatura_solicitud_comite(id) on delete restrict;
create index evaluadores_nomenclatura_comite_id on xped_acceso.evaluadores_expediente(nomenclatura_comite_id);
CREATE OR REPLACE FUNCTION xped_acceso.normalizar_evaluador()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare campo text; valor text; entidad text; nombre text; anio text;
begin
 if coalesce(new.contenido->>'oficio','') !~ '^[0-9]+$' then raise exception 'Ingrese solo números en Oficio' using errcode='22023'; end if;
 select entidad_ruc into strict entidad from public.datos where id=new.expediente;
 for campo,valor in select key,value from jsonb_each_text(new.contenido - '_catalogo') loop
   new.contenido:=jsonb_set(new.contenido,array[campo],to_jsonb(upper(trim(valor))));
 end loop;
 anio:=to_char(statement_timestamp() at time zone 'America/Lima','YYYY');
 if tg_op='UPDATE' then anio:=coalesce(old.contenido->>'anio_nomenclatura',anio);end if;
 new.contenido:=new.contenido-'anio_nomenclatura'-'nomenclatura';
 new.nomenclatura_dec_id:=null;
 new.nomenclatura_comite_id:=null;
 for campo,valor in select key,value from jsonb_each_text(coalesce(new.contenido->'_catalogo','{}')) loop
   if campo='nomenclatura_comite' and new.seccion='comite' then
     select n.id,n.nombre into strict new.nomenclatura_comite_id,nombre from xped_acceso.nomenclatura_solicitud_comite n where n.ruc=entidad and n.id=valor::bigint for key share;
     new.contenido:=new.contenido||jsonb_build_object('nomenclatura',nombre,'anio_nomenclatura',anio);
     continue;
   end if;
   if campo='nomenclatura_dec' and new.seccion='propuesta' then
     select n.id,n.nombre into strict new.nomenclatura_dec_id,nombre from xped_acceso.nomenclatura_solicitud_evaluadores_dec n where n.ruc=entidad and n.id=valor::bigint for key share;
     new.contenido:=new.contenido||jsonb_build_object('nomenclatura',nombre,'anio_nomenclatura',anio);
     continue;
   end if;
   if campo='nomenclatura' and new.seccion='propuesta' then raise invalid_parameter_value; end if;
   if campo not in ('nomenclatura','destino','solicitante','area') and campo !~ '^dependencia_[0-5]$' then raise invalid_parameter_value; end if;
   select upper(k.nombre) into strict nombre from xped_acceso.catalogo_certificacion k where k.ruc=entidad and k.id=valor::bigint and k.clase=case when campo='nomenclatura' then 'nomenclatura' else 'dependencia' end for key share;
   if campo='nomenclatura' then
    nombre:=anio||'-'||regexp_replace(nombre,'^[12][0-9]{3}[[:space:]]*-[[:space:]]*','');
    new.contenido:=jsonb_set(new.contenido,'{anio_nomenclatura}',to_jsonb(anio));
   end if;
   new.contenido:=jsonb_set(new.contenido,array[campo],to_jsonb(nombre));
 end loop;
 return new;
end $function$
;
CREATE OR REPLACE FUNCTION xped_acceso.vincular_catalogos_evaluador()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 delete from xped_acceso.evaluador_catalogo_usado where expediente=new.expediente and seccion=new.seccion;
 insert into xped_acceso.evaluador_catalogo_usado select new.expediente,new.seccion,key,value::bigint from jsonb_each_text(coalesce(new.contenido->'_catalogo','{}')) where key not in ('nomenclatura_dec','nomenclatura_comite');
 return null;
end $function$
;
CREATE OR REPLACE FUNCTION public.gestionar_nomenclatura_comite(token text, entidad text, accion text, registro bigint, anterior text, valor text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p record; item xped_acceso.nomenclatura_solicitud_comite%rowtype;
 nombre_nuevo text:=btrim(regexp_replace(upper(btrim(valor)),'^([12][0-9]{3}[[:space:]]*-[[:space:]]*)+',''));
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 if entidad is distinct from p.entidad then raise insufficient_privilege;end if;
 if accion is null or accion not in ('listar','crear','editar','eliminar') then raise invalid_parameter_value;end if;
 if accion in ('crear','editar') and (nullif(nombre_nuevo,'') is null or length(nombre_nuevo)>500) then raise invalid_parameter_value;end if;
 if accion in ('editar','eliminar') then
 select * into item from xped_acceso.nomenclatura_solicitud_comite where ruc=entidad and id=registro for update;
 if not found or item.nombre is distinct from anterior then raise serialization_failure;end if;
 end if;
 if accion='crear' then
 insert into xped_acceso.nomenclatura_solicitud_comite(ruc,nombre) values(entidad,nombre_nuevo) returning * into item;
 elsif accion='editar' then
 update xped_acceso.nomenclatura_solicitud_comite set nombre=nombre_nuevo where id=item.id;
 elsif accion='eliminar' then
 delete from xped_acceso.nomenclatura_solicitud_comite where id=item.id;
 end if;
 return jsonb_build_object('id',item.id,'filas',coalesce((select jsonb_agg(jsonb_build_object('id',n.id,'nombre',n.nombre) order by n.nombre) from xped_acceso.nomenclatura_solicitud_comite n where n.ruc=entidad),'[]'::jsonb));
end $function$
;
revoke all on function public.gestionar_nomenclatura_comite(text,text,text,bigint,text,text) from public;
grant execute on function public.gestionar_nomenclatura_comite(text,text,text,bigint,text,text) to anon,authenticated;