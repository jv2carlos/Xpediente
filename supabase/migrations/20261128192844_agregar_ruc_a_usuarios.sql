alter table public.usuarios
  add column ruc text references public.entidad(ruc) on update cascade;

create index usuarios_ruc_idx on public.usuarios (ruc);
