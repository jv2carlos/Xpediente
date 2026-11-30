create table xped_acceso.evaluadores_expediente (
 expediente integer not null references public.datos(id) on delete cascade,
 seccion text not null check (seccion in ('propuesta','comite')),
 contenido jsonb not null check (jsonb_typeof(contenido)='object'),
 version integer not null default 1,
 primary key (expediente,seccion)
);
revoke all on xped_acceso.evaluadores_expediente from public, anon, authenticated;
create function public.evaluadores_expediente(token text, registro integer, bloque text default null, ficha jsonb default null, revision integer default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p record; previa integer;
begin
 select * into strict p from public.consultar_sesion_directorio(token);
 perform 1 from public.datos d join public.usuarios u on u.id=p.perfil join public.entidad e on e.ruc=p.entidad
 where d.id=registro and d.creador_id=p.perfil and d.entidad_ruc=p.entidad and upper(trim(d.ini))=upper(trim(u.iniciales)) and upper(trim(d.sigla))=upper(trim(e.siglas)) for update of d;
 if not found then raise insufficient_privilege; end if;
 if ficha is not null then
  if bloque is null or bloque not in ('propuesta','comite') or jsonb_typeof(ficha)<>'object' or nullif(trim(ficha->>'oficio'),'') is null then raise invalid_parameter_value; end if;
  select version into previa from xped_acceso.evaluadores_expediente where expediente=registro and seccion=bloque;
  if previa is distinct from revision then raise serialization_failure; end if;
  insert into xped_acceso.evaluadores_expediente as v(expediente,seccion,contenido) values(registro,bloque,ficha)
  on conflict(expediente,seccion) do update set contenido=excluded.contenido,version=v.version+1;
 end if;
 return coalesce((select jsonb_object_agg(seccion,jsonb_build_object('ficha',contenido,'version',version)) from xped_acceso.evaluadores_expediente where expediente=registro),'{}'::jsonb);
end $$;
revoke all on function public.evaluadores_expediente(text,integer,text,jsonb,integer) from public;
grant execute on function public.evaluadores_expediente(text,integer,text,jsonb,integer) to anon,authenticated;