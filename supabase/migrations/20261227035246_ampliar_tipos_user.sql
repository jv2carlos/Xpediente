-- Conservar tipos antiguos para restaurar respaldos anteriores.
alter table public.usuarios drop constraint usuarios_tipo_user_valido;
alter table public.usuarios add constraint usuarios_tipo_user_valido check ("TipoUser" in ('User','User1','User2','User3','Admin','Invitado','Invitado1','Invitado2','Invitado3'));
alter table public.usuarios alter column "TipoUser" set default 'User1';
update public.usuarios set "TipoUser"='User1' where "TipoUser"='User';
CREATE OR REPLACE FUNCTION public.registrar_usuario_con_tipo(documento text, nombre text, inicial text, entidad text, clave text, tipo_usuario text)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare nuevo integer;
begin
  if tipo_usuario = 'User' then tipo_usuario := 'User1'; end if;
  if tipo_usuario = 'Invitado' then tipo_usuario := 'Invitado1'; end if;
  if tipo_usuario is null or tipo_usuario not in ('User1','User2','User3','Admin','Invitado1','Invitado2','Invitado3') then
    raise invalid_parameter_value;
  end if;
  nuevo := public.registrar_usuario_por_perfil(null, documento, nombre, inicial, entidad, clave);
  if tipo_usuario <> 'User1' then
    update public.usuarios set "TipoUser" = tipo_usuario where id = nuevo;
    if not found then raise insufficient_privilege; end if;
  end if;
  return nuevo;
end $function$
;
