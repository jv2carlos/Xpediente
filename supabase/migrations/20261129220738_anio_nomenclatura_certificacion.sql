alter table xped_acceso.certificaciones add column anio_nomenclatura integer;
update xped_acceso.certificaciones set anio_nomenclatura=coalesce(substring(nomenclatura from '^([12][0-9]{3})-')::integer,extract(year from fecha)::integer);
alter table xped_acceso.certificaciones alter column anio_nomenclatura set default (extract(year from (statement_timestamp() at time zone 'America/Lima'))::integer);
