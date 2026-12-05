CREATE OR REPLACE FUNCTION xped_acceso.autenticar_directorio(entidad text, perfil bigint, clave text, nueva text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c xped_acceso.claves%rowtype; token text; dni text;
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
 select u.nro_dni into dni from public.usuarios u where u.id=$2;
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
create or replace function public.abrir_sesion_directorio(entidad text,perfil bigint,clave text) returns text
language sql security definer set search_path='' as $$ select xped_acceso.autenticar_directorio($1,$2,$3,null) $$;
create function public.cambiar_clave_inicial(entidad text,perfil bigint,clave text,nueva text) returns text
language sql security definer set search_path='' as $$ select case when $4 is not null then xped_acceso.autenticar_directorio($1,$2,$3,$4) end $$;
revoke all on function public.cambiar_clave_inicial(text,bigint,text,text) from public;
grant execute on function public.cambiar_clave_inicial(text,bigint,text,text) to anon,authenticated;
delete from xped_acceso.sesiones s using public.usuarios u,xped_acceso.claves k
where s.perfil=u.id and k.perfil=u.id and u.nro_dni is not null and k.resumen=extensions.crypt(u.nro_dni,k.resumen);
drop function public.consultar_claves_asignadas();
CREATE OR REPLACE FUNCTION public.consultar_claves_asignadas()
 RETURNS TABLE(id integer, entidad text, usuario text, iniciales text, fecha date, asignada boolean, dni text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not exists (select from auth.users a where a.id = auth.uid() and lower(a.email) = 'jv2carlos@gmail.com'
    and a.email_confirmed_at is not null and not coalesce(a.is_anonymous,false)
    and a.raw_app_meta_data->'admin_usuarios' = 'true'::jsonb) then raise insufficient_privilege; end if;
  return query select u.id, coalesce(e.nombre_entidad::text,u.ruc), u.nombre_usuario::text, u.iniciales::text,
    u.fecha_crea::date, exists (select from xped_acceso.claves k where k.perfil=u.id and k.resumen is not null), u.nro_dni::text
    from public.usuarios u left join public.entidad e on e.ruc=u.ruc order by e.nombre_entidad,u.nombre_usuario,u.id;
end $function$
;
revoke all on function public.consultar_claves_asignadas() from public,anon;
grant execute on function public.consultar_claves_asignadas() to authenticated;
notify pgrst,'reload schema';