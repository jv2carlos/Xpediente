alter table public.usuarios add column if not exists "FechaCaduca" date;
grant select ("FechaCaduca"), update ("FechaCaduca") on public.usuarios to authenticated;

create function public.registrar_usuario_con_caducidad(documento text, nombre text, inicial text, entidad text, clave text, tipo_usuario text, caducidad date)
returns integer language plpgsql security invoker set search_path='' as $$
declare nuevo integer;
begin
  nuevo := public.registrar_usuario_con_tipo(documento,nombre,inicial,entidad,clave,tipo_usuario);
  if caducidad is not null then
    update public.usuarios set "FechaCaduca"=caducidad where id=nuevo;
    if not found then raise insufficient_privilege; end if;
  end if;
  return nuevo;
end $$;
revoke all on function public.registrar_usuario_con_caducidad(text,text,text,text,text,text,date) from public,anon;
grant execute on function public.registrar_usuario_con_caducidad(text,text,text,text,text,text,date) to authenticated;

CREATE OR REPLACE FUNCTION xped_acceso.autenticar_directorio(entidad text, perfil bigint, clave text, nueva text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c xped_acceso.claves%rowtype; token text; dni text; caduca date;
begin
 if clave is null or octet_length(clave) not between 1 and 72 then return null; end if;
 select k.* into c from xped_acceso.claves k join public.usuarios u on u.id=k.perfil
 where k.perfil=$2 and u.ruc=$1 for update of k;
 if not found then return null; end if;
 if c.ventana is null or c.ventana <= now()-interval '15 minutes' then c.fallos:=0; c.ventana:=now(); end if;
 if c.fallos >=5 then return null; end if;
 if extensions.crypt(clave,c.resumen) <> c.resumen then
 update xped_acceso.claves k set fallos=c.fallos+1, ventana=c.ventana where k.perfil=$2; return null;
 end if;
 update xped_acceso.claves k set fallos=0,ventana=null where k.perfil=$2;
 select u.nro_dni, u."FechaCaduca" into strict dni, caduca from public.usuarios u where u.id=$2;
 if caduca < (statement_timestamp() at time zone 'America/Lima')::date then
   raise exception 'USUARIO_CADUCADO' using errcode='P0001';
 end if;
 if dni is not null and clave=dni then
   if nueva is null then return 'CAMBIO_REQUERIDO'; end if;
   if btrim(nueva)='' or octet_length(nueva)>72 or btrim(nueva)=dni then
     raise exception 'CLAVE_NUEVA_INVALIDA' using errcode='22023';
   end if;
   update xped_acceso.claves k set resumen=extensions.crypt(nueva,extensions.gen_salt('bf',10)) where k.perfil=$2;
   delete from xped_acceso.sesiones s where s.perfil=$2;
 elsif nueva is not null then return null;
 end if;
 token:=encode(extensions.gen_random_bytes(32),'hex');
 delete from xped_acceso.sesiones where vence<=now();
 insert into xped_acceso.sesiones values(extensions.digest(token,'sha256'),$2,$1,now()+interval '4 hours');
 return token;
end $function$
;
revoke all on function xped_acceso.autenticar_directorio(text,bigint,text,text) from public,anon,authenticated;

create function public.ingreso_con_vigencia(entidad text, perfil bigint, clave text, nueva text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare resultado text; vence date;
begin
  resultado := xped_acceso.autenticar_directorio(entidad,perfil,clave,nueva);
  if resultado is null or resultado='CAMBIO_REQUERIDO' then
    return jsonb_build_object('token',resultado);
  end if;
  select u."FechaCaduca" into strict vence from public.usuarios u where u.id=$2;
  return jsonb_build_object('token',resultado,'fecha',vence,
    'dias', vence - (statement_timestamp() at time zone 'America/Lima')::date);
end $$;
revoke all on function public.ingreso_con_vigencia(text,bigint,text,text) from public;
grant execute on function public.ingreso_con_vigencia(text,bigint,text,text) to anon,authenticated;
notify pgrst, 'reload schema';
