-- Restablecer los permisos de columna del directorio sin cambiar las políticas por fila.
do $$
begin
  if not exists (select 1 from pg_class where oid='public.usuarios'::regclass and relrowsecurity)
     or not exists (select 1 from pg_class where oid='public.usuario_entidad'::regclass and relrowsecurity) then
    raise exception 'Se requiere seguridad por fila en el directorio';
  end if;
end $$;

grant select (id, nro_dni, nombre_usuario, iniciales, ruc, "TipoUser"),
      update (nro_dni, nombre_usuario, iniciales, ruc, "TipoUser")
on public.usuarios to authenticated;
