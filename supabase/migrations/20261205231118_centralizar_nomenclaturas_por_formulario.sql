-- Los formularios guardan sus nomenclaturas en public.nomenclatura, por RUC, área y uso.
-- Las dependencias permanecen en xped_acceso.catalogo_certificacion.
lock table xped_acceso.evaluadores_expediente, xped_acceso.certificaciones, xped_acceso.evaluador_catalogo_usado, xped_acceso.catalogo_certificacion, public.nomenclatura, xped_acceso.nomenclatura_solicitud_evaluadores_dec, xped_acceso.nomenclatura_solicitud_comite in access exclusive mode;
alter table public.nomenclatura drop constraint nomenclatura_uso_check, alter column nomencl type varchar(500),
 add constraint nomenclatura_uso_check check (uso in ('informe','procedimiento','certificacion','evaluadores_dec','comite_au'));
create unique index nomenclatura_formulario_por_entidad on public.nomenclatura(ruc,uso,upper(btrim(nomencl))) where uso in ('certificacion','evaluadores_dec','comite_au');
create temporary table traslado_nomenclaturas(uso text, anterior bigint, nuevo integer, primary key(uso,anterior)) on commit drop;
insert into public.nomenclatura(ruc,nomencl,areas,uso) select ruc,nombre,'DEC','certificacion' from xped_acceso.catalogo_certificacion where clase='nomenclatura';
insert into traslado_nomenclaturas select 'certificacion',o.id,n.id from (select id,ruc,nombre from xped_acceso.catalogo_certificacion where clase='nomenclatura') o join public.nomenclatura n on n.ruc=o.ruc and n.uso='certificacion' and n.nomencl=o.nombre;
insert into public.nomenclatura(ruc,nomencl,areas,uso) select ruc,nombre,'DEC','evaluadores_dec' from xped_acceso.nomenclatura_solicitud_evaluadores_dec ;
insert into traslado_nomenclaturas select 'evaluadores_dec',o.id,n.id from (select id,ruc,nombre from xped_acceso.nomenclatura_solicitud_evaluadores_dec ) o join public.nomenclatura n on n.ruc=o.ruc and n.uso='evaluadores_dec' and n.nomencl=o.nombre;
insert into public.nomenclatura(ruc,nomencl,areas,uso) select ruc,nombre,'AU','comite_au' from xped_acceso.nomenclatura_solicitud_comite ;
insert into traslado_nomenclaturas select 'comite_au',o.id,n.id from (select id,ruc,nombre from xped_acceso.nomenclatura_solicitud_comite ) o join public.nomenclatura n on n.ruc=o.ruc and n.uso='comite_au' and n.nomencl=o.nombre;
alter table xped_acceso.certificaciones drop constraint certificaciones_nomenclatura_id_fkey;
update xped_acceso.certificaciones c set nomenclatura_id=m.nuevo from traslado_nomenclaturas m where m.uso='certificacion' and m.anterior=c.nomenclatura_id;
alter table xped_acceso.certificaciones add foreign key(nomenclatura_id) references public.nomenclatura(id) on delete restrict;
alter table xped_acceso.evaluadores_expediente drop constraint evaluadores_expediente_nomenclatura_dec_id_fkey, drop constraint evaluadores_expediente_nomenclatura_comite_id_fkey;
alter table xped_acceso.evaluador_catalogo_usado alter column catalogo_id drop not null, add column nomenclatura_id integer references public.nomenclatura(id) on delete restrict;
update xped_acceso.evaluador_catalogo_usado u set nomenclatura_id=m.nuevo,catalogo_id=null from traslado_nomenclaturas m where m.uso='certificacion' and u.campo='nomenclatura' and u.catalogo_id=m.anterior;
alter table xped_acceso.evaluador_catalogo_usado add check ((campo='nomenclatura' and nomenclatura_id is not null and catalogo_id is null) or (campo<>'nomenclatura' and catalogo_id is not null and nomenclatura_id is null));
create view xped_acceso.opciones_certificacion with (security_invoker=true) as
 select id,ruc,clase,nombre from xped_acceso.catalogo_certificacion where clase='dependencia' union all
 select id::bigint,ruc,'nomenclatura',nomencl from public.nomenclatura where uso='certificacion';
revoke all on xped_acceso.opciones_certificacion from public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.certificacion_expediente(token text, registro integer, ficha jsonb DEFAULT NULL::jsonb, revision integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p record; d public.datos%rowtype; c xped_acceso.certificaciones%rowtype; solicitud_nueva boolean;
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 select x.* into strict d from public.datos x join public.usuarios u on u.id=p.perfil
 join public.entidad e on e.ruc=p.entidad where x.id=registro and x.creador_id=p.perfil and x.entidad_ruc=p.entidad
 and upper(trim(x.ini))=upper(trim(u.iniciales)) and upper(trim(x.sigla))=upper(trim(e.siglas)) for update of x;
 select * into c from xped_acceso.certificaciones where expediente=registro;
 if ficha is not null then
   if c.version is distinct from revision then raise exception 'La solicitud cambió. Vuelva a abrirla.' using errcode='40001'; end if;
   if exists(select from unnest(array['informe','nomenclatura','fecha','destino','solicitante']) k where nullif(trim(ficha->>k),'') is null)
   then raise exception 'Complete los datos de la solicitud' using errcode='22023';end if;
   if exists(select from (values ('nomenclatura','nomenclatura'),('dependencia','destino'),('dependencia','solicitante')) as v(clase,campo)
     where not exists(select from xped_acceso.opciones_certificacion k where k.ruc=d.entidad_ruc and k.clase=v.clase and upper(k.nombre)=upper(trim(ficha->>v.campo)))) then
     raise exception 'Seleccione valores del catálogo de la entidad' using errcode='22023';
   end if;
   solicitud_nueva := c.expediente is null;
   insert into xped_acceso.certificaciones(expediente,informe,nomenclatura,fecha,destino,solicitante,anio,monto)
   values(registro,trim(ficha->>'informe'),trim(ficha->>'nomenclatura'),(ficha->>'fecha')::date,trim(ficha->>'destino'),trim(ficha->>'solicitante'),nullif(ficha->>'anio','')::integer,nullif(ficha->>'monto','')::numeric)
   on conflict(expediente) do update set informe=excluded.informe,nomenclatura=excluded.nomenclatura,fecha=excluded.fecha,destino=excluded.destino,solicitante=excluded.solicitante,anio=excluded.anio,monto=excluded.monto,version=certificaciones.version+1 returning * into c;
   if solicitud_nueva then
     update public.datos set etapa_seleccion='CERTIFICACION', fecha_estado=(statement_timestamp() at time zone 'America/Lima')::date, version_ficha=version_ficha+1 where id=d.id returning * into strict d;
   end if;
 end if;
 return jsonb_build_object('solicitud',case when c.expediente is not null then to_jsonb(c) end,'informe_previo',d.nro_solicitud_ccp,'hoy',(now() at time zone 'America/Lima')::date,
 'ruc',d.entidad_ruc,'etapa_seleccion',d.etapa_seleccion,'fecha_estado',d.fecha_estado,'version_ficha',d.version_ficha,
 'entidades_catalogo',(select jsonb_agg(jsonb_build_object('ruc',e.ruc,'nombre',e.nombre_entidad) order by e.nombre_entidad) from public.entidad e where e.ruc=p.entidad or p.gestion_entidades),
 'nomenclaturas',array(select nombre from xped_acceso.opciones_certificacion where ruc=d.entidad_ruc and clase='nomenclatura' order by nombre),
 'dependencias',array(select nombre from xped_acceso.opciones_certificacion where ruc=d.entidad_ruc and clase='dependencia' order by nombre));
end $function$;

CREATE OR REPLACE FUNCTION xped_acceso.vincular_catalogo_certificacion()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare entidad_doc text;
begin
 select entidad_ruc into strict entidad_doc from public.datos where id=new.expediente;
 select id into strict new.nomenclatura_id from public.nomenclatura where ruc=entidad_doc and uso='certificacion' and upper(nomencl)=upper(trim(new.nomenclatura));
 select id into strict new.destino_id from xped_acceso.catalogo_certificacion where ruc=entidad_doc and clase='dependencia' and upper(nombre)=upper(trim(new.destino));
 select id into strict new.solicitante_id from xped_acceso.catalogo_certificacion where ruc=entidad_doc and clase='dependencia' and upper(nombre)=upper(trim(new.solicitante));
 return new;
end $function$;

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
 insert into xped_acceso.catalogo_certificacion(ruc,clase,nombre) values(entidad,tipo,upper(trim(valor))) on conflict do nothing;
 end if;
 select nombre into strict resultado from xped_acceso.opciones_certificacion where ruc=entidad and clase=tipo and upper(nombre)=upper(trim(valor));
 return resultado;
end $function$;

CREATE OR REPLACE FUNCTION public.gestionar_catalogo_certificacion(token text, entidad text, tipo text, accion text DEFAULT 'listar'::text, registro bigint DEFAULT NULL::bigint, anterior text DEFAULT NULL::text, valor text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p record; item xped_acceso.catalogo_certificacion%rowtype; nuevo text:=upper(trim(valor));
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 if entidad is distinct from p.entidad and not p.gestion_entidades then raise insufficient_privilege; end if;
 if tipo is null or tipo not in ('nomenclatura','dependencia') or accion is null or accion not in ('listar','crear','editar','eliminar') then raise invalid_parameter_value;end if;
 if accion in ('crear','editar') and (nullif(nuevo,'') is null or length(nuevo)>500) then raise invalid_parameter_value;end if;
 if accion in ('editar','eliminar') then
   if tipo='nomenclatura' then
     select n.id,n.nomencl into item.id,item.nombre from public.nomenclatura n where n.id=registro and n.ruc=entidad and n.uso='certificacion' for update;
   else
     select * into item from xped_acceso.catalogo_certificacion k where k.id=registro and k.ruc=entidad and k.clase=tipo for update;
   end if;
   if not found or item.nombre is distinct from anterior then raise exception 'El registro cambió. Vuelva a cargar el catálogo.' using errcode='40001';end if;
 end if;
 if accion='crear' then
   if tipo='nomenclatura' then
     insert into public.nomenclatura(ruc,nomencl,areas,uso) values(entidad,nuevo,'DEC','certificacion') returning id into item.id;
   else
   insert into xped_acceso.catalogo_certificacion(ruc,clase,nombre) values(entidad,tipo,nuevo) returning * into item;
   end if;
 elsif accion='editar' and item.nombre is distinct from nuevo then
   if tipo='nomenclatura' then
     update public.nomenclatura set nomencl=nuevo where id=registro;
     update xped_acceso.certificaciones set nomenclatura=nuevo,version=version+1 where nomenclatura_id=registro;
   else
     update xped_acceso.catalogo_certificacion set nombre=nuevo where id=registro;
     update xped_acceso.certificaciones set destino=case when destino_id=registro then nuevo else destino end,
       solicitante=case when solicitante_id=registro then nuevo else solicitante end,version=version+1 where registro in (destino_id,solicitante_id);
   end if;
 elsif accion='eliminar' then
   if tipo='nomenclatura' then delete from public.nomenclatura where id=registro;
   else delete from xped_acceso.catalogo_certificacion where id=registro; end if;
 end if;
 return jsonb_build_object('id',item.id,'filas',coalesce((select jsonb_agg(jsonb_build_object('id',k.id,'nombre',k.nombre) order by k.nombre) from xped_acceso.opciones_certificacion k where k.ruc=entidad and k.clase=tipo),'[]'::jsonb));
end $function$;

CREATE OR REPLACE FUNCTION public.gestionar_nomenclatura_dec(token text, entidad text, accion text, registro bigint, anterior text, valor text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p record; item public.nomenclatura%rowtype;
 nombre_nuevo text:=btrim(regexp_replace(upper(btrim(valor)),'^([12][0-9]{3}[[:space:]]*-[[:space:]]*)+',''));
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 if entidad is distinct from p.entidad then raise insufficient_privilege;end if;
 if accion is null or accion not in ('listar','crear','editar','eliminar') then raise invalid_parameter_value;end if;
 if accion in ('crear','editar') and (nullif(nombre_nuevo,'') is null or length(nombre_nuevo)>500) then raise invalid_parameter_value;end if;
 if accion in ('editar','eliminar') then
 select * into item from public.nomenclatura where uso='evaluadores_dec' and ruc=entidad and id=registro for update;
 if not found or item.nomencl is distinct from anterior then raise serialization_failure;end if;
 end if;
 if accion='crear' then
 insert into public.nomenclatura(ruc,nomencl,areas,uso) values(entidad,nombre_nuevo,'DEC','evaluadores_dec') returning * into item;
 elsif accion='editar' then
 update public.nomenclatura set nomencl=nombre_nuevo where id=item.id;
 elsif accion='eliminar' then
 delete from public.nomenclatura where id=item.id;
 end if;
 return jsonb_build_object('id',item.id,'filas',coalesce((select jsonb_agg(jsonb_build_object('id',n.id,'nombre',n.nomencl) order by n.nomencl) from public.nomenclatura n where n.ruc=entidad and n.uso='evaluadores_dec'),'[]'::jsonb));
end $function$;

CREATE OR REPLACE FUNCTION public.gestionar_nomenclatura_comite(token text, entidad text, accion text, registro bigint, anterior text, valor text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p record; item public.nomenclatura%rowtype;
 nombre_nuevo text:=btrim(regexp_replace(upper(btrim(valor)),'^([12][0-9]{3}[[:space:]]*-[[:space:]]*)+',''));
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 if entidad is distinct from p.entidad then raise insufficient_privilege;end if;
 if accion is null or accion not in ('listar','crear','editar','eliminar') then raise invalid_parameter_value;end if;
 if accion in ('crear','editar') and (nullif(nombre_nuevo,'') is null or length(nombre_nuevo)>500) then raise invalid_parameter_value;end if;
 if accion in ('editar','eliminar') then
 select * into item from public.nomenclatura where uso='comite_au' and ruc=entidad and id=registro for update;
 if not found or item.nomencl is distinct from anterior then raise serialization_failure;end if;
 end if;
 if accion='crear' then
 insert into public.nomenclatura(ruc,nomencl,areas,uso) values(entidad,nombre_nuevo,'AU','comite_au') returning * into item;
 elsif accion='editar' then
 update public.nomenclatura set nomencl=nombre_nuevo where id=item.id;
 elsif accion='eliminar' then
 delete from public.nomenclatura where id=item.id;
 end if;
 return jsonb_build_object('id',item.id,'filas',coalesce((select jsonb_agg(jsonb_build_object('id',n.id,'nombre',n.nomencl) order by n.nomencl) from public.nomenclatura n where n.ruc=entidad and n.uso='comite_au'),'[]'::jsonb));
end $function$;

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
     select upper(k.nombre) into strict nombre from xped_acceso.catalogo_certificacion k where k.ruc=entidad and k.id=valor::bigint and k.clase='dependencia' for key share;
   end if;
   if campo='nomenclatura' then
    nombre:=anio||'-'||regexp_replace(nombre,'^[12][0-9]{3}[[:space:]]*-[[:space:]]*','');
    new.contenido:=jsonb_set(new.contenido,'{anio_nomenclatura}',to_jsonb(anio));
   end if;
   new.contenido:=jsonb_set(new.contenido,array[campo],to_jsonb(nombre));
 end loop;
 return new;
end $function$;

CREATE OR REPLACE FUNCTION xped_acceso.vincular_catalogos_evaluador()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 delete from xped_acceso.evaluador_catalogo_usado where expediente=new.expediente and seccion=new.seccion;
 insert into xped_acceso.evaluador_catalogo_usado(expediente,seccion,campo,catalogo_id,nomenclatura_id) select new.expediente,new.seccion,key,case when key<>'nomenclatura' then value::bigint end,case when key='nomenclatura' then value::integer end from jsonb_each_text(coalesce(new.contenido->'_catalogo','{}')) where key not in ('nomenclatura_dec','nomenclatura_comite');
 return null;
end $function$;

update xped_acceso.evaluadores_expediente e set contenido=jsonb_set(e.contenido,'{_catalogo}',(select jsonb_object_agg(j.key,coalesce(to_jsonb(m.nuevo),j.value)) from jsonb_each(e.contenido->'_catalogo') j left join traslado_nomenclaturas m on m.uso=case j.key when 'nomenclatura' then 'certificacion' when 'nomenclatura_dec' then 'evaluadores_dec' when 'nomenclatura_comite' then 'comite_au' end and m.anterior=(j.value#>>'{}')::bigint)) where (e.contenido->'_catalogo') ?| array['nomenclatura','nomenclatura_dec','nomenclatura_comite'];
alter table xped_acceso.evaluadores_expediente add foreign key(nomenclatura_dec_id) references public.nomenclatura(id) on delete restrict, add foreign key(nomenclatura_comite_id) references public.nomenclatura(id) on delete restrict;
delete from xped_acceso.catalogo_certificacion where clase='nomenclatura';
alter table xped_acceso.catalogo_certificacion drop constraint catalogo_certificacion_clase_check, add check(clase='dependencia');
drop table xped_acceso.nomenclatura_solicitud_evaluadores_dec, xped_acceso.nomenclatura_solicitud_comite;
