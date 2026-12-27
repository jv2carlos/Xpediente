-- Permisos del menú de Otros documentos.
create or replace function xped_acceso.reglas_menu_documentos(tipo text)
returns jsonb language sql immutable set search_path = '' as $$
  select case tipo
    when 'Admin' then jsonb_build_object('opciones',to_jsonb(array['expedientes','areas','cotizaciones']::text[]),'alcance','todos')
    when 'User1' then jsonb_build_object('opciones',to_jsonb(array['areas','cotizaciones']::text[]),'alcance','todos')
    when 'User2' then jsonb_build_object('opciones',to_jsonb(array['areas','cotizaciones']::text[]),'alcance','no_bienes')
    when 'User3' then jsonb_build_object('opciones',to_jsonb(array['areas','cotizaciones']::text[]),'alcance','bienes')
    when 'Invitado1' then jsonb_build_object('opciones',to_jsonb(array['cotizaciones']::text[]),'alcance','todos')
    when 'Invitado2' then jsonb_build_object('opciones',to_jsonb(array['cotizaciones']::text[]),'alcance','no_bienes')
    when 'Invitado3' then jsonb_build_object('opciones',to_jsonb(array['cotizaciones']::text[]),'alcance','bienes')
    when 'User' then jsonb_build_object('opciones',to_jsonb(array['areas','cotizaciones']::text[]),'alcance','todos')
    when 'Invitado' then jsonb_build_object('opciones',to_jsonb(array['cotizaciones']::text[]),'alcance','todos')
    else null end
$$;
create or replace function public.menu_documentos(token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p record; reglas jsonb;
begin
  select u.nombre_usuario,u."TipoUser" as tipo,e.siglas into p
  from xped_acceso.sesiones s
  join public.usuarios u on u.id=s.perfil and u.ruc=s.entidad
  join public.entidad e on e.ruc=s.entidad
  where s.huella=extensions.digest(token,'sha256') and s.vence>now()
    and (u."FechaCaduca" is null or u."FechaCaduca">=(statement_timestamp() at time zone 'America/Lima')::date);
  if not found then return null; end if;
  reglas:=xped_acceso.reglas_menu_documentos(p.tipo);
  if reglas is null then return null; end if;
  return reglas||jsonb_build_object('nombre',p.nombre_usuario,'entidad',p.siglas,'tipo',
    case p.tipo when 'User' then 'User1' when 'Invitado' then 'Invitado1' else p.tipo end);
end $$;
create or replace function public.autorizar_opcion_documentos(token text, opcion text, objeto text default null)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare m jsonb; es_bien boolean;
begin
  m:=public.menu_documentos(token);
  if m is null or not coalesce((m->'opciones') ? opcion,false) then return false; end if;
  if objeto is null then return true; end if;
  if btrim(objeto)='' then return false; end if;
  es_bien:=upper(btrim(objeto)) in ('BIEN','BIENES');
  return (m->>'alcance'='todos') or (m->>'alcance'='bienes' and es_bien)
    or (m->>'alcance'='no_bienes' and not es_bien);
end $$;
revoke all on function public.menu_documentos(text) from public;
revoke all on function public.autorizar_opcion_documentos(text,text,text) from public;
grant execute on function public.menu_documentos(text) to anon, authenticated, service_role;
grant execute on function public.autorizar_opcion_documentos(text,text,text) to anon, authenticated, service_role;
