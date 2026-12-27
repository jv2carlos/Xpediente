alter table public."ExpedienteDetalle" add column "Entidad" text;
update public."ExpedienteDetalle" d set "Entidad"=e.nombre_entidad from public.entidad e where e.ruc=d."RucEntidad";
alter table public."ExpedienteDetalle" alter column "Entidad" set not null;
create or replace function xped_acceso.completar_entidad_detalle()
returns trigger language plpgsql security definer set search_path='' as $f$
begin
  select e.nombre_entidad into new."Entidad" from public.entidad e where e.ruc=new."RucEntidad";
  if not found then raise exception 'Entidad no encontrada'; end if;
  return new;
end $f$;
revoke all on function xped_acceso.completar_entidad_detalle() from public,anon,authenticated;
create trigger completar_entidad_detalle before insert or update of "RucEntidad","Entidad" on public."ExpedienteDetalle"
for each row execute function xped_acceso.completar_entidad_detalle();
create or replace function xped_acceso.sincronizar_nombre_entidad_detalle()
returns trigger language plpgsql security definer set search_path='' as $f$
begin
  update public."ExpedienteDetalle" set "Entidad"=new.nombre_entidad where "RucEntidad"=new.ruc;
  return new;
end $f$;
revoke all on function xped_acceso.sincronizar_nombre_entidad_detalle() from public,anon,authenticated;
create trigger sincronizar_nombre_entidad_detalle after update of nombre_entidad on public.entidad
for each row when (old.nombre_entidad is distinct from new.nombre_entidad)
execute function xped_acceso.sincronizar_nombre_entidad_detalle();
create or replace function public.obtener_detalle_cotizacion(token text,expediente_id bigint)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare c record; e public."Expedientes"%rowtype; filas jsonb; bloqueado boolean; ofertas boolean;
begin
  select * into c from xped_acceso.contexto_cotizacion(token,expediente_id);
  select * into e from public."Expedientes" x where x."Id"=expediente_id;
  if e."CTZ" is null then raise exception 'Primero guarde una cotización'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',d."Id",'item',d."ITEM",'descripcion',d."DETALLE",
    'unidad',d."UNIDADMEDIDA",'cantidad',d."CANTIDAD",'entidad',d."Entidad",
    'con_ofertas',exists(select 1 from public."ExpedienteOfertasCTZ1" l where l."DetalleId"=d."Id"))
    order by d."ITEM"),'[]'::jsonb) into filas
    from public."ExpedienteDetalle" d where d."RucEntidad"=c.entidad and d."EXP"=e."EXP";
  select exists(select 1 from public."ExpedienteOfertasCTZ2" o where o."RucEntidad"=c.entidad and o."EXP"=e."EXP")
    into ofertas;
  select exists(select 1 from public."ExpedienteBuenaPro" b where b."RucEntidad"=c.entidad and b."EXP"=e."EXP")
    into bloqueado;
  return jsonb_build_object('filas',filas,'version',md5(filas::text),'tiene_ofertas',ofertas,'bloqueado',bloqueado);
end $f$;
create or replace function public.guardar_detalle_cotizacion(token text,expediente_id bigint,p_filas jsonb,p_version text)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare c record; e public."Expedientes"%rowtype; actual jsonb; norm jsonb; r jsonb; id_actual bigint;
begin
  select * into c from xped_acceso.contexto_cotizacion(token,expediente_id);
  select * into e from public."Expedientes" x where x."Id"=expediente_id and x."RucEntidad"=c.entidad for update;
  if e."CTZ" is null then raise exception 'Primero guarde una cotización'; end if;
  actual:=public.obtener_detalle_cotizacion(token,expediente_id);
  if p_version is null or p_version<>actual->>'version' then
    raise exception 'El detalle cambió en otra sesión. Cancele y vuelva a cargarlo.' using errcode='40001'; end if;
  if coalesce((actual->>'bloqueado')::boolean,false) then
    raise exception 'El expediente tiene buena pro registrada. No se puede modificar el detalle.'; end if;
  if p_filas is null or jsonb_typeof(p_filas)<>'array' or jsonb_array_length(p_filas)>500 then
    raise exception 'Detalle inválido'; end if;
  if exists(select 1 from jsonb_array_elements(p_filas) f where
    coalesce(btrim(f->>'item'),'') !~ '^[A-Za-z0-9_-]{1,20}$'
    or nullif(btrim(f->>'descripcion'),'') is null or nullif(btrim(f->>'unidad'),'') is null
    or coalesce(f->>'cantidad','') !~ '^[0-9]{1,9}$'
    or (f->>'id' is not null and (f->>'id') !~ '^[0-9]{1,18}$')) then
    raise exception 'Complete Ítem, descripción, unidad y cantidad entera positiva'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',nullif(f->>'id','')::bigint,'item',upper(btrim(f->>'item')),
    'descripcion',upper(btrim(f->>'descripcion')),'unidad',upper(btrim(f->>'unidad')),'cantidad',(f->>'cantidad')::integer) order by ord),'[]'::jsonb)
    into norm from jsonb_array_elements(p_filas) with ordinality as x(f,ord);
  if exists(select 1 from jsonb_array_elements(norm) f where (f->>'cantidad')::integer<1)
    or (select count(*) from jsonb_array_elements(norm))<>(select count(distinct f->>'item') from jsonb_array_elements(norm) f)
    or (select count(f->>'id') from jsonb_array_elements(norm) f)<>(select count(distinct f->>'id') from jsonb_array_elements(norm) f) then
    raise exception 'Los ítems deben ser únicos y las cantidades positivas'; end if;
  if exists(select 1 from jsonb_array_elements(norm) f where f->>'id' is not null and not exists(
    select 1 from public."ExpedienteDetalle" d where d."Id"=(f->>'id')::bigint and d."RucEntidad"=c.entidad and d."EXP"=e."EXP")) then
    raise exception 'Un ítem no pertenece a este expediente'; end if;
  if exists(select 1 from public."ExpedienteDetalle" d join public."ExpedienteOfertasCTZ1" l on l."DetalleId"=d."Id"
    where d."RucEntidad"=c.entidad and d."EXP"=e."EXP" and not exists(
      select 1 from jsonb_array_elements(norm) f where (f->>'id')::bigint=d."Id")) then
    raise exception 'No se puede eliminar un ítem que ya tiene ofertas vinculadas'; end if;
  delete from public."ExpedienteDetalle" d where d."RucEntidad"=c.entidad and d."EXP"=e."EXP"
    and not exists(select 1 from jsonb_array_elements(norm) f where (f->>'id')::bigint=d."Id");
  update public."ExpedienteDetalle" d set "ITEM"='~'||d."Id"::text
    where d."RucEntidad"=c.entidad and d."EXP"=e."EXP";
  for r in select value from jsonb_array_elements(norm) loop
    id_actual:=(r->>'id')::bigint;
    if id_actual is null then
      insert into public."ExpedienteDetalle" ("RucEntidad","UsuarioId","EXP","ITEM","DETALLE","UNIDADMEDIDA","CANTIDAD","USER")
      values(c.entidad,c.usuario,e."EXP",r->>'item',r->>'descripcion',r->>'unidad',(r->>'cantidad')::integer,c.iniciales);
    else
      update public."ExpedienteDetalle" d set "ITEM"=r->>'item',"DETALLE"=r->>'descripcion',
        "UNIDADMEDIDA"=r->>'unidad',"CANTIDAD"=(r->>'cantidad')::integer,"ActualizadoEn"=now()
        where d."Id"=id_actual and d."RucEntidad"=c.entidad and d."EXP"=e."EXP";
      update public."ExpedienteOfertasCTZ1" l set "ITEM"=r->>'item',"DETALLE"=r->>'descripcion',
        "UNIDADMEDIDA"=r->>'unidad',"CANTIDAD"=(r->>'cantidad')::integer,"ActualizadoEn"=now()
        where l."DetalleId"=id_actual and l."RucEntidad"=c.entidad and l."EXP"=e."EXP";
    end if;
  end loop;
  return public.obtener_detalle_cotizacion(token,expediente_id);
end $f$;
revoke all on function public.obtener_detalle_cotizacion(text,bigint) from public;
revoke all on function public.guardar_detalle_cotizacion(text,bigint,jsonb,text) from public;
grant execute on function public.obtener_detalle_cotizacion(text,bigint) to anon,authenticated,service_role;
grant execute on function public.guardar_detalle_cotizacion(text,bigint,jsonb,text) to anon,authenticated,service_role;