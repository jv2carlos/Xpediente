-- Exclusivamente en una instancia de prueba local vacía, nunca en Supabase.
DO $$
DECLARE rol text;
BEGIN
 FOREACH rol IN ARRAY ARRAY['authenticated','anon','service_role','supabase_auth_admin','supabase_admin'] LOOP
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=rol) THEN EXECUTE format('CREATE ROLE %I NOLOGIN',rol); END IF;
 END LOOP;
END $$;
CREATE SCHEMA xped_acceso;
CREATE SCHEMA extensions;
CREATE EXTENSION pgcrypto WITH SCHEMA extensions;
CREATE SCHEMA auth;
CREATE SCHEMA supabase_migrations;
CREATE SCHEMA xped_adjudicacion;
