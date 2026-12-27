-- Expedientes de contratación, requerimientos, ofertas y buena pro.
create table public."Expedientes" (
  "Id" bigint generated always as identity primary key,
  "RucEntidad" text not null,
  "UsuarioId" integer not null,
  "Expediente" text not null check (btrim("Expediente") <> ''),
  "Denominacion" text not null check (btrim("Denominacion") <> ''),
  "Objeto" text not null check (btrim("Objeto") <> ''),
  "Fecha" date not null default ((now() at time zone 'America/Lima')::date),
  "CuadroC" text,
  "FechaCuadro" date,
  "Estado" text not null default 'REGISTRADO' check (btrim("Estado") <> ''),
  "FechaEstado" date not null default ((now() at time zone 'America/Lima')::date),
  "CreadoEn" timestamptz not null default now(),
  "ActualizadoEn" timestamptz not null default now(),
  constraint expedientes_cuadro_fecha_ck check (("CuadroC" is null) = ("FechaCuadro" is null)),
  constraint expedientes_usuario_entidad_fk foreign key ("RucEntidad","UsuarioId")
    references public.usuario_entidad(entidad_ruc,usuario_id) on update cascade on delete restrict,
  constraint expedientes_numero_entidad_uk unique ("RucEntidad","Expediente")
);
create index expedientes_usuario_idx on public."Expedientes" ("RucEntidad","UsuarioId");

create table public."ExpedienteDetalleCtz" (
  "Id" bigint generated always as identity primary key,
  "ExpedienteId" bigint not null references public."Expedientes"("Id") on delete restrict,
  "Ctz" text not null check (btrim("Ctz") <> ''),
  "FechaCtz" date not null default ((now() at time zone 'America/Lima')::date),
  "Item" integer not null check ("Item" > 0),
  "Descripcion" text not null check (btrim("Descripcion") <> ''),
  "UnidadMedida" text not null check (btrim("UnidadMedida") <> ''),
  "Cantidad" numeric(18,4) not null check ("Cantidad" > 0),
  "CreadoEn" timestamptz not null default now(),
  "ActualizadoEn" timestamptz not null default now(),
  constraint detalle_ctz_item_uk unique ("ExpedienteId","Ctz","Item"),
  constraint detalle_ctz_id_expediente_uk unique ("Id","ExpedienteId")
);

create table public."ExpedienteBuenaPro" (
  "Id" bigint generated always as identity primary key,
  "ExpedienteId" bigint not null references public."Expedientes"("Id") on delete restrict,
  "Ruc" text not null check ("Ruc" ~ '^[0-9]{11}$'),
  "RazonSocial" text not null check (btrim("RazonSocial") <> ''),
  "Total" numeric(24,2) not null default 0 check ("Total" >= 0),
  "Estado" text not null default 'REGISTRADO' check (btrim("Estado") <> ''),
  "FechaEstado" date not null default ((now() at time zone 'America/Lima')::date),
  "CreadoEn" timestamptz not null default now(),
  "ActualizadoEn" timestamptz not null default now(),
  constraint buena_pro_expediente_ruc_uk unique ("ExpedienteId","Ruc"),
  constraint buena_pro_vinculo_uk unique ("Id","ExpedienteId","Ruc")
);

create table public."ExpedienteOfertas" (
  "Id" bigint generated always as identity primary key,
  "ExpedienteId" bigint not null references public."Expedientes"("Id") on delete restrict,
  "DetalleCtzId" bigint not null,
  "BuenaProId" bigint,
  "Ctz" text not null,
  "FechaCtz" date not null,
  "Item" integer not null check ("Item" > 0),
  "Descripcion" text not null,
  "UnidadMedida" text not null,
  "Cantidad" numeric(18,4) not null check ("Cantidad" > 0),
  "Ruc" text not null check ("Ruc" ~ '^[0-9]{11}$'),
  "RazonSocial" text not null check (btrim("RazonSocial") <> ''),
  "PrecioUni" numeric(18,4) not null check ("PrecioUni" >= 0),
  "Subtotal" numeric(24,2) generated always as (round("Cantidad" * "PrecioUni", 2)) stored,
  "CreadoEn" timestamptz not null default now(),
  "ActualizadoEn" timestamptz not null default now(),
  constraint oferta_detalle_fk foreign key ("DetalleCtzId","ExpedienteId")
    references public."ExpedienteDetalleCtz"("Id","ExpedienteId") on delete restrict,
  constraint oferta_buena_pro_fk foreign key ("BuenaProId","ExpedienteId","Ruc")
    references public."ExpedienteBuenaPro"("Id","ExpedienteId","Ruc") on delete restrict,
  constraint oferta_detalle_ruc_uk unique ("DetalleCtzId","Ruc")
);
create index ofertas_expediente_idx on public."ExpedienteOfertas" ("ExpedienteId");
create index ofertas_buena_pro_idx on public."ExpedienteOfertas" ("BuenaProId","ExpedienteId","Ruc");

create function xped_acceso.actualizar_fecha_documentos() returns trigger
language plpgsql set search_path = '' as $$
begin new."ActualizadoEn":=now(); return new; end $$;
create trigger expedientes_fecha before update on public."Expedientes" for each row execute function xped_acceso.actualizar_fecha_documentos();
create trigger detalle_ctz_fecha before update on public."ExpedienteDetalleCtz" for each row execute function xped_acceso.actualizar_fecha_documentos();
create trigger ofertas_fecha before update on public."ExpedienteOfertas" for each row execute function xped_acceso.actualizar_fecha_documentos();
create trigger buena_pro_fecha before update on public."ExpedienteBuenaPro" for each row execute function xped_acceso.actualizar_fecha_documentos();

-- Los datos repetidos en una oferta proceden del ítem vinculado.
create function xped_acceso.copiar_detalle_oferta() returns trigger
language plpgsql set search_path = '' as $$
declare d public."ExpedienteDetalleCtz"%rowtype;
begin
  select * into d from public."ExpedienteDetalleCtz" where "Id"=new."DetalleCtzId";
  if not found then raise exception 'Detalle de cotización inexistente' using errcode='23503'; end if;
  if new."ExpedienteId" is not null and new."ExpedienteId"<>d."ExpedienteId" then
    raise exception 'El detalle pertenece a otro expediente' using errcode='23503';
  end if;
  new."ExpedienteId":=d."ExpedienteId"; new."Ctz":=d."Ctz"; new."FechaCtz":=d."FechaCtz";
  new."Item":=d."Item"; new."Descripcion":=d."Descripcion"; new."UnidadMedida":=d."UnidadMedida"; new."Cantidad":=d."Cantidad";
  return new;
end $$;
create trigger oferta_copiar_detalle before insert or update on public."ExpedienteOfertas"
  for each row execute function xped_acceso.copiar_detalle_oferta();
create function xped_acceso.sincronizar_detalle_ofertas() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public."ExpedienteOfertas" set "DetalleCtzId"=new."Id" where "DetalleCtzId"=new."Id";
  return new;
end $$;
create trigger detalle_sincronizar_ofertas after update of "Ctz","FechaCtz","Item","Descripcion","UnidadMedida","Cantidad"
  on public."ExpedienteDetalleCtz" for each row execute function xped_acceso.sincronizar_detalle_ofertas();

create function xped_acceso.actualizar_total_buena_pro() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op in ('UPDATE','DELETE') then
    if old."BuenaProId" is not null then
      update public."ExpedienteBuenaPro" b set "Total"=coalesce((select sum(o."Subtotal") from public."ExpedienteOfertas" o where o."BuenaProId"=old."BuenaProId"),0)
      where b."Id"=old."BuenaProId";
    end if;
  end if;
  if tg_op in ('INSERT','UPDATE') then
    if new."BuenaProId" is not null then
      update public."ExpedienteBuenaPro" b set "Total"=coalesce((select sum(o."Subtotal") from public."ExpedienteOfertas" o where o."BuenaProId"=new."BuenaProId"),0)
      where b."Id"=new."BuenaProId";
    end if;
  end if;
  return null;
end $$;
create trigger oferta_total_buena_pro after insert or update or delete on public."ExpedienteOfertas"
  for each row execute function xped_acceso.actualizar_total_buena_pro();
create function xped_acceso.validar_total_buena_pro() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists(select 1 from public."ExpedienteOfertas" where "BuenaProId"=new."Id") then
    select coalesce(sum("Subtotal"),0) into new."Total" from public."ExpedienteOfertas" where "BuenaProId"=new."Id";
  end if;
  return new;
end $$;
create trigger buena_pro_validar_total before update of "Total" on public."ExpedienteBuenaPro"
  for each row execute function xped_acceso.validar_total_buena_pro();

alter table public."Expedientes" enable row level security;
alter table public."ExpedienteDetalleCtz" enable row level security;
alter table public."ExpedienteOfertas" enable row level security;
alter table public."ExpedienteBuenaPro" enable row level security;
revoke all on public."Expedientes", public."ExpedienteDetalleCtz", public."ExpedienteOfertas", public."ExpedienteBuenaPro" from public, anon, authenticated;
revoke all on function xped_acceso.actualizar_fecha_documentos(), xped_acceso.copiar_detalle_oferta(),
  xped_acceso.sincronizar_detalle_ofertas(), xped_acceso.actualizar_total_buena_pro(),
  xped_acceso.validar_total_buena_pro() from public, anon, authenticated;

-- Vista del grid. Una fila por buena pro, o una fila sin adjudicación.
create view public."ExpedientesGrid" with (security_invoker=true) as
select e."Id",e."RucEntidad",e."UsuarioId",e."Expediente",e."Denominacion",e."Objeto",e."Fecha",
  c."Ctz",c."FechaCtz",e."CuadroC",e."FechaCuadro",b."Ruc",b."RazonSocial",b."Total" as "Monto",
  e."Estado",e."FechaEstado",u.iniciales as "User"
from public."Expedientes" e
join public.usuarios u on u.id=e."UsuarioId"
left join lateral (select d."Ctz",d."FechaCtz" from public."ExpedienteDetalleCtz" d
  where d."ExpedienteId"=e."Id" order by d."FechaCtz" desc,d."Id" desc limit 1) c on true
left join public."ExpedienteBuenaPro" b on b."ExpedienteId"=e."Id";
revoke all on public."ExpedientesGrid" from public, anon, authenticated;
