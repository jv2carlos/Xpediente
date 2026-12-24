do $migration$
declare
  original text := pg_get_functiondef('xped_acceso.autenticar_directorio(text,bigint,text,text)'::regprocedure);
  nuevo text := replace(original, 'interval ''4 hours''', 'interval ''30 minutes''');
begin
  if original = nuevo then raise exception 'Revise la duración de autenticar_directorio'; end if;
  execute nuevo;
end $migration$;

-- Las sesiones anteriores tampoco pueden superar el nuevo límite.
update xped_acceso.sesiones set vence = now() + interval '30 minutes'
where vence > now() + interval '30 minutes';

-- Sin actividad solo se consulta el tiempo restante. La demora del cliente
-- descuenta el intervalo entre la última acción y el envío por lotes.
create function public.actividad_directorio(token text, demora_ms integer default null)
returns integer language plpgsql security definer set search_path='' as $$
declare
  fin timestamptz;
  clave bytea := extensions.digest(token,'sha256');
begin
  if demora_ms is null then
    select vence into fin from xped_acceso.sesiones where huella=clave;
  elsif demora_ms between 0 and 1799999 then
    update xped_acceso.sesiones
    set vence=greatest(vence,clock_timestamp()+interval '30 minutes' - demora_ms*interval '1 millisecond')
    where huella=clave and vence>clock_timestamp() returning vence into fin;
  end if;
  return greatest(0, floor(extract(epoch from fin-clock_timestamp())*1000)::integer);
end $$;
revoke all on function public.actividad_directorio(text,integer) from public;
grant execute on function public.actividad_directorio(text,integer) to anon,authenticated;
notify pgrst, 'reload schema';
