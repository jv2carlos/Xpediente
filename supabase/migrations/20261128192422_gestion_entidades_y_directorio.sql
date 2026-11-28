begin;

create table public.usuario_entidad (
  entidad_ruc text references public.entidad(ruc) on update cascade on delete restrict,
  usuario_id integer references public.usuarios(id) on delete cascade,
  primary key (entidad_ruc, usuario_id)
);
create index usuario_entidad_usuario_id_idx on public.usuario_entidad (usuario_id);
alter table public.usuario_entidad enable row level security;
revoke all on public.usuario_entidad from public, anon, authenticated;
grant select on public.usuario_entidad to authenticated;

create policy usuarios_de_entidad_asignada on public.usuario_entidad
  for select to authenticated
  using (
    ((select auth.jwt()) ->> 'is_anonymous') = 'false'
    and jsonb_typeof((select auth.jwt()) -> 'app_metadata' -> 'entidades_ruc') = 'array'
    and ((select auth.jwt()) -> 'app_metadata' -> 'entidades_ruc') ? entidad_ruc
  );

grant select (id, nro_dni, nombre_usuario, iniciales) on public.usuarios to authenticated;
create policy usuarios_visibles_por_entidad on public.usuarios
  for select to authenticated
  using (exists (
    select 1 from public.usuario_entidad as asignacion
    where asignacion.usuario_id = usuarios.id
  ));

grant insert, update, delete on public.entidad to authenticated;
create policy administrar_entidades on public.entidad
  for all to authenticated
  using (
    ((select auth.jwt()) ->> 'is_anonymous') = 'false'
    and ((select auth.jwt()) -> 'app_metadata' -> 'admin_entidades') = 'true'::jsonb
  )
  with check (
    ((select auth.jwt()) ->> 'is_anonymous') = 'false'
    and ((select auth.jwt()) -> 'app_metadata' -> 'admin_entidades') = 'true'::jsonb
  );

-- El RUC identifica la entidad en Auth y en las asignaciones.
-- Actualizarlo requiere coordinar las referencias y los permisos de las cuentas.
revoke update on public.entidad from authenticated;
grant update (nombre_entidad, siglas) on public.entidad to authenticated;

commit;
