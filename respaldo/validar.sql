-- Consultas de control de solo lectura
SELECT count(*) AS columnas_datos FROM information_schema.columns WHERE table_schema='public' AND table_name='datos';
SELECT count(*) AS tablas_app FROM pg_tables WHERE schemaname IN ('public','xped_acceso');
SELECT count(*) AS funciones_app FROM pg_proc WHERE pronamespace IN ('public'::regnamespace,'xped_acceso'::regnamespace);
SELECT count(*) AS procedimientos FROM public.datos;
SELECT count(*) AS expedientes FROM public."Expedientes";
SELECT count(*) AS detalle FROM public."ExpedienteDetalle";
SELECT count(*) AS usuarios FROM public.usuarios;
SELECT count(*) AS cuentas_auth FROM auth.users;
SELECT count(*) AS migraciones FROM supabase_migrations.schema_migrations;
SELECT count(*) AS perfiles_sin_cuenta_vinculada FROM public.usuarios u LEFT JOIN auth.users a ON a.id=u.cuenta_auth_id WHERE u.cuenta_auth_id IS NOT NULL AND a.id IS NULL;
SELECT to_regprocedure('public.derivar_proceso_desierto(text,integer)') IS NOT NULL AS existe_derivacion;
SELECT count(*) AS funciones_adjudicacion FROM pg_proc WHERE pronamespace='xped_adjudicacion'::regnamespace;
