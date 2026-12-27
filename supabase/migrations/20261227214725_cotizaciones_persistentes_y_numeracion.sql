create table public."CorreoDestino" (
  "Id" bigint generated always as identity primary key,
  "Descripcion" text not null check (char_length(btrim("Descripcion")) between 1 and 250),
  "RucEntidad" text not null references public.entidad(ruc),
  "UsuarioId" integer,
  "Objeto" text not null,
  "USER" text,
  unique ("RucEntidad","Objeto","Descripcion"),
  foreign key ("RucEntidad","UsuarioId") references public.usuario_entidad(entidad_ruc,usuario_id)
);
alter table public."CorreoDestino" enable row level security;
revoke all on public."CorreoDestino" from public,anon,authenticated;
insert into public."CorreoDestino" ("Descripcion","RucEntidad","Objeto")
select valor,ruc_entidad,objeto from xped_acceso.contactos_cotizaciones where tipo='correos'
on conflict do nothing;
create table public."NumeroContacto" (
  "Id" bigint generated always as identity primary key,
  "Descripcion" text not null check (char_length(btrim("Descripcion")) between 1 and 250),
  "RucEntidad" text not null references public.entidad(ruc),
  "UsuarioId" integer,
  "Objeto" text not null,
  "USER" text,
  unique ("RucEntidad","Objeto","Descripcion"),
  foreign key ("RucEntidad","UsuarioId") references public.usuario_entidad(entidad_ruc,usuario_id)
);
alter table public."NumeroContacto" enable row level security;
revoke all on public."NumeroContacto" from public,anon,authenticated;
insert into public."NumeroContacto" ("Descripcion","RucEntidad","Objeto")
select valor,ruc_entidad,objeto from xped_acceso.contactos_cotizaciones where tipo='telefonos'
on conflict do nothing;
create table public."NombreContacto" (
  "Id" bigint generated always as identity primary key,
  "Descripcion" text not null check (char_length(btrim("Descripcion")) between 1 and 250),
  "RucEntidad" text not null references public.entidad(ruc),
  "UsuarioId" integer,
  "Objeto" text not null,
  "USER" text,
  unique ("RucEntidad","Objeto","Descripcion"),
  foreign key ("RucEntidad","UsuarioId") references public.usuario_entidad(entidad_ruc,usuario_id)
);
alter table public."NombreContacto" enable row level security;
revoke all on public."NombreContacto" from public,anon,authenticated;
insert into public."NombreContacto" ("Descripcion","RucEntidad","Objeto")
select valor,ruc_entidad,objeto from xped_acceso.contactos_cotizaciones where tipo='contacto'
on conflict do nothing;
create table public."ExpedienteNumeracion" (
  "RucEntidad" text primary key references public.entidad(ruc),
  "CTZ" integer not null default 0 check ("CTZ">=0),
  "CC" integer not null default 0 check ("CC">=0),
  "UsuarioId" integer,
  foreign key ("RucEntidad","UsuarioId") references public.usuario_entidad(entidad_ruc,usuario_id)
);
alter table public."ExpedienteNumeracion" enable row level security;
revoke all on public."ExpedienteNumeracion" from public,anon,authenticated;
insert into public."ExpedienteNumeracion" ("RucEntidad","CTZ","CC")
select e.ruc,coalesce(max(x."CTZ"),0),coalesce(max(x."CUADRO_C"),0)
from public.entidad e left join public."Expedientes" x on x."RucEntidad"=e.ruc group by e.ruc;
create table xped_acceso.cotizaciones_expedientes (
  expediente_id bigint primary key references public."Expedientes"("Id") on delete restrict,
  correos text, telefonos text, contacto text,
  usuario_id integer not null references public.usuarios(id),
  actualizado_en timestamptz not null default now()
);
alter table xped_acceso.cotizaciones_expedientes enable row level security;
revoke all on xped_acceso.cotizaciones_expedientes from public,anon,authenticated;
create or replace function xped_acceso.contexto_cotizacion(token text, expediente_id bigint)
returns table(entidad text,usuario integer,iniciales text,objeto text)
language plpgsql stable security definer set search_path='' as $f$
begin
  return query select s.entidad,s.perfil::integer,coalesce(u.iniciales,''),e."OBJETO"
    from xped_acceso.sesiones s join public.usuarios u on u.id=s.perfil and u.ruc=s.entidad
    join public."Expedientes" e on e."Id"=expediente_id and e."RucEntidad"=s.entidad
    where s.huella=extensions.digest(token,'sha256') and s.vence>now()
      and public.autorizar_opcion_documentos(token,'cotizaciones',e."OBJETO");
  if not found then raise exception 'Acceso no autorizado o expediente no encontrado' using errcode='42501'; end if;
end $f$;
revoke all on function xped_acceso.contexto_cotizacion(text,bigint) from public,anon,authenticated;
create or replace function xped_acceso.siguiente_numero_cotizacion(entidad text,usuario integer,tipo text)
returns integer language plpgsql security definer set search_path='' as $f$
declare n integer;
begin
  insert into public."ExpedienteNumeracion" ("RucEntidad") values(entidad) on conflict do nothing;
  if tipo='CTZ' then
    update public."ExpedienteNumeracion" x set "CTZ"=greatest(x."CTZ",coalesce((select max(e."CTZ") from public."Expedientes" e where e."RucEntidad"=entidad),0))+1,"UsuarioId"=usuario
      where x."RucEntidad"=entidad returning x."CTZ" into n;
  elsif tipo='CC' then
    update public."ExpedienteNumeracion" x set "CC"=greatest(x."CC",coalesce((select max(e."CUADRO_C") from public."Expedientes" e where e."RucEntidad"=entidad),0))+1,"UsuarioId"=usuario
      where x."RucEntidad"=entidad returning x."CC" into n;
  else raise exception 'Tipo de numeración inválido'; end if;
  return n;
end $f$;
revoke all on function xped_acceso.siguiente_numero_cotizacion(text,integer,text) from public,anon,authenticated;
create or replace function public.guardar_contacto_cotizaciones(token text,expediente_id bigint,tipo text,valor text)
returns void language plpgsql security definer set search_path='' as $f$
declare c record; tabla text; v text:=btrim(valor);
begin
  select * into c from xped_acceso.contexto_cotizacion(token,expediente_id);
  tabla:=case tipo when 'correos' then 'CorreoDestino' when 'telefonos' then 'NumeroContacto' when 'contacto' then 'NombreContacto' end;
  if tabla is null or v is null or char_length(v) not between 1 and 250 then raise exception 'Contacto inválido' using errcode='22023'; end if;
  execute format('insert into public.%I ("Descripcion","RucEntidad","UsuarioId","Objeto","USER") values ($1,$2,$3,upper(btrim($4)),$5) on conflict ("RucEntidad","Objeto","Descripcion") do nothing',tabla)
    using v,c.entidad,c.usuario,c.objeto,c.iniciales;
end $f$;
create or replace function public.listar_contactos_cotizaciones(token text,expediente_id bigint)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare c record; resultado jsonb;
begin
  select * into c from xped_acceso.contexto_cotizacion(token,expediente_id);
  select coalesce(jsonb_agg(jsonb_build_object('tipo',q.tipo,'valor',q.valor) order by q.tipo,q.valor),'[]'::jsonb) into resultado from (
    select 'correos' tipo,x."Descripcion" valor from public."CorreoDestino" x where x."RucEntidad"=c.entidad and x."Objeto"=upper(btrim(c.objeto))
    union select 'telefonos',x."Descripcion" from public."NumeroContacto" x where x."RucEntidad"=c.entidad and x."Objeto"=upper(btrim(c.objeto))
    union select 'contacto',x."Descripcion" from public."NombreContacto" x where x."RucEntidad"=c.entidad and x."Objeto"=upper(btrim(c.objeto))
    union select 'telefonos',btrim(o."TELEFONO") from public."ExpedienteOfertasCTZ2" o join public."Expedientes" e on e."RucEntidad"=o."RucEntidad" and e."EXP"=o."EXP"
      where e."Id"=expediente_id and o."RucEntidad"=c.entidad and o."CTZ"=e."CTZ" and nullif(btrim(o."TELEFONO"),'') is not null
  ) q;
  return resultado;
end $f$;

create or replace function public.obtener_cotizacion(token text,expediente_id bigint)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare c record; e public."Expedientes"%rowtype; m xped_acceso.cotizaciones_expedientes%rowtype; items jsonb;
begin
  select * into c from xped_acceso.contexto_cotizacion(token,expediente_id);
  select * into e from public."Expedientes" x where x."Id"=expediente_id;
  if e."CTZ" is null then return null; end if;
  select * into m from xped_acceso.cotizaciones_expedientes x where x.expediente_id=obtener_cotizacion.expediente_id;
  select coalesce(jsonb_agg(jsonb_build_object('item',d."ITEM",'descripcion',d."DETALLE",'unidad',d."UNIDADMEDIDA",'cantidad',d."CANTIDAD") order by d."ITEM"),'[]'::jsonb)
    into items from public."ExpedienteDetalle" d where d."RucEntidad"=c.entidad and d."EXP"=e."EXP";
  return jsonb_build_object('id','db:'||e."Id",'expediente_id','db:'||e."Id",'ctz',e."CTZ",'fecha_ctz',e."FECHA_CTZ",
    'publicacion',e."FECHA_PUBLIC",'fin',e."FECHA_FIN",'hora',e."HORA_FIN",'correos',m.correos,
    'telefonos',m.telefonos,'contacto',m.contacto,'items',items);
end $f$;
create or replace function public.guardar_cotizacion(token text,expediente_id bigint,datos jsonb)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare c record; e public."Expedientes"%rowtype; pub date; fin date; hora time; n integer; it record; v jsonb;
  canon jsonb; anterior jsonb; bloqueado boolean; cantidad integer; fecha_hoy date:=(now() at time zone 'America/Lima')::date;
begin
  select * into c from xped_acceso.contexto_cotizacion(token,expediente_id);
  select * into e from public."Expedientes" x where x."Id"=expediente_id and x."RucEntidad"=c.entidad for update;
  if not found then raise exception 'Expediente no encontrado'; end if;
  if coalesce(datos->>'publicacion','') !~ '^\d{4}-\d{2}-\d{2}$' or coalesce(datos->>'fin','') !~ '^\d{4}-\d{2}-\d{2}$'
    or coalesce(datos->>'hora','') !~ '^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$' then
    raise exception 'Ingrese fechas y hora válidas' using errcode='22023'; end if;
  pub:=(datos->>'publicacion')::date; fin:=(datos->>'fin')::date; hora:=(datos->>'hora')::time;
  if fin<pub then raise exception 'La fecha fin debe ser igual o posterior a la publicación' using errcode='22023'; end if;
  v:=coalesce(datos->'items','[]'::jsonb);
  if jsonb_typeof(v)<>'array' or jsonb_array_length(v)>500 then raise exception 'Lista de ítems inválida'; end if;
  if exists(select 1 from jsonb_array_elements(v) a where
    nullif(btrim(a->>'descripcion'),'') is null or nullif(btrim(a->>'unidad'),'') is null
    or coalesce(a->>'cantidad','') !~ '^[0-9]{1,9}$' or coalesce(a->>'item','') !~ '^[A-Za-z0-9_-]{0,20}$') then
    raise exception 'Complete descripción, unidad y cantidad entera de cada ítem' using errcode='22023'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('item',q.item,'descripcion',q.descripcion,'unidad',q.unidad,'cantidad',q.cantidad) order by q.item),'[]'::jsonb)
    into canon from (select coalesce(nullif(btrim(a->>'item'),''),lpad(ord::text,2,'0')) item,
      upper(btrim(a->>'descripcion')) descripcion,upper(btrim(a->>'unidad')) unidad,(a->>'cantidad')::integer cantidad
      from jsonb_array_elements(v) with ordinality as t(a,ord)) q;
  if exists(select 1 from jsonb_array_elements(canon) a where (a->>'cantidad')::integer<1)
    or (select count(*) from jsonb_array_elements(canon))<>(select count(distinct a->>'item') from jsonb_array_elements(canon) a) then
    raise exception 'Los ítems deben ser únicos y tener cantidad positiva' using errcode='22023'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('item',d."ITEM",'descripcion',d."DETALLE",'unidad',d."UNIDADMEDIDA",'cantidad',d."CANTIDAD") order by d."ITEM"),'[]'::jsonb)
    into anterior from public."ExpedienteDetalle" d where d."RucEntidad"=c.entidad and d."EXP"=e."EXP";
  select exists(select 1 from public."ExpedienteOfertasCTZ2" o where o."RucEntidad"=c.entidad and o."EXP"=e."EXP")
    or e."CUADRO_C" is not null into bloqueado;
  if bloqueado and canon<>anterior then raise exception 'No se pueden cambiar los ítems porque el expediente ya tiene ofertas o cuadro comparativo'; end if;
  if canon<>anterior then
    delete from public."ExpedienteDetalle" d where d."RucEntidad"=c.entidad and d."EXP"=e."EXP";
    for it in select * from jsonb_array_elements(canon) a loop
      insert into public."ExpedienteDetalle" ("RucEntidad","UsuarioId","EXP","ITEM","DETALLE","UNIDADMEDIDA","CANTIDAD","USER")
      values(c.entidad,c.usuario,e."EXP",it.value->>'item',it.value->>'descripcion',it.value->>'unidad',(it.value->>'cantidad')::integer,c.iniciales);
    end loop;
  end if;
  n:=e."CTZ";
  if n is null then
    n:=xped_acceso.siguiente_numero_cotizacion(c.entidad,c.usuario,'CTZ');
    update public."Expedientes" x set "CTZ"=n,"FECHA_CTZ"=fecha_hoy,"ESTADO"='COTIZADO',"FECHA_ESTADO"=fecha_hoy
      where x."Id"=expediente_id;
  end if;
  update public."Expedientes" x set "FECHA_PUBLIC"=pub,"FECHA_FIN"=fin,"HORA_FIN"=hora,"ActualizadoEn"=now() where x."Id"=expediente_id;
  insert into xped_acceso.cotizaciones_expedientes (expediente_id,correos,telefonos,contacto,usuario_id)
    values(expediente_id,nullif(btrim(datos->>'correos'),''),nullif(btrim(datos->>'telefonos'),''),nullif(btrim(datos->>'contacto'),''),c.usuario)
    on conflict on constraint cotizaciones_expedientes_pkey do update set correos=excluded.correos,telefonos=excluded.telefonos,
      contacto=excluded.contacto,usuario_id=excluded.usuario_id,actualizado_en=now();
  if nullif(btrim(datos->>'correos'),'') is not null then perform public.guardar_contacto_cotizaciones(token,expediente_id,'correos',datos->>'correos'); end if;
  if nullif(btrim(datos->>'telefonos'),'') is not null then perform public.guardar_contacto_cotizaciones(token,expediente_id,'telefonos',datos->>'telefonos'); end if;
  if nullif(btrim(datos->>'contacto'),'') is not null then perform public.guardar_contacto_cotizaciones(token,expediente_id,'contacto',datos->>'contacto'); end if;
  return public.obtener_cotizacion(token,expediente_id);
end $f$;
create or replace function public.eliminar_cotizacion(token text,expediente_id bigint)
returns void language plpgsql security definer set search_path='' as $f$
declare c record; e public."Expedientes"%rowtype; hoy date:=(now() at time zone 'America/Lima')::date;
begin
  select * into c from xped_acceso.contexto_cotizacion(token,expediente_id);
  select * into e from public."Expedientes" x where x."Id"=expediente_id for update;
  if e."CUADRO_C" is not null or exists(select 1 from public."ExpedienteOfertasCTZ2" o where o."RucEntidad"=c.entidad and o."EXP"=e."EXP") then
    raise exception 'La cotización tiene un cuadro u ofertas vinculadas y no se puede eliminar'; end if;
  if e."CTZ" is null then raise exception 'No hay cotización guardada'; end if;
  delete from xped_acceso.cotizaciones_expedientes m where m.expediente_id=eliminar_cotizacion.expediente_id;
  delete from public."ExpedienteDetalle" d where d."RucEntidad"=c.entidad and d."EXP"=e."EXP";
  update public."Expedientes" x set "CTZ"=null,"FECHA_CTZ"=null,"FECHA_PUBLIC"=null,"FECHA_FIN"=null,"HORA_FIN"=null,
    "ESTADO"=case when x."ESTADO"='COTIZADO' then 'REGISTRADO' else x."ESTADO" end,
    "FECHA_ESTADO"=case when x."ESTADO"='COTIZADO' then hoy else x."FECHA_ESTADO" end,
    "ActualizadoEn"=now() where x."Id"=expediente_id;
end $f$;

alter table public."ExpedienteOfertasCTZ2" add column if not exists "DIRECCION" text, add column if not exists "OBSERVACION" text;
create or replace function public.obtener_cuadro_cotizacion(token text,expediente_id bigint)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare c record; e public."Expedientes"%rowtype; q jsonb; proveedores jsonb;
begin
  select * into c from xped_acceso.contexto_cotizacion(token,expediente_id);
  select * into e from public."Expedientes" x where x."Id"=expediente_id;
  if e."CUADRO_C" is null or e."CTZ" is null then return null; end if;
  q:=public.obtener_cotizacion(token,expediente_id);
  select coalesce(jsonb_agg(jsonb_build_object('ruc',o."RUC",'razon',o."RAZON_SOCIAL",'plazo',o."PLAZO",
    'direccion',o."DIRECCION",'telefono',o."TELEFONO",'garantia',o."GARANTIA",'observacion',o."OBSERVACION",
    'precios',coalesce((select jsonb_agg(l."PRECIO_UNITARIO" order by d."ITEM") from public."ExpedienteDetalle" d
      left join public."ExpedienteOfertasCTZ1" l on l."DetalleId"=d."Id" and l."OfertaId"=o."Id"
      where d."RucEntidad"=c.entidad and d."EXP"=e."EXP"),'[]'::jsonb)
    ) order by o."Id"),'[]'::jsonb) into proveedores from public."ExpedienteOfertasCTZ2" o
    where o."RucEntidad"=c.entidad and o."EXP"=e."EXP" and o."CTZ"=e."CTZ";
  return jsonb_build_object('id','db:'||e."Id",'expediente_id','db:'||e."Id",'cc',e."CUADRO_C",
    'fecha',e."FECHA_CC",'items',coalesce(q->'items','[]'::jsonb),'proveedores',proveedores);
end $f$;
create or replace function public.guardar_cuadro_cotizacion(token text,expediente_id bigint,datos jsonb)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare c record; e public."Expedientes"%rowtype; p jsonb; a jsonb; d record; oferta bigint; n integer;
  indice integer; precio text; hoy date:=(now() at time zone 'America/Lima')::date;
begin
  select * into c from xped_acceso.contexto_cotizacion(token,expediente_id);
  select * into e from public."Expedientes" x where x."Id"=expediente_id for update;
  if e."CTZ" is null then raise exception 'Primero guarde la cotización'; end if;
  if exists(select 1 from public."ExpedienteBuenaPro" b where b."RucEntidad"=c.entidad and b."EXP"=e."EXP") then
    raise exception 'El expediente tiene buena pro registrada. No se puede modificar el cuadro'; end if;
  a:=coalesce(datos->'proveedores','[]'::jsonb);
  if jsonb_typeof(a)<>'array' or jsonb_array_length(a)>100 then raise exception 'Proveedores inválidos'; end if;
  if exists(select 1 from jsonb_array_elements(a) p where coalesce(p->>'ruc','') !~ '^[0-9]{11}$'
    or nullif(btrim(p->>'razon'),'') is null or jsonb_typeof(coalesce(p->'precios','[]'::jsonb))<>'array')
    or (select count(*) from jsonb_array_elements(a))<>(select count(distinct p->>'ruc') from jsonb_array_elements(a) p) then
    raise exception 'Ingrese proveedores únicos con RUC y razón social válidos'; end if;
  if exists(select 1 from jsonb_array_elements(a) p cross join lateral jsonb_array_elements(coalesce(p->'precios','[]'::jsonb)) v
    where v<>'null'::jsonb and (v#>>'{}') !~ '^[0-9]{1,12}(\.[0-9]{1,4})?$') then
    raise exception 'Precios inválidos'; end if;
  n:=e."CUADRO_C";
  if n is null then
    n:=xped_acceso.siguiente_numero_cotizacion(c.entidad,c.usuario,'CC');
    update public."Expedientes" x set "CUADRO_C"=n,"FECHA_CC"=hoy,"ActualizadoEn"=now() where x."Id"=expediente_id;
  end if;
  delete from public."ExpedienteOfertasCTZ1" l where l."RucEntidad"=c.entidad and l."EXP"=e."EXP" and l."CTZ"=e."CTZ";
  delete from public."ExpedienteOfertasCTZ2" o where o."RucEntidad"=c.entidad and o."EXP"=e."EXP" and o."CTZ"=e."CTZ";
  for p in select value from jsonb_array_elements(a) loop
    insert into public."ExpedienteOfertasCTZ2" ("RucEntidad","UsuarioId","EXP","CTZ","RUC","RAZON_SOCIAL","PLAZO","GARANTIA","TELEFONO","DIRECCION","OBSERVACION","USER")
      values(c.entidad,c.usuario,e."EXP",e."CTZ",p->>'ruc',upper(btrim(p->>'razon')),p->>'plazo',p->>'garantia',p->>'telefono',p->>'direccion',p->>'observacion',c.iniciales)
      returning "Id" into oferta;
    indice:=0;
    for d in select x.* from public."ExpedienteDetalle" x where x."RucEntidad"=c.entidad and x."EXP"=e."EXP" order by x."ITEM" loop
      precio:=p->'precios'->>indice;
      if precio is not null then
        insert into public."ExpedienteOfertasCTZ1" ("RucEntidad","UsuarioId","EXP","DetalleId","OfertaId","CTZ","RUC","ITEM","DETALLE","UNIDADMEDIDA","CANTIDAD","PRECIO_UNITARIO","USER")
        values(c.entidad,c.usuario,e."EXP",d."Id",oferta,e."CTZ",p->>'ruc',d."ITEM",d."DETALLE",d."UNIDADMEDIDA",d."CANTIDAD",precio::numeric,c.iniciales);
      end if;
      indice:=indice+1;
    end loop;
  end loop;
  return public.obtener_cuadro_cotizacion(token,expediente_id);
end $f$;
revoke all on function public.listar_contactos_cotizaciones(text,bigint) from public;
grant execute on function public.listar_contactos_cotizaciones(text,bigint) to anon,authenticated,service_role;
revoke all on function public.guardar_contacto_cotizaciones(text,bigint,text,text) from public;
grant execute on function public.guardar_contacto_cotizaciones(text,bigint,text,text) to anon,authenticated,service_role;
revoke all on function public.obtener_cotizacion(text,bigint) from public;
grant execute on function public.obtener_cotizacion(text,bigint) to anon,authenticated,service_role;
revoke all on function public.guardar_cotizacion(text,bigint,jsonb) from public;
grant execute on function public.guardar_cotizacion(text,bigint,jsonb) to anon,authenticated,service_role;
revoke all on function public.eliminar_cotizacion(text,bigint) from public;
grant execute on function public.eliminar_cotizacion(text,bigint) to anon,authenticated,service_role;
revoke all on function public.obtener_cuadro_cotizacion(text,bigint) from public;
grant execute on function public.obtener_cuadro_cotizacion(text,bigint) to anon,authenticated,service_role;
revoke all on function public.guardar_cuadro_cotizacion(text,bigint,jsonb) from public;
grant execute on function public.guardar_cuadro_cotizacion(text,bigint,jsonb) to anon,authenticated,service_role;
create or replace function public.listar_expedientes_cotizaciones(token text)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare entidad text; resultado jsonb;
begin
  if not coalesce(public.autorizar_opcion_documentos(token,'cotizaciones'),false) then
    raise exception 'Acceso no autorizado o sesión vencida' using errcode='42501'; end if;
  select s.entidad into entidad from xped_acceso.sesiones s where s.huella=extensions.digest(token,'sha256') and s.vence>now();
  if not found then raise exception 'Sesión vencida' using errcode='42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('Id',e."Id",'EXP',e."EXP",'DENOMINACION',e."DENOMINACION",'OBJETO',e."OBJETO",
    'FECHA_EXP',e."FECHA_EXP",'CTZ',e."CTZ",'FECHA_CTZ',e."FECHA_CTZ",'CUADRO_C',e."CUADRO_C",'FECHA_CC',e."FECHA_CC",
    'ESTADO',e."ESTADO",'FECHA_ESTADO',e."FECHA_ESTADO",'FECHA_PUBLIC',e."FECHA_PUBLIC",'FECHA_FIN',e."FECHA_FIN",
    'HORA_FIN',e."HORA_FIN",'USER',e."USER") order by e."FECHA_EXP" desc nulls last,e."Id" desc),'[]'::jsonb)
    into resultado from public."Expedientes" e where e."RucEntidad"=entidad and public.autorizar_opcion_documentos(token,'cotizaciones',e."OBJETO");
  return resultado;
end $f$;
revoke all on function public.listar_expedientes_cotizaciones(text) from public;
grant execute on function public.listar_expedientes_cotizaciones(text) to anon,authenticated,service_role;