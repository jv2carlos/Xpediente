-- Retirar los objetos de expedientes creados en la migración anterior.
drop view public."ExpedientesGrid";
drop table public."ExpedienteOfertas";
drop table public."ExpedienteBuenaPro";
drop table public."ExpedienteDetalleCtz";
drop table public."Expedientes";
drop function xped_acceso.actualizar_fecha_documentos();
drop function xped_acceso.copiar_detalle_oferta();
drop function xped_acceso.sincronizar_detalle_ofertas();
drop function xped_acceso.actualizar_total_buena_pro();
drop function xped_acceso.validar_total_buena_pro();
