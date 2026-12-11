create or replace function public.conformidad_bases(token text, registro integer, ficha jsonb default null, revision integer default null)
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
      "fecha_aprobación_Anexo2" = nullif(ficha->>'anexo','')::date, etapa_seleccion = 'CONFORMIDAD_DE_BASES', fecha_estado = (statement_timestamp() at time zone 'America/Lima')::date,
      version_ficha = version_ficha + 1
      where id = registro returning * into d;
  end if;
  return jsonb_build_object('conformidad',d.fecha_conformidad_bases,'anexo',d."fecha_aprobación_Anexo2",'version',d.version_ficha,
    'estado',d.etapa_seleccion,'fecha_estado',d.fecha_estado,'acta',jsonb_build_object(
      'tipo',d.tipo_evaluadores,'numero',d.nro_acta_1,'ccp',d.nro_ccp_siaf,'pagos',d.modalidad_pagos,
      'designacion',d.documento_designacion,'fecha_designacion',d.fecha_designacion,
      'dependencia',d.dependencia_titular_dec,
      'titulares',jsonb_build_array(concat_ws(' - ',nullif(trim(d.presidente_titular_dec),''),nullif(trim(d.dni_1::text),'')),
        concat_ws(' - ',nullif(trim(d.primer_miembro_titular),''),nullif(trim(d.dni_3::text),'')),
        concat_ws(' - ',nullif(trim(d.segundo_miembro_titular),''),nullif(trim(d.dni_5::text),''))),
      'suplentes',jsonb_build_array(concat_ws(' - ',nullif(trim(d.presidente_suplente_dec),''),nullif(trim(d.dni_2::text),'')),
        concat_ws(' - ',nullif(trim(d.primer_miembro_suplente),''),nullif(trim(d.dni_4::text),'')),
        concat_ws(' - ',nullif(trim(d.segundo_miembro_suplente),''),nullif(trim(d.dni_6::text),'')))));
end;
$$;
revoke all on function public.conformidad_bases(text,integer,jsonb,integer) from public;
grant execute on function public.conformidad_bases(text,integer,jsonb,integer) to anon, authenticated;
