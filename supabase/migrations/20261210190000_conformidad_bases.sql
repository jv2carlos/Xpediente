alter table public.datos add column fecha_conformidad_bases date;

create function public.conformidad_bases(token text, registro integer, ficha jsonb default null, revision integer default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p record;
  d public.datos%rowtype;
begin
  select * into strict p from public.consultar_sesion_directorio(token);
  select x.* into strict d from public.datos x
    join public.usuarios u on u.id = p.perfil
    join public.entidad e on e.ruc = p.entidad
    where x.id = registro and x.creador_id = p.perfil and x.entidad_ruc = p.entidad
      and upper(trim(x.ini)) = upper(trim(u.iniciales))
      and upper(trim(x.sigla)) = upper(trim(e.siglas))
    for update of x;
  if ficha is not null then
    if d.version_ficha is distinct from revision or revision is null then raise serialization_failure; end if;
    if nullif(ficha->>'conformidad','') is null or not (ficha ? 'anexo') then raise invalid_parameter_value; end if;
    update public.datos set fecha_conformidad_bases = (ficha->>'conformidad')::date,
      "fecha_aprobación_Anexo2" = nullif(ficha->>'anexo','')::date, version_ficha = version_ficha + 1
      where id = registro returning * into d;
  end if;
  return jsonb_build_object('conformidad',d.fecha_conformidad_bases,'anexo',d."fecha_aprobación_Anexo2",'version',d.version_ficha);
end;
$$;
revoke all on function public.conformidad_bases(text,integer,jsonb,integer) from public;
grant execute on function public.conformidad_bases(text,integer,jsonb,integer) to anon, authenticated;
