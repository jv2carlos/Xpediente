-- Catálogo común por RUC para Certificación y Evaluadores.
alter table xped_acceso.catalogo_certificacion set schema public;
alter table public.catalogo_certificacion rename to dependencias;
alter table public.dependencias alter column clase set default 'dependencia';
revoke all on public.dependencias from public, anon, authenticated;
revoke all on sequence public.catalogo_certificacion_id_seq from public, anon, authenticated;
CREATE OR REPLACE FUNCTION xped_acceso.vincular_catalogo_certificacion()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare entidad_doc text;
begin
 select entidad_ruc into strict entidad_doc from public.datos where id=new.expediente;
 select id into strict new.nomenclatura_id from public.nomenclatura where ruc=entidad_doc and uso='certificacion' and upper(nomencl)=upper(trim(new.nomenclatura));
 select id into strict new.destino_id from public.dependencias where ruc=entidad_doc and clase='dependencia' and upper(nombre)=upper(trim(new.destino));
 select id into strict new.solicitante_id from public.dependencias where ruc=entidad_doc and clase='dependencia' and upper(nombre)=upper(trim(new.solicitante));
 return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.crear_opcion_certificacion(token text, entidad text, tipo text, valor text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p record; resultado text;
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 if entidad is distinct from p.entidad and not p.gestion_entidades then raise insufficient_privilege; end if;
 if tipo not in ('nomenclatura','dependencia') or tipo is null or nullif(trim(valor),'') is null or length(trim(valor))>500 then raise invalid_parameter_value;end if;
 if tipo='nomenclatura' then
   insert into public.nomenclatura(ruc,nomencl,areas,uso) values(entidad,upper(trim(valor)),'DEC','certificacion') on conflict do nothing;
 else
 insert into public.dependencias(ruc,clase,nombre) values(entidad,tipo,upper(trim(valor))) on conflict do nothing;
 end if;
 select nombre into strict resultado from xped_acceso.opciones_certificacion where ruc=entidad and clase=tipo and upper(nombre)=upper(trim(valor));
 return resultado;
end $function$
;

CREATE OR REPLACE FUNCTION public.gestionar_catalogo_certificacion(token text, entidad text, tipo text, accion text DEFAULT 'listar'::text, registro bigint DEFAULT NULL::bigint, anterior text DEFAULT NULL::text, valor text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p record; item public.dependencias%rowtype; nuevo text:=upper(trim(valor));
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 if entidad is distinct from p.entidad and not p.gestion_entidades then raise insufficient_privilege; end if;
 if tipo is null or tipo not in ('nomenclatura','dependencia') or accion is null or accion not in ('listar','crear','editar','eliminar') then raise invalid_parameter_value;end if;
 if accion in ('crear','editar') and (nullif(nuevo,'') is null or length(nuevo)>500) then raise invalid_parameter_value;end if;
 if accion in ('editar','eliminar') then
   if tipo='nomenclatura' then
     select n.id,n.nomencl into item.id,item.nombre from public.nomenclatura n where n.id=registro and n.ruc=entidad and n.uso='certificacion' for update;
   else
     select * into item from public.dependencias k where k.id=registro and k.ruc=entidad and k.clase=tipo for update;
   end if;
   if not found or item.nombre is distinct from anterior then raise exception 'El registro cambió. Vuelva a cargar el catálogo.' using errcode='40001';end if;
 end if;
 if accion='crear' then
   if tipo='nomenclatura' then
     insert into public.nomenclatura(ruc,nomencl,areas,uso) values(entidad,nuevo,'DEC','certificacion') returning id into item.id;
   else
   insert into public.dependencias(ruc,clase,nombre) values(entidad,tipo,nuevo) returning * into item;
   end if;
 elsif accion='editar' and item.nombre is distinct from nuevo then
   if tipo='nomenclatura' then
     update public.nomenclatura set nomencl=nuevo where id=registro;
     update xped_acceso.certificaciones set nomenclatura=nuevo,version=version+1 where nomenclatura_id=registro;
   else
     update public.dependencias set nombre=nuevo where id=registro;
     update xped_acceso.certificaciones set destino=case when destino_id=registro then nuevo else destino end,
       solicitante=case when solicitante_id=registro then nuevo else solicitante end,version=version+1 where registro in (destino_id,solicitante_id);
   end if;
 elsif accion='eliminar' then
   if tipo='nomenclatura' then delete from public.nomenclatura where id=registro;
   else delete from public.dependencias where id=registro; end if;
 end if;
 return jsonb_build_object('id',item.id,'filas',coalesce((select jsonb_agg(jsonb_build_object('id',k.id,'nombre',k.nombre) order by k.nombre) from xped_acceso.opciones_certificacion k where k.ruc=entidad and k.clase=tipo),'[]'::jsonb));
end $function$
;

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
 new.nomenclatura_comite_id:=null;
 -- Las dependencias escritas en las filas de integrantes también pertenecen al catálogo.
 if new.seccion='propuesta' then
   for campo,valor in select key,value from jsonb_each_text(new.contenido)
     where key ~ '^dependencia_[0-5]$' and nullif(btrim(value),'') is not null
       and not (coalesce(new.contenido->'_catalogo','{}'::jsonb) ? key)
     order by value,key
   loop
     insert into public.dependencias(ruc,nombre) values(entidad,valor)
       on conflict do nothing;
     select k.id into strict dependencia_id from public.dependencias k
       where k.ruc=entidad and k.clase='dependencia' and upper(k.nombre)=valor for key share;
     new.contenido:=jsonb_set(new.contenido,'{_catalogo}',coalesce(new.contenido->'_catalogo','{}'::jsonb)||jsonb_build_object(campo,dependencia_id));
   end loop;
 end if;
 for campo,valor in select key,value from jsonb_each_text(coalesce(new.contenido->'_catalogo','{}')) loop
   if campo='nomenclatura_comite' and new.seccion='comite' then
     select n.id,n.nomencl into strict new.nomenclatura_comite_id,nombre from public.nomenclatura n where n.uso='comite_au' and n.ruc=entidad and n.id=valor::bigint for key share;
     new.contenido:=new.contenido||jsonb_build_object('nomenclatura',nombre,'anio_nomenclatura',anio);
     continue;
   end if;
   if campo='nomenclatura_dec' and new.seccion='propuesta' then
     select n.id,n.nomencl into strict new.nomenclatura_dec_id,nombre from public.nomenclatura n where n.uso='evaluadores_dec' and n.ruc=entidad and n.id=valor::bigint for key share;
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

notify pgrst, 'reload schema';