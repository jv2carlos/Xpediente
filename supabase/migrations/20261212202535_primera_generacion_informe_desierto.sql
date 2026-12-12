alter table public.datos add column fecha_generacion_informe_desierto date;

update public.datos set fecha_generacion_informe_desierto=fecha_estado
where upper(trim(etapa_seleccion))='DESIERTO' and fecha_estado is not null;

create function public.generar_informe_desierto(token text, registro integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  expediente public.datos%rowtype;
  hoy date := (now() at time zone 'America/Lima')::date;
begin
  select d.* into expediente from public.datos d
    join public.consultar_sesion_directorio(token) s on s.perfil=d.creador_id and s.entidad=d.entidad_ruc
    join public.usuarios u on u.id=s.perfil and upper(trim(u.iniciales))=upper(trim(d.ini))
    join public.entidad e on e.ruc=s.entidad and upper(trim(e.siglas))=upper(trim(d.sigla))
    where d.id=registro for update of d;
  if not found then raise insufficient_privilege; end if;
  if expediente.fecha_generacion_informe_desierto is null then
    update public.datos set fecha_generacion_informe_desierto=hoy, etapa_seleccion='DESIERTO',
      fecha_estado=hoy, version_ficha=version_ficha+1 where id=registro returning * into expediente;
  end if;
  return jsonb_build_object('estado',expediente.etapa_seleccion,'fecha_estado',expediente.fecha_estado,
    'version',expediente.version_ficha,'fecha_documento',expediente.fecha_generacion_informe_desierto);
end $$;
revoke all on function public.generar_informe_desierto(text,integer) from public;
grant execute on function public.generar_informe_desierto(text,integer) to anon, authenticated;