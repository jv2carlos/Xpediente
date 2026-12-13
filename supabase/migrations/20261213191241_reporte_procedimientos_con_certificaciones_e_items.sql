create function public.reporte_procedimientos(token text) returns jsonb
language plpgsql stable security definer set search_path='' as $report$
begin
 return (select coalesce(jsonb_agg(to_jsonb(r) order by r.id desc),'[]'::jsonb)
 from (
 select d.id,d.tipo_procedimiento,d.tipo_procedimiento_abr,d.nro_procedimiento,d.anio_expediente,
 d.nomenclatura_procedimiento as nomenclatura,d.tipo_evaluadores,d.convocatoria,d.nombre_usuario,d.ini,
 d.meta,d.nro_rq,d.fecha_recepcion,d.denominacion,d.cuantia,d.objeto_contractual,d.fecha_estado,d.etapa_seleccion,
 d.fuente_f,d.nro_ccp_siaf,d.ruc_destino,d.razon_social,d.monto_adjudicado_s,d.nro_documento_perfeccionado,d.fecha_contrato,
 (select jsonb_agg(jsonb_build_array(c.f_financiamiento,c.nro_ccp_prevision,c.monto_asignado) order by c.fila)
 from public."Certificaciones" c where c.expediente_id=d.id) certificaciones,
 (select jsonb_agg(jsonb_build_array(b.item,b.ruc_destinatario,b.razon_social,b.monto_adjudicado_s,b."DocumentoFormalizado",b."FechaFormalizado") order by b.item)
 from public."Consentidos_BP" b where b.id_expediente=d.id) adjudicaciones
 from public.consultar_sesion_directorio(token) s
 join public.usuarios u on u.id=s.perfil join public.entidad e on e.ruc=s.entidad
 join public.datos d on d.creador_id=s.perfil and d.entidad_ruc=s.entidad
 and upper(trim(d.ini))=upper(trim(u.iniciales)) and upper(trim(d.sigla))=upper(trim(e.siglas))
 ) r);
end;
$report$;
 revoke all on function public.reporte_procedimientos(text) from public;
 grant execute on function public.reporte_procedimientos(text) to anon,authenticated;