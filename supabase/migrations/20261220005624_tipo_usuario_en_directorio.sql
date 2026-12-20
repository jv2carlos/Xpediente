-- El tipo del directorio es independiente de los permisos de gestión de Supabase.
alter table public.usuarios add constraint usuarios_tipo_user_valido
  check ("TipoUser" in ('User', 'Admin'));

grant select ("TipoUser"), update ("TipoUser") on public.usuarios to authenticated;

create function public.registrar_usuario_con_tipo(documento text, nombre text, inicial text, entidad text, clave text, tipo_usuario text)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  nuevo integer;
begin
  if tipo_usuario is null or tipo_usuario not in ('User', 'Admin') then
    raise exception 'Tipo de usuario inválido' using errcode = '22023';
  end if;
  nuevo := public.registrar_usuario_por_perfil(null, documento, nombre, inicial, entidad, clave);
  if tipo_usuario <> 'User' then
    update public.usuarios set "TipoUser" = tipo_usuario where id = nuevo;
    if not found then
      raise insufficient_privilege;
    end if;
  end if;
  return nuevo;
end;
$$;
revoke all on function public.registrar_usuario_con_tipo(text,text,text,text,text,text) from public, anon;
grant execute on function public.registrar_usuario_con_tipo(text,text,text,text,text,text) to authenticated;
notify pgrst, 'reload schema';
