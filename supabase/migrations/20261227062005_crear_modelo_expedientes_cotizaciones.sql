-- Tablas de contratación según el modelo indicado.
create table public."Expedientes" (
  "Id" bigint generated always as identity primary key,
  "RucEntidad" text not null,
  "UsuarioId" integer not null,
  "EXP" integer not null check ("EXP">0),
  "DENOMINACION" text not null check (btrim("DENOMINACION")<>''),
  "OBJETO" text not null check (btrim("OBJETO")<>''),
  "FECHA_EXP" date not null default ((now() at time zone 'America/Lima')::date),
  "CTZ" integer check ("CTZ">0),
  "FECHA_CTZ" date,
  "CUADRO_C" integer check ("CUADRO_C">0),
  "FECHA_CC" date,
  "BuenaProId" bigint,
  "RUC" text check ("RUC" ~ '^[0-9]{11}$'),
  "RAZON_SOCIAL" text,
  "MONTO_BP" numeric(24,2) check ("MONTO_BP">=0),
  "FECHA_BP" date,
  "ESTADO" text not null default 'REGISTRADO' check (btrim("ESTADO")<>''),
  "FECHA_ESTADO" date not null default ((now() at time zone 'America/Lima')::date),
  "USER" text not null,
  "FECHA_PUBLIC" date,
  "FECHA_FIN" date,
  "HORA_FIN" time(0),
  "CreadoEn" timestamptz not null default now(),
  "ActualizadoEn" timestamptz not null default now(),
  constraint expedientes_entidad_usuario_fk foreign key ("RucEntidad","UsuarioId")
    references public.usuario_entidad(entidad_ruc,usuario_id) on update cascade on delete restrict,
  constraint expedientes_entidad_exp_uk unique ("RucEntidad","EXP"),
  constraint expedientes_fechas_ck check ("FECHA_FIN" is null or "FECHA_PUBLIC" is null or "FECHA_FIN">="FECHA_PUBLIC")
);
create table public."ExpedienteDetalle" (
  "Id" bigint generated always as identity primary key,
  "RucEntidad" text not null,
  "UsuarioId" integer not null,
  "EXP" integer not null,
  "ITEM" text not null check (btrim("ITEM")<>''),
  "DETALLE" text not null check (btrim("DETALLE")<>''),
  "UNIDADMEDIDA" text not null check (btrim("UNIDADMEDIDA")<>''),
  "CANTIDAD" integer not null check ("CANTIDAD">0),
  "USER" text not null,
  "CreadoEn" timestamptz not null default now(),
  "ActualizadoEn" timestamptz not null default now(),
  constraint detalle_entidad_usuario_fk foreign key ("RucEntidad","UsuarioId")
    references public.usuario_entidad(entidad_ruc,usuario_id) on update cascade on delete restrict,
  constraint detalle_expediente_fk foreign key ("RucEntidad","EXP")
    references public."Expedientes"("RucEntidad","EXP") on update cascade on delete restrict,
  constraint detalle_item_uk unique ("RucEntidad","EXP","ITEM"),
  constraint detalle_vinculo_uk unique ("Id","RucEntidad","EXP")
);
create table public."ExpedienteOfertasCTZ2" (
  "Id" bigint generated always as identity primary key,
  "RucEntidad" text not null,
  "UsuarioId" integer not null,
  "EXP" integer not null,
  "CTZ" integer not null check ("CTZ">0),
  "RUC" text not null check ("RUC" ~ '^[0-9]{11}$'),
  "RAZON_SOCIAL" text not null check (btrim("RAZON_SOCIAL")<>''),
  "PLAZO" text,
  "GARANTIA" text,
  "TELEFONO" text,
  "USER" text not null,
  "CreadoEn" timestamptz not null default now(),
  "ActualizadoEn" timestamptz not null default now(),
  constraint oferta2_entidad_usuario_fk foreign key ("RucEntidad","UsuarioId")
    references public.usuario_entidad(entidad_ruc,usuario_id) on update cascade on delete restrict,
  constraint oferta2_expediente_fk foreign key ("RucEntidad","EXP")
    references public."Expedientes"("RucEntidad","EXP") on update cascade on delete restrict,
  constraint oferta2_proveedor_uk unique ("RucEntidad","EXP","CTZ","RUC"),
  constraint oferta2_vinculo_uk unique ("Id","RucEntidad","EXP"),
  constraint oferta2_ruc_vinculo_uk unique ("Id","RucEntidad","EXP","RUC")
);
create table public."ExpedienteOfertasCTZ1" (
  "Id" bigint generated always as identity primary key,
  "RucEntidad" text not null,
  "UsuarioId" integer not null,
  "EXP" integer not null,
  "DetalleId" bigint not null,
  "OfertaId" bigint not null,
  "CTZ" integer not null,
  "RUC" text not null check ("RUC" ~ '^[0-9]{11}$'),
  "ITEM" text not null,
  "DETALLE" text not null,
  "UNIDADMEDIDA" text not null,
  "CANTIDAD" integer not null check ("CANTIDAD">0),
  "PRECIO_UNITARIO" numeric(18,4) not null check ("PRECIO_UNITARIO">=0),
  "SUBTOTAL" numeric(24,2) generated always as (round("CANTIDAD" * "PRECIO_UNITARIO",2)) stored,
  "USER" text not null,
  "CreadoEn" timestamptz not null default now(),
  "ActualizadoEn" timestamptz not null default now(),
  constraint oferta1_entidad_usuario_fk foreign key ("RucEntidad","UsuarioId")
    references public.usuario_entidad(entidad_ruc,usuario_id) on update cascade on delete restrict,
  constraint oferta1_detalle_fk foreign key ("DetalleId","RucEntidad","EXP")
    references public."ExpedienteDetalle"("Id","RucEntidad","EXP") on delete restrict,
  constraint oferta1_oferta_fk foreign key ("OfertaId","RucEntidad","EXP")
    references public."ExpedienteOfertasCTZ2"("Id","RucEntidad","EXP") on delete restrict,
  constraint oferta1_item_uk unique ("OfertaId","DetalleId")
);
create table public."ExpedienteBuenaPro" (
  "Id" bigint generated always as identity primary key,
  "RucEntidad" text not null,
  "UsuarioId" integer not null,
  "EXP" integer not null,
  "OfertaId" bigint,
  "RUC" text not null check ("RUC" ~ '^[0-9]{11}$'),
  "RAZON_SOCIAL" text not null check (btrim("RAZON_SOCIAL")<>''),
  "TOTAL" numeric(24,2) not null default 0 check ("TOTAL">=0),
  "ESTADO" text not null default 'REGISTRADO' check (btrim("ESTADO")<>''),
  "FECHA_BP" date not null default ((now() at time zone 'America/Lima')::date),
  "USER" text not null,
  "CreadoEn" timestamptz not null default now(),
  "ActualizadoEn" timestamptz not null default now(),
  constraint buena_entidad_usuario_fk foreign key ("RucEntidad","UsuarioId")
    references public.usuario_entidad(entidad_ruc,usuario_id) on update cascade on delete restrict,
  constraint buena_expediente_fk foreign key ("RucEntidad","EXP")
    references public."Expedientes"("RucEntidad","EXP") on update cascade on delete restrict,
  constraint buena_oferta_fk foreign key ("OfertaId","RucEntidad","EXP","RUC")
    references public."ExpedienteOfertasCTZ2"("Id","RucEntidad","EXP","RUC") on delete restrict,
  constraint buena_ruc_uk unique ("RucEntidad","EXP","RUC"),
  constraint buena_vinculo_uk unique ("Id","RucEntidad","EXP")
);
alter table public."Expedientes" add constraint expedientes_buena_fk foreign key ("BuenaProId","RucEntidad","EXP")
  references public."ExpedienteBuenaPro"("Id","RucEntidad","EXP") on delete restrict;

create index expedientes_usuario_idx on public."Expedientes"("RucEntidad","UsuarioId");
create index detalle_usuario_idx on public."ExpedienteDetalle"("RucEntidad","UsuarioId");
create index oferta2_usuario_idx on public."ExpedienteOfertasCTZ2"("RucEntidad","UsuarioId");
create index oferta1_usuario_idx on public."ExpedienteOfertasCTZ1"("RucEntidad","UsuarioId");
create index oferta1_detalle_idx on public."ExpedienteOfertasCTZ1"("DetalleId","RucEntidad","EXP");
create index buena_usuario_idx on public."ExpedienteBuenaPro"("RucEntidad","UsuarioId");
create index buena_oferta_idx on public."ExpedienteBuenaPro"("OfertaId","RucEntidad","EXP","RUC");
create index expedientes_buena_idx on public."Expedientes"("BuenaProId","RucEntidad","EXP");

-- USER muestra las iniciales del usuario identificado por UsuarioId.
create function xped_acceso.completar_usuario_expedientes() returns trigger
language plpgsql set search_path='' as $$
begin
  select coalesce(nullif(btrim(u.iniciales),''),u.nombre_usuario) into new."USER"
  from public.usuario_entidad m join public.usuarios u on u.id=m.usuario_id
  where m.entidad_ruc=new."RucEntidad" and m.usuario_id=new."UsuarioId";
  if not found then raise exception 'Usuario no vinculado a la entidad' using errcode='23503'; end if;
  if tg_op='UPDATE' then new."ActualizadoEn":=now(); end if;
  return new;
end $$;
create trigger expedientes_usuario before insert or update on public."Expedientes"
  for each row execute function xped_acceso.completar_usuario_expedientes();
create trigger detalle_usuario before insert or update on public."ExpedienteDetalle"
  for each row execute function xped_acceso.completar_usuario_expedientes();
create trigger oferta1_usuario before insert or update on public."ExpedienteOfertasCTZ1"
  for each row execute function xped_acceso.completar_usuario_expedientes();
create trigger oferta2_usuario before insert or update on public."ExpedienteOfertasCTZ2"
  for each row execute function xped_acceso.completar_usuario_expedientes();
create trigger buena_usuario before insert or update on public."ExpedienteBuenaPro"
  for each row execute function xped_acceso.completar_usuario_expedientes();

-- Los ítems y el proveedor de la oferta se recuperan de sus registros vinculados.
create function xped_acceso.completar_oferta_ctz1() returns trigger
language plpgsql set search_path='' as $$
declare d public."ExpedienteDetalle"%rowtype; o public."ExpedienteOfertasCTZ2"%rowtype;
begin
  select * into d from public."ExpedienteDetalle" where "Id"=new."DetalleId"
    and "RucEntidad"=new."RucEntidad" and "EXP"=new."EXP";
  if not found then raise exception 'Detalle ajeno o inexistente' using errcode='23503'; end if;
  select * into o from public."ExpedienteOfertasCTZ2" where "Id"=new."OfertaId"
    and "RucEntidad"=new."RucEntidad" and "EXP"=new."EXP";
  if not found then raise exception 'Oferta ajena o inexistente' using errcode='23503'; end if;
  new."ITEM":=d."ITEM"; new."DETALLE":=d."DETALLE"; new."UNIDADMEDIDA":=d."UNIDADMEDIDA";
  new."CANTIDAD":=d."CANTIDAD"; new."RUC":=o."RUC"; new."CTZ":=o."CTZ";
  return new;
end $$;
create trigger oferta1_datos before insert or update on public."ExpedienteOfertasCTZ1"
  for each row execute function xped_acceso.completar_oferta_ctz1();
create function xped_acceso.sincronizar_ofertas_ctz1() returns trigger
language plpgsql set search_path='' as $$
begin
  if tg_table_name='ExpedienteDetalle' then
    update public."ExpedienteOfertasCTZ1" set "DetalleId"=new."Id" where "DetalleId"=new."Id";
  else
    update public."ExpedienteOfertasCTZ1" set "OfertaId"=new."Id" where "OfertaId"=new."Id";
  end if;
  return new;
end $$;
create trigger detalle_sincronizar after update of "ITEM","DETALLE","UNIDADMEDIDA","CANTIDAD"
  on public."ExpedienteDetalle" for each row execute function xped_acceso.sincronizar_ofertas_ctz1();
create trigger oferta2_sincronizar after update of "RUC","CTZ"
  on public."ExpedienteOfertasCTZ2" for each row execute function xped_acceso.sincronizar_ofertas_ctz1();

-- El resumen de buena pro muestra la adjudicación elegida mediante BuenaProId.
create function xped_acceso.completar_resumen_buena_pro() returns trigger
language plpgsql set search_path='' as $$
declare b public."ExpedienteBuenaPro"%rowtype;
begin
  if new."BuenaProId" is null then
    new."RUC":=null; new."RAZON_SOCIAL":=null; new."MONTO_BP":=null; new."FECHA_BP":=null;
  else
    select * into b from public."ExpedienteBuenaPro" where "Id"=new."BuenaProId"
      and "RucEntidad"=new."RucEntidad" and "EXP"=new."EXP";
    if not found then raise exception 'Buena pro ajena o inexistente' using errcode='23503'; end if;
    new."RUC":=b."RUC"; new."RAZON_SOCIAL":=b."RAZON_SOCIAL"; new."MONTO_BP":=b."TOTAL"; new."FECHA_BP":=b."FECHA_BP";
  end if;
  return new;
end $$;
create trigger expedientes_resumen before insert or update on public."Expedientes"
  for each row execute function xped_acceso.completar_resumen_buena_pro();
create function xped_acceso.sincronizar_resumen_buena_pro() returns trigger
language plpgsql set search_path='' as $$
begin
  update public."Expedientes" set "BuenaProId"=new."Id" where "BuenaProId"=new."Id";
  return new;
end $$;
create trigger buena_sincronizar after update of "RUC","RAZON_SOCIAL","TOTAL","FECHA_BP"
  on public."ExpedienteBuenaPro" for each row execute function xped_acceso.sincronizar_resumen_buena_pro();

alter table public."Expedientes" enable row level security;
alter table public."ExpedienteDetalle" enable row level security;
alter table public."ExpedienteOfertasCTZ1" enable row level security;
alter table public."ExpedienteOfertasCTZ2" enable row level security;
alter table public."ExpedienteBuenaPro" enable row level security;
revoke all on public."Expedientes",public."ExpedienteDetalle",public."ExpedienteOfertasCTZ1",
  public."ExpedienteOfertasCTZ2",public."ExpedienteBuenaPro" from public,anon,authenticated;
revoke all on function xped_acceso.completar_usuario_expedientes(),xped_acceso.completar_oferta_ctz1(),
  xped_acceso.sincronizar_ofertas_ctz1(),xped_acceso.completar_resumen_buena_pro(),
  xped_acceso.sincronizar_resumen_buena_pro() from public,anon,authenticated;
