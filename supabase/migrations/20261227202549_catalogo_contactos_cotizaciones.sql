create table if not exists xped_acceso.contactos_cotizaciones (
  ruc_entidad text not null,
  objeto text not null,
  tipo text not null check (tipo in ('correos','telefonos','contacto')),
  valor text not null check (char_length(valor) between 1 and 250),
  creado_en timestamptz not null default now(),
  primary key (ruc_entidad,objeto,tipo,valor)
);
alter table xped_acceso.contactos_cotizaciones enable row level security;
revoke all on xped_acceso.contactos_cotizaciones from public,anon,authenticated;
create or replace function public.listar_contactos_cotizaciones(token text, expediente_id bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $f$
declare e public."Expedientes"%rowtype; entidad text; resultado jsonb;
begin
  select s.entidad into entidad from xped_acceso.sesiones s
    where s.huella=extensions.digest(token,'sha256') and s.vence>now();
  if not found then raise exception 'Sesión vencida' using errcode='42501'; end if;
  select * into e from public."Expedientes" x where x."Id"=expediente_id and x."RucEntidad"=entidad;
  if not found or not coalesce(public.autorizar_opcion_documentos(token,'cotizaciones',e."OBJETO"),false) then
    raise exception 'Acceso no autorizado' using errcode='42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('tipo',q.tipo,'valor',q.valor) order by q.tipo,q.valor),'[]'::jsonb)
  into resultado from (
    select c.tipo,c.valor from xped_acceso.contactos_cotizaciones c
    where c.ruc_entidad=entidad and c.objeto=upper(btrim(e."OBJETO"))
    union
    select 'telefonos',btrim(o."TELEFONO") from public."ExpedienteOfertasCTZ2" o
    where o."RucEntidad"=entidad and o."EXP"=e."EXP" and o."CTZ"=e."CTZ"
      and nullif(btrim(o."TELEFONO"),'') is not null
  ) q;
  return resultado;
end $f$;
create or replace function public.guardar_contacto_cotizaciones(token text, expediente_id bigint, tipo text, valor text)
returns void language plpgsql security definer set search_path = '' as $f$
declare e public."Expedientes"%rowtype; entidad text;
begin
  select s.entidad into entidad from xped_acceso.sesiones s
    where s.huella=extensions.digest(token,'sha256') and s.vence>now();
  if not found then raise exception 'Sesión vencida' using errcode='42501'; end if;
  select * into e from public."Expedientes" x where x."Id"=expediente_id and x."RucEntidad"=entidad;
  if not found or not coalesce(public.autorizar_opcion_documentos(token,'cotizaciones',e."OBJETO"),false) then
    raise exception 'Acceso no autorizado' using errcode='42501';
  end if;
  if tipo is null or tipo not in ('correos','telefonos','contacto') or
     nullif(btrim(valor),'') is null or char_length(btrim(valor))>250 then
    raise exception 'Contacto inválido' using errcode='22023';
  end if;
  insert into xped_acceso.contactos_cotizaciones(ruc_entidad,objeto,tipo,valor)
  values (entidad,upper(btrim(e."OBJETO")),tipo,btrim(valor)) on conflict do nothing;
end $f$;
revoke all on function public.listar_contactos_cotizaciones(text,bigint) from public;
revoke all on function public.guardar_contacto_cotizaciones(text,bigint,text,text) from public;
grant execute on function public.listar_contactos_cotizaciones(text,bigint) to anon,authenticated,service_role;
grant execute on function public.guardar_contacto_cotizaciones(text,bigint,text,text) to anon,authenticated,service_role;