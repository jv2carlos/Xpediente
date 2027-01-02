alter table public.nomenclatura drop constraint nomenclatura_uso_check;
alter table public.nomenclatura add constraint nomenclatura_uso_check
check (uso in ('informe','procedimiento','certificacion','evaluadores_dec','evaluadores_AU','COMITE','DEC'));
-- Catálogo compartido de nomenclaturas de la dependencia encargada de las contrataciones.
-- Se conservan los identificadores y las referencias existentes.
update public.nomenclatura set uso='DEC'
where ruc='20172474501' and uso in ('certificacion','evaluadores_dec','evaluadores_AU');
create unique index if not exists nomenclatura_dec_compartida_por_entidad
on public.nomenclatura(ruc,upper(btrim(nomencl::text)))
where uso in ('DEC','certificacion','evaluadores_dec','evaluadores_AU');
create or replace view xped_acceso.opciones_certificacion with (security_invoker=true) as
select id,ruc,clase,nombre from public.dependencias where clase='dependencia'
union all
select id::bigint,ruc,'nomenclatura'::text,nomencl from public.nomenclatura where uso in ('DEC','certificacion','evaluadores_dec','evaluadores_AU');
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
   insert into public.nomenclatura(ruc,nomencl,areas,uso) values(entidad,upper(trim(valor)),'DEC','DEC') on conflict do nothing;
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
     select n.id,n.nomencl into item.id,item.nombre from public.nomenclatura n where n.id=registro and n.ruc=entidad and n.uso in ('DEC','certificacion','evaluadores_dec','evaluadores_AU') for update;
   else
     select * into item from public.dependencias k where k.id=registro and k.ruc=entidad and k.clase=tipo for update;
   end if;
   if not found or item.nombre is distinct from anterior then raise exception 'El registro cambió. Vuelva a cargar el catálogo.' using errcode='40001';end if;
 end if;
 if accion='crear' then
   if tipo='nomenclatura' then
     insert into public.nomenclatura(ruc,nomencl,areas,uso) values(entidad,nuevo,'DEC','DEC') returning id into item.id;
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
 select * into item from public.nomenclatura where areas='DEC' and uso in ('DEC','certificacion','evaluadores_dec','evaluadores_AU') and ruc=entidad and id=registro for update;
 if not found or item.nomencl is distinct from anterior then raise serialization_failure;end if;
 end if;
 if accion='crear' then
 insert into public.nomenclatura(ruc,nomencl,areas,uso) values(entidad,nombre_nuevo,'DEC','DEC') returning * into item;
 elsif accion='editar' then
 update public.nomenclatura set nomencl=nombre_nuevo where id=item.id;
 elsif accion='eliminar' then
 delete from public.nomenclatura where id=item.id;
 end if;
 return jsonb_build_object('id',item.id,'filas',public.nomenclaturas_evaluador(token,entidad)->'propuesta');
end $function$
;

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
 select * into item from public.nomenclatura where areas='DEC' and uso in ('DEC','certificacion','evaluadores_dec','evaluadores_AU') and ruc=entidad and id=registro for update;
 if not found or item.nomencl is distinct from anterior then raise serialization_failure;end if;
 end if;
 if accion='crear' then
 insert into public.nomenclatura(ruc,nomencl,areas,uso) values(entidad,nombre_nuevo,'DEC','DEC') returning * into item;
 elsif accion='editar' then
 update public.nomenclatura set nomencl=nombre_nuevo where id=item.id;
 elsif accion='eliminar' then
 delete from public.nomenclatura where id=item.id;
 end if;
 return jsonb_build_object('id',item.id,'filas',public.nomenclaturas_evaluador(token,entidad)->'propuesta');
end $function$
;

CREATE OR REPLACE FUNCTION public.nomenclaturas_evaluador(token text, entidad text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE p record; filas jsonb;
BEGIN
 SELECT * INTO STRICT p FROM public.consultar_sesion_directorio(token);
 IF entidad IS DISTINCT FROM p.entidad THEN RAISE insufficient_privilege; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',n.id,'nombre',n.nomencl) ORDER BY n.nomencl),'[]'::jsonb)
 INTO filas FROM public.nomenclatura n
 WHERE n.ruc=entidad AND n.areas='DEC' AND n.uso in ('DEC','certificacion','evaluadores_dec','evaluadores_AU');
 RETURN jsonb_build_object('propuesta',filas,'comite',filas);
END $function$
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
     select n.id,n.nomencl into strict new.nomenclatura_comite_id,nombre from public.nomenclatura n where n.areas='DEC' and n.uso in ('DEC','certificacion','evaluadores_dec','evaluadores_AU') and n.ruc=entidad and n.id=valor::bigint for key share;
     new.contenido:=new.contenido||jsonb_build_object('nomenclatura',nombre,'anio_nomenclatura',anio);
     continue;
   end if;
   if campo='nomenclatura_conformacion' and new.seccion='propuesta' then
     select n.id,n.nomencl into strict new.nomenclatura_conformacion_id,nombre from public.nomenclatura n where n.uso='COMITE' and n.ruc=entidad and n.id=valor::bigint for key share;
     new.contenido:=new.contenido||jsonb_build_object('conformacion',nombre);
     continue;
   end if;
   if campo='nomenclatura_dec' and new.seccion='propuesta' then
     select n.id,n.nomencl into strict new.nomenclatura_dec_id,nombre from public.nomenclatura n where n.areas='DEC' and n.uso in ('DEC','certificacion','evaluadores_dec','evaluadores_AU') and n.ruc=entidad and n.id=valor::bigint for key share;
     new.contenido:=new.contenido||jsonb_build_object('nomenclatura',nombre,'anio_nomenclatura',anio);
     continue;
   end if;
   if campo='nomenclatura' and new.seccion='propuesta' then raise invalid_parameter_value; end if;
   if campo not in ('nomenclatura','destino','solicitante','area') and campo !~ '^dependencia_[0-5]$' then raise invalid_parameter_value; end if;
   if campo='nomenclatura' then
     select upper(k.nomencl) into strict nombre from public.nomenclatura k where k.ruc=entidad and k.id=valor::bigint and k.uso in ('DEC','certificacion','evaluadores_dec','evaluadores_AU') for key share;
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

CREATE OR REPLACE FUNCTION public.solicitud_oficial_expediente(token text, registro integer, ficha jsonb DEFAULT NULL::jsonb, revision integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p record; d public.datos%rowtype; n integer; dst bigint; src bigint; dep bigint;
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 select x.* into strict d from public.datos x join public.usuarios u on u.id=p.perfil join public.entidad e on e.ruc=p.entidad
 where x.id=registro and x.creador_id=p.perfil and x.entidad_ruc=p.entidad and upper(trim(x.ini))=upper(trim(u.iniciales)) and upper(trim(x.sigla))=upper(trim(e.siglas)) for update of x;
 if ficha is not null then
   if d.version_solic_oficial is distinct from revision then raise serialization_failure;end if;
   if nullif(ficha->>'fecha','') is null then raise invalid_parameter_value;end if;
   select id into strict n from public.nomenclatura where ruc=p.entidad and areas='DEC' and uso in ('DEC','certificacion','evaluadores_dec','evaluadores_AU') and nomencl=ficha->>'nomenclatura';
   select id into strict dst from public.dependencias where ruc=p.entidad and nombre=ficha->>'destino';
   select id into strict src from public.dependencias where ruc=p.entidad and nombre=ficha->>'solicitante';
   if nullif(trim(ficha->>'oficial_nombre'),'') is null or length(trim(ficha->>'oficial_nombre'))>200 or coalesce(ficha->>'oficial_dni','') !~ '^[0-9]{8}$' then raise invalid_parameter_value;end if;
   select id into strict dep from public.dependencias where ruc=p.entidad and clase='dependencia' and nombre=ficha->>'oficial_dependencia';
   update public.datos set
   oficial_nombre=upper(trim(ficha->>'oficial_nombre')),
   oficial_dni=ficha->>'oficial_dni',
   oficial_propuesto_dependencia_id=dep,fecha_solic_oficial=(ficha->>'fecha')::date,
   nomenclatura_oficial_id=n,destino_oficial_id=dst,solicitante_oficial_id=src,version_solic_oficial=coalesce(revision,0)+1,
   tipo_evaluadores=case when revision is null then 'OFICIAL DE COMPRAS' else tipo_evaluadores end,
   etapa_seleccion=case when revision is null then 'DESIGNACION_OFICIALCOMPRAS' else etapa_seleccion end,
   fecha_estado=case when revision is null then (now() at time zone 'America/Lima')::date else fecha_estado end,version_ficha=version_ficha+1
   where id=registro returning * into strict d;
 end if;
 return jsonb_build_object('solicitud',case when d.version_solic_oficial is not null then jsonb_build_object('oficial_nombre',d.oficial_nombre,'oficial_dni',d.oficial_dni,'oficial_dependencia',(select nombre from public.dependencias where id=d.oficial_propuesto_dependencia_id),'informe',coalesce((select numero::text from xped_acceso.numeros_documento where expediente=d.id and documento='Sol_OficialC'),d.nro_solic_eval_dec::text),'fecha',d.fecha_solic_oficial,'version',d.version_solic_oficial,'nomenclatura',(select nomencl from public.nomenclatura where id=d.nomenclatura_oficial_id),'destino',(select nombre from public.dependencias where id=d.destino_oficial_id),'solicitante',(select nombre from public.dependencias where id=d.solicitante_oficial_id)) end,
 'tipo_evaluadores',d.tipo_evaluadores,'hoy',(now() at time zone 'America/Lima')::date,'ruc',p.entidad,'etapa_seleccion',d.etapa_seleccion,'fecha_estado',d.fecha_estado,'version_ficha',d.version_ficha,
 'entidades_catalogo',(select jsonb_agg(jsonb_build_object('ruc',ruc,'nombre',nombre_entidad)) from public.entidad where ruc=p.entidad),
 'nomenclaturas',array(select nomencl from public.nomenclatura where ruc=p.entidad and areas='DEC' and uso in ('DEC','certificacion','evaluadores_dec','evaluadores_AU') order by nomencl),
 'dependencias',array(select nombre from public.dependencias where ruc=p.entidad and clase='dependencia' order by nombre));
end $function$
;

CREATE OR REPLACE FUNCTION xped_acceso.vincular_catalogo_certificacion()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare entidad_doc text;
begin
 select entidad_ruc into strict entidad_doc from public.datos where id=new.expediente;
 select id into strict new.nomenclatura_id from public.nomenclatura where ruc=entidad_doc and uso in ('DEC','certificacion','evaluadores_dec','evaluadores_AU') and upper(nomencl)=upper(trim(new.nomenclatura));
 select id into strict new.destino_id from public.dependencias where ruc=entidad_doc and clase='dependencia' and upper(nombre)=upper(trim(new.destino));
 select id into strict new.solicitante_id from public.dependencias where ruc=entidad_doc and clase='dependencia' and upper(nombre)=upper(trim(new.solicitante));
 return new;
end $function$
;
