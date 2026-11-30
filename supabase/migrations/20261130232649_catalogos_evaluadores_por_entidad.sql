create table xped_acceso.evaluador_catalogo_usado (
 expediente integer not null, seccion text not null, campo text not null,
 catalogo_id bigint not null references xped_acceso.catalogo_certificacion(id) on delete restrict,
 primary key(expediente,seccion,campo),
 foreign key(expediente,seccion) references xped_acceso.evaluadores_expediente on delete cascade
);
create index evaluador_catalogo_usado_id on xped_acceso.evaluador_catalogo_usado(catalogo_id);
revoke all on xped_acceso.evaluador_catalogo_usado from public,anon,authenticated;
create function xped_acceso.normalizar_evaluador() returns trigger language plpgsql set search_path='' as $$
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
 for campo,valor in select key,value from jsonb_each_text(coalesce(new.contenido->'_catalogo','{}')) loop
   if campo not in ('nomenclatura','destino','solicitante','area') and campo !~ '^dependencia_[0-5]$' then raise invalid_parameter_value; end if;
   select upper(k.nombre) into strict nombre from xped_acceso.catalogo_certificacion k where k.ruc=entidad and k.id=valor::bigint and k.clase=case when campo='nomenclatura' then 'nomenclatura' else 'dependencia' end for key share;
   if campo='nomenclatura' then
    nombre:=anio||'-'||regexp_replace(nombre,'^[12][0-9]{3}[[:space:]]*-[[:space:]]*','');
    new.contenido:=jsonb_set(new.contenido,'{anio_nomenclatura}',to_jsonb(anio));
   end if;
   new.contenido:=jsonb_set(new.contenido,array[campo],to_jsonb(nombre));
 end loop;
 return new;
end $$;
create trigger normalizar_evaluador before insert or update on xped_acceso.evaluadores_expediente for each row execute function xped_acceso.normalizar_evaluador();
create function xped_acceso.vincular_catalogos_evaluador() returns trigger language plpgsql set search_path='' as $$
begin
 delete from xped_acceso.evaluador_catalogo_usado where expediente=new.expediente and seccion=new.seccion;
 insert into xped_acceso.evaluador_catalogo_usado select new.expediente,new.seccion,key,value::bigint from jsonb_each_text(coalesce(new.contenido->'_catalogo','{}'));
 return null;
end $$;
create trigger vincular_catalogos_evaluador after insert or update on xped_acceso.evaluadores_expediente for each row execute function xped_acceso.vincular_catalogos_evaluador();