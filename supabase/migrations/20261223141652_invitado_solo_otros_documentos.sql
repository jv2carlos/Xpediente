alter table public.usuarios drop constraint usuarios_tipo_user_valido;
alter table public.usuarios add constraint usuarios_tipo_user_valido
  check ("TipoUser" in ('User','Admin','Invitado'));

create or replace function public.registrar_usuario_con_tipo(documento text, nombre text, inicial text, entidad text, clave text, tipo_usuario text)
returns integer language plpgsql security invoker set search_path='' as $$
declare nuevo integer;
begin
  if tipo_usuario is null or tipo_usuario not in ('User','Admin','Invitado') then
    raise invalid_parameter_value;
  end if;
  nuevo := public.registrar_usuario_por_perfil(null, documento, nombre, inicial, entidad, clave);
  if tipo_usuario <> 'User' then
    update public.usuarios set "TipoUser" = tipo_usuario where id = nuevo;
    if not found then raise insufficient_privilege; end if;
  end if;
  return nuevo;
end $$;

-- La lista habitual, incluso en clientes anteriores, excluye a los invitados.
create or replace function public.perfiles_para_ingreso(entidad text)
returns table(id integer,nombre text,iniciales text,fecha date)
language sql stable security definer set search_path='' as $$
  select u.id,u.nombre_usuario::text,u.iniciales::text,u.fecha_crea::date
  from public.usuario_entidad v join public.usuarios u on u.id=v.usuario_id
  where v.entidad_ruc=$1 and u.nombre_usuario is not null and u."TipoUser"<>'Invitado'
  order by u.nombre_usuario,u.id
$$;

create function public.perfiles_documentos(entidad text)
returns table(id integer,nombre text,iniciales text,fecha date)
language sql stable security definer set search_path='' as $$
  select u.id,u.nombre_usuario::text,u.iniciales::text,u.fecha_crea::date
  from public.usuario_entidad v join public.usuarios u on u.id=v.usuario_id
  where v.entidad_ruc=$1 and u.nombre_usuario is not null
  order by u.nombre_usuario,u.id
$$;

-- El inicio de Otros documentos no necesita consultar expedientes.
create function public.identidad_documentos(token text)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('nombre',u.nombre_usuario,'iniciales',u.iniciales,'entidad',e.siglas)
  from xped_acceso.sesiones s join public.usuarios u on u.id=s.perfil and u.ruc=s.entidad
  join public.entidad e on e.ruc=u.ruc
  where s.huella=extensions.digest(token,'sha256') and s.vence>now()
$$;
revoke all on function public.perfiles_documentos(text),public.identidad_documentos(text) from public;
grant execute on function public.perfiles_documentos(text),public.identidad_documentos(text) to anon,authenticated;

-- Procedimientos y Segmentación validan el perfil actual en cada consulta.
create or replace function public.consultar_sesion_directorio(token text)
returns table(perfil bigint,entidad text,nombre text,gestion_usuarios boolean,gestion_entidades boolean)
language sql stable security definer set search_path='' as $$
 select u.id::bigint,u.ruc::text,u.nombre_usuario::text,
 coalesce(a.raw_app_meta_data->'admin_usuarios'='true'::jsonb,false),
 coalesce(a.raw_app_meta_data->'admin_entidades'='true'::jsonb,false)
 from xped_acceso.sesiones s join public.usuarios u on u.id=s.perfil and u.ruc=s.entidad
 left join auth.users a on a.id=u.cuenta_auth_id
 where s.huella=extensions.digest(token,'sha256') and s.vence>now() and u."TipoUser"<>'Invitado'
$$;
notify pgrst, 'reload schema';
