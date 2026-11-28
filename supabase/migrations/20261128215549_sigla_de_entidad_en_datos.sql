alter table public.datos add column sigla text;
update public.datos set sigla='UNSAAC';
create function xped_acceso.asignar_sigla_datos() returns trigger language plpgsql set search_path='' as $$
begin
 if new.entidad_ruc is not null then
 select e.siglas into strict new.sigla from public.entidad e where e.ruc=new.entidad_ruc;
 end if;
 return new;
end $$;
create trigger datos_sigla_entidad before insert or update of entidad_ruc on public.datos for each row execute function xped_acceso.asignar_sigla_datos();