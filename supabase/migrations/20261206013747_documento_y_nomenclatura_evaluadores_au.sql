alter table public.datos add column nro_docum_comite_au text check (nro_docum_comite_au ~ '^[0-9]+$');
update public.datos d set nro_docum_comite_au=e.contenido->>'oficio'
from xped_acceso.evaluadores_expediente e where e.expediente=d.id and e.seccion='comite';
alter table public.nomenclatura drop constraint nomenclatura_uso_check;
update public.nomenclatura set uso='evaluadores_AU',areas='DEC' where uso='comite_au';
alter table public.nomenclatura add constraint nomenclatura_uso_check check (uso in ('informe','procedimiento','certificacion','evaluadores_dec','evaluadores_AU')),
add constraint nomenclatura_area_evaluadores_au check (uso <> 'evaluadores_AU' or areas is not distinct from 'DEC');
drop index public.nomenclatura_formulario_por_entidad;
create unique index nomenclatura_formulario_por_entidad on public.nomenclatura(ruc,uso,upper(btrim(nomencl))) where uso in ('certificacion','evaluadores_dec','evaluadores_AU');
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
 select * into item from public.nomenclatura where uso='evaluadores_AU' and ruc=entidad and id=registro for update;
 if not found or item.nomencl is distinct from anterior then raise serialization_failure;end if;
 end if;
 if accion='crear' then
 insert into public.nomenclatura(ruc,nomencl,areas,uso) values(entidad,nombre_nuevo,'DEC','evaluadores_AU') returning * into item;
 elsif accion='editar' then
 update public.nomenclatura set nomencl=nombre_nuevo where id=item.id;
 elsif accion='eliminar' then
 delete from public.nomenclatura where id=item.id;
 end if;
 return jsonb_build_object('id',item.id,'filas',coalesce((select jsonb_agg(jsonb_build_object('id',n.id,'nombre',n.nomencl) order by n.nomencl) from public.nomenclatura n where n.ruc=entidad and n.uso='evaluadores_AU'),'[]'::jsonb));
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
     select n.id,n.nomencl into strict new.nomenclatura_comite_id,nombre from public.nomenclatura n where n.uso='evaluadores_AU' and n.ruc=entidad and n.id=valor::bigint for key share;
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
    update public.datos set fecha_solic_eval_dec=(guardado->>'fecha')::date,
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
    update public.datos set tipo_evaluadores='COMITÉ', nro_docum_comite_au=guardado->>'oficio' where id=registro;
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
 return jsonb_build_object('miembros',miembros) || coalesce((select jsonb_object_agg(seccion,jsonb_build_object('ficha',case when seccion='propuesta' then contenido||miembros else contenido || jsonb_strip_nulls(jsonb_build_object('oficio',(select nro_docum_comite_au from public.datos where id=registro))) end,'version',version)) from xped_acceso.evaluadores_expediente where expediente=registro),'{}'::jsonb) || case when estado_actualizado is null then '{}'::jsonb else jsonb_build_object('expediente',estado_actualizado) end;
end $function$
;