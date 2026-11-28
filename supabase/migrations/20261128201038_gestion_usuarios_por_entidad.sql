grant insert (nro_dni,nombre_usuario,iniciales,ruc), update (nro_dni,nombre_usuario,iniciales,ruc), delete on public.usuarios to authenticated;
grant select (ruc) on public.usuarios to authenticated;
grant insert, delete on public.usuario_entidad to authenticated;

create policy gestionar_usuarios on public.usuarios
  for all to authenticated
  using (
    ((select auth.jwt()) ->> 'is_anonymous') = 'false'
    and ((select auth.jwt()) -> 'app_metadata' -> 'admin_usuarios') = 'true'::jsonb
  );

create policy gestionar_vinculos_de_usuarios on public.usuario_entidad
  for all to authenticated
  using (
    ((select auth.jwt()) ->> 'is_anonymous') = 'false'
    and ((select auth.jwt()) -> 'app_metadata' -> 'admin_usuarios') = 'true'::jsonb
  );

create policy listar_entidades_para_gestionar_usuarios on public.entidad
  for select to authenticated
  using (
    ((select auth.jwt()) ->> 'is_anonymous') = 'false'
    and ((select auth.jwt()) -> 'app_metadata' -> 'admin_usuarios') = 'true'::jsonb
  );

alter table public.usuarios alter column ruc set not null;

create function public.sincronizar_ruc_usuario() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.ruc = new.ruc then
      return new;
    end if;
    delete from public.usuario_entidad where entidad_ruc = old.ruc and usuario_id = old.id;
  end if;
  insert into public.usuario_entidad (entidad_ruc, usuario_id) values (new.ruc, new.id)
    on conflict (entidad_ruc, usuario_id) do nothing;
  return new;
end;
$$;

revoke all on function public.sincronizar_ruc_usuario() from public, anon, authenticated;

create trigger sincronizar_ruc_usuario
after insert or update of ruc on public.usuarios
for each row execute function public.sincronizar_ruc_usuario();
