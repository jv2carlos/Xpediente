create or replace function xped_acceso.contexto_cotizacion(token text, expediente_id bigint)
returns table(entidad text,usuario integer,iniciales text,objeto text)
language plpgsql stable security definer set search_path='' as $f$
begin
  return query select s.entidad,s.perfil::integer,coalesce(u.iniciales::text,''),e."OBJETO"
    from xped_acceso.sesiones s join public.usuarios u on u.id=s.perfil and u.ruc=s.entidad
    join public."Expedientes" e on e."Id"=expediente_id and e."RucEntidad"=s.entidad
    where s.huella=extensions.digest(token,'sha256') and s.vence>now()
      and public.autorizar_opcion_documentos(token,'cotizaciones',e."OBJETO");
  if not found then raise exception 'Acceso no autorizado o expediente no encontrado' using errcode='42501'; end if;
end $f$;
revoke all on function xped_acceso.contexto_cotizacion(text,bigint) from public,anon,authenticated;
