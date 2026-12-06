alter table public.nomenclatura drop constraint nomenclatura_uso_check;
update public.nomenclatura set uso='COMITE',areas='DEC' where uso='conformacion';
alter table public.nomenclatura add constraint nomenclatura_uso_check check (uso in ('informe','procedimiento','certificacion','evaluadores_dec','evaluadores_AU','COMITE'));
drop index public.nomenclatura_conformacion_por_entidad;
create unique index nomenclatura_comite_por_entidad on public.nomenclatura(ruc,upper(btrim(nomencl))) where uso='COMITE';
alter table public.datos add column nomenclatura_procedimiento varchar(150);
update public.datos set nomenclatura_procedimiento=nomenclatura;
drop trigger vincular_nomenclatura_datos on public.datos;
CREATE OR REPLACE FUNCTION xped_acceso.vincular_nomenclatura_datos()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r text:=new.entidad_ruc;
begin
 new.nomenclatura_procedimiento_id:=null;
 if nullif(trim(new.nomenclatura_procedimiento),'') is null then return new;end if;
 if r is null then
   select min(e.ruc) into r from public.entidad e where upper(trim(e.siglas))=upper(trim(new.sigla)) having count(*)=1;
 end if;
 if r is not null then
   select n.id into strict new.nomenclatura_procedimiento_id from public.nomenclatura n where n.ruc=r and n.uso='procedimiento' and upper(trim(n.nomencl))=upper(trim(new.nomenclatura_procedimiento));
 end if;
 return new;
end $function$
;
create trigger vincular_nomenclatura_datos before insert or update of nomenclatura_procedimiento, entidad_ruc, sigla on public.datos for each row execute function xped_acceso.vincular_nomenclatura_datos();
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
 or (d.nomenclatura is distinct from anterior.nomenclatura_procedimiento and not ((catalogos->'nomenclaturas') ? d.nomenclatura))
 or (d.convocatoria is distinct from anterior.convocatoria and not ((catalogos->'convocatorias') ? d.convocatoria))
 or (d.req_prog_pac is distinct from anterior.req_prog_pac and not ((catalogos->'pac') ? d.req_prog_pac)) then raise exception 'Opción fuera del catálogo' using errcode='22023';end if;
 if registro is null or d.tipo_procedimiento is distinct from anterior.tipo_procedimiento or anterior.nro_procedimiento is null then
   update public.tipo_procedimientos t
   set nroproceso=greatest(1,t.nroproceso,coalesce((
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
 insert into public.datos(creador_id,entidad_ruc,nombre_usuario,ini,solicitud_alta,tipo_procedimiento,tipo_procedimiento_abr,nro_procedimiento,objeto_contractual,fuente_f,nomenclatura_procedimiento,convocatoria,cuantia,denominacion,nro_rq,plazo_entrega,fecha_recepcion,meta,nro_ref_pac,req_prog_pac,etapa_seleccion,fecha_estado)
 values(p.perfil,p.entidad,p.nombre,inicial,solicitud,d.tipo_procedimiento,d.tipo_procedimiento_abr,d.nro_procedimiento,d.objeto_contractual,d.fuente_f,d.nomenclatura,d.convocatoria,d.cuantia,d.denominacion,d.nro_rq,d.plazo_entrega,d.fecha_recepcion,d.meta,d.nro_ref_pac,d.req_prog_pac,'REGISTRADO',(statement_timestamp() at time zone 'America/Lima')::date)
 on conflict(solicitud_alta) do nothing returning id into resultado;
 if resultado is null then select id into strict resultado from public.datos where solicitud_alta=solicitud and creador_id=p.perfil and entidad_ruc=p.entidad; end if;
 else
 update public.datos set tipo_procedimiento=d.tipo_procedimiento,tipo_procedimiento_abr=d.tipo_procedimiento_abr,nro_procedimiento=d.nro_procedimiento,objeto_contractual=d.objeto_contractual,fuente_f=d.fuente_f,nomenclatura_procedimiento=d.nomenclatura,convocatoria=d.convocatoria,cuantia=d.cuantia,denominacion=d.denominacion,nro_rq=d.nro_rq,plazo_entrega=d.plazo_entrega,fecha_recepcion=d.fecha_recepcion,meta=d.meta,nro_ref_pac=d.nro_ref_pac,req_prog_pac=d.req_prog_pac,version_ficha=version_ficha+1
 where id=registro and creador_id=p.perfil and entidad_ruc=p.entidad and version_ficha=version_leida returning id into resultado;
 if resultado is null then raise exception 'Registro no disponible o modificado'; end if;
 end if;
 return resultado;
end $function$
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
 (select id,tipo_evaluadores,version_ficha,anio_expediente,tipo_procedimiento,tipo_procedimiento_abr,nro_procedimiento,objeto_contractual,fuente_f,nomenclatura_procedimiento as nomenclatura,convocatoria,cuantia,denominacion,nro_rq,plazo_entrega,fecha_recepcion,meta,nro_ref_pac,req_prog_pac,etapa_seleccion,fecha_estado from public.datos where creador_id=p.perfil and entidad_ruc=p.entidad
 and upper(btrim(ini))=upper(btrim(inicial_actual))
 and upper(btrim(sigla))=upper(btrim(sigla_actual))) f)) || xped_acceso.catalogos_ficha(p.entidad);
end $function$
;
CREATE OR REPLACE FUNCTION public.gestionar_nomenclaturas_procedimiento(token text, entidad text, accion text DEFAULT 'listar'::text, registro integer DEFAULT NULL::integer, anterior text DEFAULT NULL::text, valor text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p record; item public.nomenclatura%rowtype; nombre text:=upper(trim(valor));
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 if entidad is distinct from p.entidad and not p.gestion_entidades then raise insufficient_privilege; end if;
 if accion is null or accion not in ('listar','crear','editar','eliminar') then raise invalid_parameter_value;end if;
 if accion in ('crear','editar') and (nullif(nombre,'') is null or length(nombre)>150) then raise invalid_parameter_value;end if;
 if accion in ('editar','eliminar') then
   select * into item from public.nomenclatura n where n.id=registro and n.ruc=entidad and n.uso='procedimiento' for update;
   if not found or item.nomencl is distinct from anterior then raise exception 'El registro cambió. Vuelva a cargar el catálogo.' using errcode='40001';end if;
 end if;
 if accion='crear' then
   insert into public.nomenclatura(ruc,nomencl,uso,areas) values(entidad,nombre,'procedimiento','DEC') returning * into item;
 elsif accion='editar' and item.nomencl is distinct from nombre then
   update public.nomenclatura set nomencl=nombre where id=registro;
   update public.datos set nomenclatura_procedimiento=nombre,version_ficha=version_ficha+1 where nomenclatura_procedimiento_id=registro;
 elsif accion='eliminar' then
   delete from public.nomenclatura where id=registro;
 end if;
 return jsonb_build_object('id',item.id,
 'entidades',(select jsonb_agg(jsonb_build_object('ruc',e.ruc,'nombre',e.nombre_entidad) order by e.nombre_entidad) from public.entidad e where e.ruc=p.entidad or p.gestion_entidades),
 'filas',coalesce((select jsonb_agg(jsonb_build_object('id',n.id,'nombre',n.nomencl) order by n.nomencl) from public.nomenclatura n where n.ruc=entidad and n.uso='procedimiento'),'[]'::jsonb));
end $function$
;
CREATE OR REPLACE FUNCTION public.gestionar_nomenclatura_conformacion(token text, entidad text, accion text, registro bigint, anterior text, valor text)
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
 if accion in ('crear','editar') and (nullif(nombre_nuevo,'') is null or length(nombre_nuevo)>150) then raise invalid_parameter_value;end if;
 if accion in ('editar','eliminar') then
 select * into item from public.nomenclatura where uso='COMITE' and ruc=entidad and id=registro for update;
 if not found or item.nomencl is distinct from anterior then raise serialization_failure;end if;
 end if;
 if accion='crear' then
 insert into public.nomenclatura(ruc,nomencl,areas,uso) values(entidad,nombre_nuevo,'DEC','COMITE') returning * into item;
 elsif accion='editar' then
 update public.nomenclatura set nomencl=nombre_nuevo where id=item.id;
 elsif accion='eliminar' then
 delete from public.nomenclatura where id=item.id;
 end if;
 return jsonb_build_object('id',item.id,'filas',coalesce((select jsonb_agg(jsonb_build_object('id',n.id,'nombre',n.nomencl) order by n.nomencl) from public.nomenclatura n where n.ruc=entidad and n.uso='COMITE'),'[]'::jsonb));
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
 new.nomenclatura_conformacion_id:=null;
 new.contenido:=new.contenido-'conformacion';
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
     select n.id,n.nomencl into strict new.nomenclatura_comite_id,nombre from public.nomenclatura n where n.uso='evaluadores_AU' and n.ruc=entidad and n.id=valor::bigint for key share;
     new.contenido:=new.contenido||jsonb_build_object('nomenclatura',nombre,'anio_nomenclatura',anio);
     continue;
   end if;
   if campo='nomenclatura_conformacion' and new.seccion='propuesta' then
     select n.id,n.nomencl into strict new.nomenclatura_conformacion_id,nombre from public.nomenclatura n where n.uso='COMITE' and n.ruc=entidad and n.id=valor::bigint for key share;
     new.contenido:=new.contenido||jsonb_build_object('conformacion',nombre);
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
CREATE OR REPLACE FUNCTION public.evaluadores_expediente(token text, registro integer, bloque text DEFAULT NULL::text, ficha jsonb DEFAULT NULL::jsonb, revision integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p record; previa integer; estado_actualizado jsonb; guardado jsonb; miembros jsonb; tipo text;
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 perform 1 from public.datos d join public.usuarios u on u.id=p.perfil join public.entidad e on e.ruc=p.entidad
 where d.id=registro and d.creador_id=p.perfil and d.entidad_ruc=p.entidad and upper(trim(d.ini))=upper(trim(u.iniciales)) and upper(trim(d.sigla))=upper(trim(e.siglas)) for update of d;
 if not found then raise insufficient_privilege; end if;
 if bloque='tipo' then
   tipo:=ficha->>'tipo';
   if tipo is null or tipo not in ('COMITÉ','OFICIAL DE COMPRAS','JURADO') then raise invalid_parameter_value; end if;
   update public.datos set tipo_evaluadores=tipo where id=registro and tipo_evaluadores is distinct from tipo;
   return jsonb_build_object('tipo_evaluadores',tipo);
 end if;
 if ficha is not null then
  if bloque is null or bloque not in ('propuesta','comite') or jsonb_typeof(ficha)<>'object' or nullif(trim(ficha->>'oficio'),'') is null then raise invalid_parameter_value; end if;
  if bloque='comite' and (exists(select from unnest(array['area','referencia','fecha']) k where nullif(trim(ficha->>k),'') is null)
    or nullif(trim(ficha->'_catalogo'->>'nomenclatura_comite'),'') is null) then
    raise exception 'Complete la nomenclatura, el área usuaria, la referencia y la fecha del oficio.' using errcode='22023';
  end if;
  if bloque='propuesta' then
   if exists(select from unnest(array['referencia','fecha']) k where nullif(trim(ficha->>k),'') is null)
      or exists(select from unnest(array['nomenclatura_dec','destino','solicitante']) k where nullif(ficha->'_catalogo'->>k,'') is null)
      or exists(select from generate_series(0,5) i where nullif(trim(ficha->>('integrante_'||i)),'') is null
       or coalesce(ficha->>('dni_'||i),'') !~ '^[0-9]{8}$' or nullif(trim(ficha->>('dependencia_'||i)),'') is null)
   then raise exception 'Complete el oficio y los seis integrantes de la propuesta DEC.' using errcode='22023'; end if;
  end if;
  select version into previa from xped_acceso.evaluadores_expediente where expediente=registro and seccion=bloque;
  if previa is distinct from revision then raise serialization_failure; end if;
  insert into xped_acceso.evaluadores_expediente as v(expediente,seccion,contenido) values(registro,bloque,ficha)
  on conflict(expediente,seccion) do update set contenido=excluded.contenido,version=v.version+1 returning contenido into guardado;
  if bloque='propuesta' then
    update public.datos set nomenclatura=case when guardado ? 'conformacion' then guardado->>'conformacion' when ficha ? 'conformacion' and nomenclatura is distinct from nomenclatura_procedimiento then null else nomenclatura end,
      fecha_solic_eval_dec=(guardado->>'fecha')::date,
      nro_solic_eval_dec=(guardado->>'oficio')::integer,
      presidente_titular_dec=guardado->>'integrante_0',
      dni_1=guardado->>'dni_0',
      dependencia_titular_dec=guardado->>'dependencia_0',
      presidente_suplente_dec=guardado->>'integrante_1',
      dni_2=guardado->>'dni_1',
      dependencia_suplente_dec=guardado->>'dependencia_1',
      primer_miembro_titular=guardado->>'integrante_2',
      dni_3=guardado->>'dni_2',
      dependencia_primer_miembro_titular=guardado->>'dependencia_2',
      primer_miembro_suplente=guardado->>'integrante_3',
      dni_4=guardado->>'dni_3',
      dependencia_primer_miembro_suplente=guardado->>'dependencia_3',
      segundo_miembro_titular=guardado->>'integrante_4',
      dni_5=guardado->>'dni_4',
      dependencia_segundo_miembro_titular=guardado->>'dependencia_4',
      segundo_miembro_suplente=guardado->>'integrante_5',
      dni_6=guardado->>'dni_5',
      dependencia_segundo_miembro_suplente=guardado->>'dependencia_5',tipo_evaluadores='COMITÉ' where id=registro;
  else
    update public.datos set tipo_evaluadores='COMITÉ', nro_docum_comite_au=guardado->>'oficio', fecha_docum_comite_au=(guardado->>'fecha')::date where id=registro;
  end if;
  if previa is null then
   update public.datos set etapa_seleccion=case when bloque='propuesta' then 'COMITE' else 'SOLIC-COMITE-AU' end, fecha_estado=(statement_timestamp() at time zone 'America/Lima')::date, version_ficha=version_ficha+1 where id=registro
   returning jsonb_build_object('etapa_seleccion',etapa_seleccion,'fecha_estado',fecha_estado,'version_ficha',version_ficha) into estado_actualizado;
  end if;
 end if;
 select jsonb_build_object(
   'oficio',coalesce(d.nro_solic_eval_dec::text,(select contenido->>'oficio' from xped_acceso.evaluadores_expediente where expediente=registro and seccion='propuesta')),
   'fecha',coalesce(to_char(d.fecha_solic_eval_dec,'YYYY-MM-DD'),(select contenido->>'fecha' from xped_acceso.evaluadores_expediente where expediente=registro and seccion='propuesta')),
   'integrante_0',d.presidente_titular_dec,
   'dni_0',d.dni_1,
   'dependencia_0',d.dependencia_titular_dec,
   'integrante_1',d.presidente_suplente_dec,
   'dni_1',d.dni_2,
   'dependencia_1',d.dependencia_suplente_dec,
   'integrante_2',d.primer_miembro_titular,
   'dni_2',d.dni_3,
   'dependencia_2',d.dependencia_primer_miembro_titular,
   'integrante_3',d.primer_miembro_suplente,
   'dni_3',d.dni_4,
   'dependencia_3',d.dependencia_primer_miembro_suplente,
   'integrante_4',d.segundo_miembro_titular,
   'dni_4',d.dni_5,
   'dependencia_4',d.dependencia_segundo_miembro_titular,
   'integrante_5',d.segundo_miembro_suplente,
   'dni_5',d.dni_6,
   'dependencia_5',d.dependencia_segundo_miembro_suplente) into miembros from public.datos d where id=registro;
 return jsonb_build_object('miembros',miembros) || coalesce((select jsonb_object_agg(seccion,jsonb_build_object('ficha',case when seccion='propuesta' then contenido||miembros else contenido || jsonb_strip_nulls((select jsonb_build_object('oficio',d.nro_docum_comite_au,'fecha',d.fecha_docum_comite_au) from public.datos d where d.id=registro)) end,'version',version)) from xped_acceso.evaluadores_expediente where expediente=registro),'{}'::jsonb) || case when estado_actualizado is null then '{}'::jsonb else jsonb_build_object('expediente',estado_actualizado) end;
end $function$
;
