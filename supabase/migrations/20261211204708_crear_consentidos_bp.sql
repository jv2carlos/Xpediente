create table public."Consentidos_BP" (
  id_expediente integer not null references public.datos(id),
  item text not null check (btrim(item) <> ''),
  ruc_destinatario text check (ruc_destinatario ~ '^[0-9]{11}$'),
  razon_social text,
  monto_adjudicado_s numeric(18,2),
  fecha_adjudicado date,
  fecha_consentido date,
  fecha_probable_formalizacion date,
  primary key (id_expediente, item)
);

alter table public."Consentidos_BP" enable row level security;
revoke all on public."Consentidos_BP" from public, anon, authenticated;
