alter table xped_acceso.catalogo_certificacion add column id bigint generated always as identity primary key;
alter table xped_acceso.certificaciones
 add column nomenclatura_id bigint references xped_acceso.catalogo_certificacion(id) on delete restrict,
 add column destino_id bigint references xped_acceso.catalogo_certificacion(id) on delete restrict,
 add column solicitante_id bigint references xped_acceso.catalogo_certificacion(id) on delete restrict;

create function xped_acceso.vincular_catalogo_certificacion() returns trigger language plpgsql set search_path='' as $$
declare entidad_doc text;
begin
 select entidad_ruc into strict entidad_doc from public.datos where id=new.expediente;
 select id into strict new.nomenclatura_id from xped_acceso.catalogo_certificacion where ruc=entidad_doc and clase='nomenclatura' and upper(nombre)=upper(trim(new.nomenclatura));
 select id into strict new.destino_id from xped_acceso.catalogo_certificacion where ruc=entidad_doc and clase='dependencia' and upper(nombre)=upper(trim(new.destino));
 select id into strict new.solicitante_id from xped_acceso.catalogo_certificacion where ruc=entidad_doc and clase='dependencia' and upper(nombre)=upper(trim(new.solicitante));
 return new;
end $$;
create trigger vincular_catalogo before insert or update of expediente,nomenclatura,destino,solicitante on xped_acceso.certificaciones for each row execute function xped_acceso.vincular_catalogo_certificacion();
update xped_acceso.certificaciones set nomenclatura=nomenclatura;
alter table xped_acceso.certificaciones alter column nomenclatura_id set not null, alter column destino_id set not null, alter column solicitante_id set not null;

create function public.gestionar_catalogo_certificacion(token text, entidad text, tipo text, accion text default 'listar', registro bigint default null, anterior text default null, valor text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p record; item xped_acceso.catalogo_certificacion%rowtype; nuevo text:=upper(trim(valor));
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 if entidad is distinct from p.entidad and not p.gestion_entidades then raise insufficient_privilege; end if;
 if tipo is null or tipo not in ('nomenclatura','dependencia') or accion is null or accion not in ('listar','crear','editar','eliminar') then raise invalid_parameter_value;end if;
 if accion in ('crear','editar') and (nullif(nuevo,'') is null or length(nuevo)>500) then raise invalid_parameter_value;end if;
 if accion in ('editar','eliminar') then
   select * into item from xped_acceso.catalogo_certificacion k where k.id=registro and k.ruc=entidad and k.clase=tipo for update;
   if not found or item.nombre is distinct from anterior then raise exception 'El registro cambió. Vuelva a cargar el catálogo.' using errcode='40001';end if;
 end if;
 if accion='crear' then
   insert into xped_acceso.catalogo_certificacion(ruc,clase,nombre) values(entidad,tipo,nuevo) returning * into item;
 elsif accion='editar' and item.nombre is distinct from nuevo then
   update xped_acceso.catalogo_certificacion set nombre=nuevo where id=registro;
   update xped_acceso.certificaciones set nomenclatura=case when nomenclatura_id=registro then nuevo else nomenclatura end,
    destino=case when destino_id=registro then nuevo else destino end, solicitante=case when solicitante_id=registro then nuevo else solicitante end,version=version+1
    where registro in (nomenclatura_id,destino_id,solicitante_id);
 elsif accion='eliminar' then
   delete from xped_acceso.catalogo_certificacion where id=registro;
 end if;
 return jsonb_build_object('id',item.id,'filas',coalesce((select jsonb_agg(jsonb_build_object('id',k.id,'nombre',k.nombre) order by k.nombre) from xped_acceso.catalogo_certificacion k where k.ruc=entidad and k.clase=tipo),'[]'::jsonb));
end $$;
revoke all on function public.gestionar_catalogo_certificacion(text,text,text,text,bigint,text,text) from public;
grant execute on function public.gestionar_catalogo_certificacion(text,text,text,text,bigint,text,text) to anon,authenticated;
