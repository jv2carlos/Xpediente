create trigger vincular_metadata_de_directorio after update of raw_app_meta_data on auth.users
for each row when ((new.raw_app_meta_data ? 'perfil_gestionado') and
  (old.raw_app_meta_data->'perfil_gestionado') is distinct from (new.raw_app_meta_data->'perfil_gestionado'))
execute function public.vincular_cuenta_de_directorio();