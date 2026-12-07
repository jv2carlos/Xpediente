create table public."ModalidadPago" (
  id integer generated always as identity primary key,
  nombre text not null unique check (length(trim(nombre)) > 0)
);
alter table public."ModalidadPago" enable row level security;
revoke all on public."ModalidadPago" from public, anon, authenticated;
insert into public."ModalidadPago" (nombre) values
  ('Suma alzada'),
  ('Precios unitarios'),
  ('Esquema mixto'),
  ('Tarifas'),
  ('En base a porcentajes'),
  ('En base a un honorario fijo y una comisión de éxito'),
  ('Pago por consumo'),
  ('Costo reembolsable'),
  ('Pago por disponibilidad (*)'),
  ('Pago por activación (*)'),
  ('Pago mixto (*)');

create table public."Segmentacion" (
  id integer generated always as identity primary key,
  nombre text not null unique check (length(trim(nombre)) > 0)
);
alter table public."Segmentacion" enable row level security;
revoke all on public."Segmentacion" from public, anon, authenticated;
insert into public."Segmentacion" (nombre) values
  ('RUTINARIO - Indagación básica'),
  ('OPERACIONAL - Indagación avanzada'),
  ('CRÍTICO - Consulta al mercado básica'),
  ('ESTRATÉGICO - Consulta al mercado avanzada'),
  ('CONTRATACIÓN BÁSICA - Consulta al mercado básica'),
  ('CONTRATACIÓN AVANZADA - Consulta al mercado avanzada');

create function public.catalogos_aprobacion(token text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select from public.consultar_sesion_directorio(token)) then
    raise insufficient_privilege;
  end if;
  return jsonb_build_object(
    'pagos',(select jsonb_agg(jsonb_build_object('id',id,'nombre',nombre) order by id) from public."ModalidadPago"),
    'segmentacion',(select jsonb_agg(jsonb_build_object('id',id,'nombre',nombre) order by id) from public."Segmentacion")
  );
end $$;
revoke all on function public.catalogos_aprobacion(text) from public, anon, authenticated;
grant execute on function public.catalogos_aprobacion(text) to anon, authenticated;
