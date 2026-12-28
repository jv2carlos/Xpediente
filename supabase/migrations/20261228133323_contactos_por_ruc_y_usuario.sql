alter table public."CorreoDestino"
  drop constraint "CorreoDestino_RucEntidad_Descripcion_key",
  alter column "UsuarioId" set not null,
  add unique ("RucEntidad","UsuarioId","Descripcion");
alter table public."NombreContacto"
  drop constraint "NombreContacto_RucEntidad_Descripcion_key",
  alter column "UsuarioId" set not null,
  add unique ("RucEntidad","UsuarioId","Descripcion");
alter table public."NumeroContacto"
  drop constraint "NumeroContacto_RucEntidad_Descripcion_key",
  alter column "UsuarioId" set not null,
  add unique ("RucEntidad","UsuarioId","Descripcion");

create or replace function public.guardar_contacto_cotizaciones(token text,expediente_id bigint,tipo text,valor text)
returns void language plpgsql security definer set search_path='' as $f$
declare c record; tabla text; v text:=btrim(valor);
begin
  select * into c from xped_acceso.contexto_cotizacion(token,expediente_id);
  tabla:=case tipo when 'correos' then 'CorreoDestino' when 'telefonos' then 'NumeroContacto' when 'contacto' then 'NombreContacto' end;
  if tabla is null or v is null or char_length(v) not between 1 and 250 then raise exception 'Contacto inválido' using errcode='22023'; end if;
  execute format('insert into public.%I ("Descripcion","RucEntidad","UsuarioId","USER") values ($1,$2,$3,$4) on conflict ("RucEntidad","UsuarioId","Descripcion") do nothing',tabla)
    using v,c.entidad,c.usuario,c.iniciales;
end $f$;
create or replace function public.listar_contactos_cotizaciones(token text,expediente_id bigint)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare c record; resultado jsonb;
begin
  select * into c from xped_acceso.contexto_cotizacion(token,expediente_id);
  select coalesce(jsonb_agg(jsonb_build_object('tipo',q.tipo,'valor',q.valor) order by q.tipo,q.valor),'[]'::jsonb) into resultado from (
    select 'correos' tipo,x."Descripcion" valor from public."CorreoDestino" x where x."RucEntidad"=c.entidad and x."UsuarioId"=c.usuario
    union select 'telefonos',x."Descripcion" from public."NumeroContacto" x where x."RucEntidad"=c.entidad and x."UsuarioId"=c.usuario
    union select 'contacto',x."Descripcion" from public."NombreContacto" x where x."RucEntidad"=c.entidad and x."UsuarioId"=c.usuario
    union select 'telefonos',btrim(o."TELEFONO") from public."ExpedienteOfertasCTZ2" o join public."Expedientes" e on e."RucEntidad"=o."RucEntidad" and e."EXP"=o."EXP"
      where e."Id"=expediente_id and o."RucEntidad"=c.entidad and o."UsuarioId"=c.usuario and o."CTZ"=e."CTZ" and nullif(btrim(o."TELEFONO"),'') is not null
  ) q;
  return resultado;
end $f$;
notify pgrst, 'reload schema';
