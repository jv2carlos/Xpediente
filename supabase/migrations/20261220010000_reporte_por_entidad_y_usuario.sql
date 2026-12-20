create function public.informe_reporte_entidad(token text, entidad_ruc text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare s record; e record; resultado jsonb; admin boolean; propietario boolean;
begin
 select * into s from public.consultar_sesion_directorio(token);
 if not found then raise insufficient_privilege; end if;
 select coalesce(u."TipoUser"='Admin',false) into admin from public.usuarios u where u.id=s.perfil;
 select exists(select 1 from auth.users a where a.id=auth.uid() and not coalesce(a.is_anonymous,false)
 and a.raw_app_meta_data->'admin_usuarios'='true'::jsonb) into propietario;
 if entidad_ruc is not null and entidad_ruc<>s.entidad and not propietario then raise insufficient_privilege; end if;
 select * into strict e from public.entidad where ruc=coalesce(entidad_ruc,s.entidad);
 select coalesce(jsonb_agg(to_jsonb(r) order by r.id desc),'[]'::jsonb) into resultado from (
 select d.id,d.tipo_procedimiento,d.tipo_procedimiento_abr,d.nro_procedimiento,d.anio_expediente,
 d.nomenclatura_procedimiento as nomenclatura,d.tipo_evaluadores,d.convocatoria,d.nombre_usuario,d.ini,
 d.meta,d.nro_rq,d.fecha_recepcion,d.denominacion,d.cuantia,d.objeto_contractual,d.fecha_estado,d.etapa_seleccion,
 d.fuente_f,d.nro_ccp_siaf,d.ruc_destino,d.razon_social,d.monto_adjudicado_s,d.nro_documento_perfeccionado,d.fecha_contrato,
 (select jsonb_agg(jsonb_build_array(c.f_financiamiento,c.nro_ccp_prevision,c.monto_asignado) order by c.fila) from public."Certificaciones" c where c.expediente_id=d.id) certificaciones,
 (select jsonb_agg(jsonb_build_array(b.item,b.ruc_destinatario,b.razon_social,b.monto_adjudicado_s,b."DocumentoFormalizado",b."FechaFormalizado") order by b.item) from public."Consentidos_BP" b where b.id_expediente=d.id) adjudicaciones
 from public.datos d where d.entidad_ruc=e.ruc and (admin or propietario or d.creador_id=s.perfil)
 ) r;
 return jsonb_build_object('ruc',e.ruc,'nombre_entidad',e.nombre_entidad,'siglas',e.siglas,'puede_buscar_usuario',admin or propietario,'entidades',
 case when propietario then (select coalesce(jsonb_agg(jsonb_build_object('ruc',ruc,'nombre_entidad',nombre_entidad,'siglas',siglas) order by nombre_entidad),'[]'::jsonb) from public.entidad) else '[]'::jsonb end,'procedimientos',resultado);
end $$;
revoke all on function public.informe_reporte_entidad(text,text) from public,anon;
grant execute on function public.informe_reporte_entidad(text,text) to authenticated;
grant execute on function public.informe_reporte_entidad(text,text) to anon;
