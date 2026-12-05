alter table public.usuarios alter column fecha_crea set default (statement_timestamp() at time zone 'America/Lima');
