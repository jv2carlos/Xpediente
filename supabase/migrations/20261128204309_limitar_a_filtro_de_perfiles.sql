drop function public.cuenta_para_ingreso(text,integer);
do $$ begin
  if exists (select 1 from public.usuarios where cuenta_auth_id is not null) then raise exception 'Existe una vinculación'; end if;
end $$;
alter table public.usuarios drop column cuenta_auth_id;