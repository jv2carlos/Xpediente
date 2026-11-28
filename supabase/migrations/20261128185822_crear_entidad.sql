create table public.entidad (
  ruc text primary key check (ruc ~ '^[0-9]{11}$'),
  nombre_entidad text not null check (btrim(nombre_entidad) <> ''),
  siglas text not null check (btrim(siglas) <> '')
);

alter table public.entidad enable row level security;

revoke all on table public.entidad from public, anon, authenticated;
grant select on table public.entidad to authenticated;

create policy entidad_asignada on public.entidad
  for select to authenticated
  using (
    ((select auth.jwt()) ->> 'is_anonymous') = 'false'
    and jsonb_typeof((select auth.jwt()) -> 'app_metadata' -> 'entidades_ruc') = 'array'
    and ((select auth.jwt()) -> 'app_metadata' -> 'entidades_ruc') ? ruc
  );
