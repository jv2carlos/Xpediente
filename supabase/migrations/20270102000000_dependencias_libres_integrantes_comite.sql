CREATE OR REPLACE FUNCTION xped_acceso.normalizar_evaluador()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare campo text; valor text; entidad text; nombre text; anio text; dependencia_id bigint;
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
 new.nomenclatura_conformacion_id:=null;
 new.contenido:=new.contenido-'conformacion';
 new.nomenclatura_comite_id:=null;
 if new.seccion='propuesta' then
   new.contenido:=jsonb_set(new.contenido,'{_catalogo}',coalesce((
     select jsonb_object_agg(key,value) from jsonb_each(coalesce(new.contenido->'_catalogo','{}'::jsonb))
     where key !~ '^dependencia_[0-5]$'
   ),'{}'::jsonb));
 end if;
 for campo,valor in select key,value from jsonb_each_text(coalesce(new.contenido->'_catalogo','{}')) loop
   if campo='nomenclatura_comite' and new.seccion='comite' then
     select n.id,n.nomencl into strict new.nomenclatura_comite_id,nombre from public.nomenclatura n where n.areas='DEC' and n.uso in ('evaluadores_dec','evaluadores_AU') and n.ruc=entidad and n.id=valor::bigint for key share;
     new.contenido:=new.contenido||jsonb_build_object('nomenclatura',nombre,'anio_nomenclatura',anio);
     continue;
   end if;
   if campo='nomenclatura_conformacion' and new.seccion='propuesta' then
     select n.id,n.nomencl into strict new.nomenclatura_conformacion_id,nombre from public.nomenclatura n where n.uso='COMITE' and n.ruc=entidad and n.id=valor::bigint for key share;
     new.contenido:=new.contenido||jsonb_build_object('conformacion',nombre);
     continue;
   end if;
   if campo='nomenclatura_dec' and new.seccion='propuesta' then
     select n.id,n.nomencl into strict new.nomenclatura_dec_id,nombre from public.nomenclatura n where n.areas='DEC' and n.uso in ('evaluadores_dec','evaluadores_AU') and n.ruc=entidad and n.id=valor::bigint for key share;
     new.contenido:=new.contenido||jsonb_build_object('nomenclatura',nombre,'anio_nomenclatura',anio);
     continue;
   end if;
   if campo='nomenclatura' and new.seccion='propuesta' then raise invalid_parameter_value; end if;
   if campo not in ('nomenclatura','destino','solicitante','area') and campo !~ '^dependencia_[0-5]$' then raise invalid_parameter_value; end if;
   if campo='nomenclatura' then
     select upper(k.nomencl) into strict nombre from public.nomenclatura k where k.ruc=entidad and k.id=valor::bigint and k.uso='certificacion' for key share;
   else
     select upper(k.nombre) into strict nombre from public.dependencias k where k.ruc=entidad and k.id=valor::bigint and k.clase='dependencia' for key share;
   end if;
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
 insert into xped_acceso.evaluador_catalogo_usado(expediente,seccion,campo,catalogo_id,nomenclatura_id) select new.expediente,new.seccion,key,case when key<>'nomenclatura' then value::bigint end,case when key='nomenclatura' then value::integer end from jsonb_each_text(coalesce(new.contenido->'_catalogo','{}')) where key not in ('nomenclatura_dec','nomenclatura_comite','nomenclatura_conformacion')
 and not (new.seccion='propuesta' and key ~ '^dependencia_[0-5]$');
 return null;
end $function$
;
update xped_acceso.evaluadores_expediente v set contenido=v.contenido
where v.seccion='propuesta' and exists(
 select from jsonb_object_keys(coalesce(v.contenido->'_catalogo','{}'::jsonb)) k
 where k ~ '^dependencia_[0-5]$'
);
delete from xped_acceso.evaluador_catalogo_usado
where seccion='propuesta' and campo ~ '^dependencia_[0-5]$';
delete from public.dependencias
where ruc='20172474501' and clase='dependencia' and upper(trim(nombre))='AU';