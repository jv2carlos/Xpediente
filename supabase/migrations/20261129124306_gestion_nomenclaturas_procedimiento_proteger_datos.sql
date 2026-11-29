alter table public.datos add column nomenclatura_procedimiento_id integer references public.nomenclatura(id) on delete restrict;
create index datos_nomenclatura_procedimiento_idx on public.datos(nomenclatura_procedimiento_id);

with historicas as (
 select coalesce(d.entidad_ruc,(select min(e.ruc) from public.entidad e where upper(trim(e.siglas))=upper(trim(d.sigla)) having count(*)=1)) as ruc,trim(d.nomenclatura) as nombre
 from public.datos d where nullif(trim(d.nomenclatura),'') is not null
)
insert into public.nomenclatura(ruc,nomencl,uso)
 select distinct ruc,nombre,'procedimiento' from historicas where ruc is not null on conflict do nothing;

create function xped_acceso.vincular_nomenclatura_datos() returns trigger language plpgsql security definer set search_path='' as $$
declare r text:=new.entidad_ruc;
begin
 new.nomenclatura_procedimiento_id:=null;
 if nullif(trim(new.nomenclatura),'') is null then return new;end if;
 if r is null then
   select min(e.ruc) into r from public.entidad e where upper(trim(e.siglas))=upper(trim(new.sigla)) having count(*)=1;
 end if;
 if r is not null then
   select n.id into strict new.nomenclatura_procedimiento_id from public.nomenclatura n where n.ruc=r and n.uso='procedimiento' and upper(trim(n.nomencl))=upper(trim(new.nomenclatura));
 end if;
 return new;
end $$;
create trigger vincular_nomenclatura_datos before insert or update of nomenclatura,entidad_ruc,sigla on public.datos for each row execute function xped_acceso.vincular_nomenclatura_datos();
update public.datos set nomenclatura=nomenclatura where nullif(trim(nomenclatura),'') is not null;

create function public.gestionar_nomenclaturas_procedimiento(token text, entidad text, accion text default 'listar', registro integer default null, anterior text default null, valor text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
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
   insert into public.nomenclatura(ruc,nomencl,uso) values(entidad,nombre,'procedimiento') returning * into item;
 elsif accion='editar' and item.nomencl is distinct from nombre then
   update public.nomenclatura set nomencl=nombre where id=registro;
   update public.datos set nomenclatura=nombre,version_ficha=version_ficha+1 where nomenclatura_procedimiento_id=registro;
 elsif accion='eliminar' then
   delete from public.nomenclatura where id=registro;
 end if;
 return jsonb_build_object('id',item.id,
 'entidades',(select jsonb_agg(jsonb_build_object('ruc',e.ruc,'nombre',e.nombre_entidad) order by e.nombre_entidad) from public.entidad e where e.ruc=p.entidad or p.gestion_entidades),
 'filas',coalesce((select jsonb_agg(jsonb_build_object('id',n.id,'nombre',n.nomencl) order by n.nomencl) from public.nomenclatura n where n.ruc=entidad and n.uso='procedimiento'),'[]'::jsonb));
end $$;
revoke all on function public.gestionar_nomenclaturas_procedimiento(text,text,text,integer,text,text) from public;
grant execute on function public.gestionar_nomenclaturas_procedimiento(text,text,text,integer,text,text) to anon,authenticated;
