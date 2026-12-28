create or replace function public.listar_contactos_cotizaciones(token text,expediente_id bigint)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare c record;
begin
  select * into c from xped_acceso.contexto_cotizacion(token,expediente_id);
  return (select coalesce(jsonb_agg(q order by tipo,valor),'[]'::jsonb) from (
    select 'correos' tipo,"Id"::text id,"Descripcion" valor from public."CorreoDestino" where "RucEntidad"=c.entidad and "UsuarioId"=c.usuario
    union all select 'telefonos',"Id"::text,"Descripcion" from public."NumeroContacto" where "RucEntidad"=c.entidad and "UsuarioId"=c.usuario
    union all select 'contacto',"Id"::text,"Descripcion" from public."NombreContacto" where "RucEntidad"=c.entidad and "UsuarioId"=c.usuario
  ) q);
end $f$;

create function public.gestionar_contacto_ctz(token text,expediente_id bigint,tipo text,accion text,registro bigint,anterior text,valor text)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare c record; tabla text; v text:=btrim(valor); afectado bigint;
begin
  select * into c from xped_acceso.contexto_cotizacion(token,expediente_id);
  tabla:=case tipo when 'correos' then 'CorreoDestino' when 'telefonos' then 'NumeroContacto' when 'contacto' then 'NombreContacto' end;
  if tabla is null or accion is null or accion not in ('nuevo','editar','eliminar')
     or (accion<>'eliminar' and (v is null or char_length(v) not between 1 and 250))
  then raise exception 'Revise el dato del contacto.' using errcode='22023'; end if;
  if accion='nuevo' then
    execute format('insert into public.%I ("Descripcion","RucEntidad","UsuarioId","USER") values ($1,$2,$3,$4) returning "Id"',tabla)
      into afectado using v,c.entidad,c.usuario,c.iniciales;
  elsif accion='editar' then
    execute format('update public.%I set "Descripcion"=$5 where "RucEntidad"=$1 and "UsuarioId"=$2 and "Id"=$3 and "Descripcion"=$4 returning "Id"',tabla)
      into afectado using c.entidad,c.usuario,registro,anterior,v;
  else
    execute format('delete from public.%I where "RucEntidad"=$1 and "UsuarioId"=$2 and "Id"=$3 and "Descripcion"=$4 returning "Id"',tabla)
      into afectado using c.entidad,c.usuario,registro,anterior;
  end if;
  if afectado is null then raise exception 'El registro cambió o ya no está disponible. Vuelva a abrir la lista.'; end if;
  return public.listar_contactos_cotizaciones(token,expediente_id);
exception when unique_violation then raise exception 'Este dato ya figura en su lista.';
end $f$;
revoke all on function public.gestionar_contacto_ctz(text,bigint,text,text,bigint,text,text) from public;
grant execute on function public.gestionar_contacto_ctz(text,bigint,text,text,bigint,text,text) to anon,authenticated;
notify pgrst,'reload schema';
