-- Nuevas etiquetas de invitado. Se conserva la etiqueta anterior para respaldos antiguos.
alter table public.usuarios drop constraint usuarios_tipo_user_valido;
alter table public.usuarios add constraint usuarios_tipo_user_valido check ("TipoUser" in ('User','Admin','Invitado','Invitado1','Invitado2','Invitado3'));
update public.usuarios set "TipoUser"='Invitado1' where "TipoUser"='Invitado';
CREATE OR REPLACE FUNCTION public.consultar_sesion_directorio(token text)
 RETURNS TABLE(perfil bigint, entidad text, nombre text, gestion_usuarios boolean, gestion_entidades boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select u.id::bigint,u.ruc::text,u.nombre_usuario::text,
 coalesce(a.raw_app_meta_data->'admin_usuarios'='true'::jsonb,false),
 coalesce(a.raw_app_meta_data->'admin_entidades'='true'::jsonb,false)
 from xped_acceso.sesiones s join public.usuarios u on u.id=s.perfil and u.ruc=s.entidad
 left join auth.users a on a.id=u.cuenta_auth_id
 where s.huella=extensions.digest(token,'sha256') and s.vence>now() and u."TipoUser" not in ('Invitado','Invitado1','Invitado2','Invitado3')
$function$
;

CREATE OR REPLACE FUNCTION public.perfiles_para_ingreso(entidad text)
 RETURNS TABLE(id integer, nombre text, iniciales text, fecha date)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select u.id,u.nombre_usuario::text,u.iniciales::text,u.fecha_crea::date
  from public.usuario_entidad v join public.usuarios u on u.id=v.usuario_id
  where v.entidad_ruc=$1 and u.nombre_usuario is not null and u."TipoUser" not in ('Invitado','Invitado1','Invitado2','Invitado3')
  order by u.nombre_usuario,u.id
$function$
;

CREATE OR REPLACE FUNCTION public.registrar_usuario_con_tipo(documento text, nombre text, inicial text, entidad text, clave text, tipo_usuario text)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare nuevo integer;
begin
  if tipo_usuario = 'Invitado' then tipo_usuario := 'Invitado1'; end if;
  if tipo_usuario is null or tipo_usuario not in ('User','Admin','Invitado1','Invitado2','Invitado3') then
    raise invalid_parameter_value;
  end if;
  nuevo := public.registrar_usuario_por_perfil(null, documento, nombre, inicial, entidad, clave);
  if tipo_usuario <> 'User' then
    update public.usuarios set "TipoUser" = tipo_usuario where id = nuevo;
    if not found then raise insufficient_privilege; end if;
  end if;
  return nuevo;
end $function$
;
