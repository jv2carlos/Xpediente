CREATE OR REPLACE FUNCTION public.crear_nomenclatura_procedimiento(token text, nombre text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p record; valor text:=upper(trim(nombre));
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 if nullif(valor,'') is null or length(valor)>150 then raise invalid_parameter_value;end if;
 insert into public.nomenclatura(ruc,nomencl,uso,areas) values(p.entidad,valor,'procedimiento','DEC') on conflict do nothing;
 select nomencl into strict valor from public.nomenclatura n where n.ruc=p.entidad and n.uso='procedimiento' and upper(trim(n.nomencl))=valor;
 return jsonb_build_object('nombre',valor,'opciones',xped_acceso.catalogos_ficha(p.entidad)->'nomenclaturas');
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
   update public.datos set nomenclatura=nombre,version_ficha=version_ficha+1 where nomenclatura_procedimiento_id=registro;
 elsif accion='eliminar' then
   delete from public.nomenclatura where id=registro;
 end if;
 return jsonb_build_object('id',item.id,
 'entidades',(select jsonb_agg(jsonb_build_object('ruc',e.ruc,'nombre',e.nombre_entidad) order by e.nombre_entidad) from public.entidad e where e.ruc=p.entidad or p.gestion_entidades),
 'filas',coalesce((select jsonb_agg(jsonb_build_object('id',n.id,'nombre',n.nomencl) order by n.nomencl) from public.nomenclatura n where n.ruc=entidad and n.uso='procedimiento'),'[]'::jsonb));
end $function$
;
