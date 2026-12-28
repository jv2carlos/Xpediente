drop trigger sincronizar_nombre_entidad_detalle on public.entidad;
drop trigger completar_entidad_detalle on public."ExpedienteDetalle";
drop function xped_acceso.sincronizar_nombre_entidad_detalle();
drop function xped_acceso.completar_entidad_detalle();
alter table public."ExpedienteDetalle" drop column "Entidad";
alter table public."CorreoDestino" drop column "Objeto", add unique ("RucEntidad","Descripcion");
alter table public."NombreContacto" drop column "Objeto", add unique ("RucEntidad","Descripcion");
alter table public."NumeroContacto" drop column "Objeto", add unique ("RucEntidad","Descripcion");

create or replace function public.guardar_contacto_cotizaciones(token text,expediente_id bigint,tipo text,valor text)
returns void language plpgsql security definer set search_path='' as $f$
declare c record; tabla text; v text:=btrim(valor);
begin
  select * into c from xped_acceso.contexto_cotizacion(token,expediente_id);
  tabla:=case tipo when 'correos' then 'CorreoDestino' when 'telefonos' then 'NumeroContacto' when 'contacto' then 'NombreContacto' end;
  if tabla is null or v is null or char_length(v) not between 1 and 250 then raise exception 'Contacto inválido' using errcode='22023'; end if;
  execute format('insert into public.%I ("Descripcion","RucEntidad","UsuarioId","USER") values ($1,$2,$3,$4) on conflict ("RucEntidad","Descripcion") do nothing',tabla)
    using v,c.entidad,c.usuario,c.iniciales;
end $f$;
create or replace function public.listar_contactos_cotizaciones(token text,expediente_id bigint)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare c record; resultado jsonb;
begin
  select * into c from xped_acceso.contexto_cotizacion(token,expediente_id);
  select coalesce(jsonb_agg(jsonb_build_object('tipo',q.tipo,'valor',q.valor) order by q.tipo,q.valor),'[]'::jsonb) into resultado from (
    select 'correos' tipo,x."Descripcion" valor from public."CorreoDestino" x where x."RucEntidad"=c.entidad
    union select 'telefonos',x."Descripcion" from public."NumeroContacto" x where x."RucEntidad"=c.entidad
    union select 'contacto',x."Descripcion" from public."NombreContacto" x where x."RucEntidad"=c.entidad
    union select 'telefonos',btrim(o."TELEFONO") from public."ExpedienteOfertasCTZ2" o join public."Expedientes" e on e."RucEntidad"=o."RucEntidad" and e."EXP"=o."EXP"
      where e."Id"=expediente_id and o."RucEntidad"=c.entidad and o."CTZ"=e."CTZ" and nullif(btrim(o."TELEFONO"),'') is not null
  ) q;
  return resultado;
end $f$;
create or replace function public.obtener_detalle_cotizacion(token text,expediente_id bigint)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare c record; e public."Expedientes"%rowtype; filas jsonb; bloqueado boolean; ofertas boolean;
begin
  select * into c from xped_acceso.contexto_cotizacion(token,expediente_id);
  select * into e from public."Expedientes" x where x."Id"=expediente_id;
  if e."CTZ" is null then raise exception 'Primero guarde una cotización'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',d."Id",'item',d."ITEM",'descripcion',d."DETALLE",
    'unidad',d."UNIDADMEDIDA",'cantidad',d."CANTIDAD",'entidad',(select en.nombre_entidad from public.entidad en where en.ruc=d."RucEntidad"),
    'con_ofertas',exists(select 1 from public."ExpedienteOfertasCTZ1" l where l."DetalleId"=d."Id"))
    order by d."ITEM"),'[]'::jsonb) into filas
    from public."ExpedienteDetalle" d where d."RucEntidad"=c.entidad and d."EXP"=e."EXP";
  select exists(select 1 from public."ExpedienteOfertasCTZ2" o where o."RucEntidad"=c.entidad and o."EXP"=e."EXP")
    into ofertas;
  select exists(select 1 from public."ExpedienteBuenaPro" b where b."RucEntidad"=c.entidad and b."EXP"=e."EXP")
    into bloqueado;
  return jsonb_build_object('filas',filas,'version',md5(filas::text),'tiene_ofertas',ofertas,'bloqueado',bloqueado);
end $f$;
notify pgrst, 'reload schema';
