create function public.modificar_entidad_por_perfil(token text, accion text, identificador text, nombre_anterior text, siglas_anteriores text, nombre_nuevo text, siglas_nuevas text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare resultado public.entidad%rowtype;
begin
 perform xped_acceso.validar_alta_entidad(token);
 if accion='editar' then
   if nullif(btrim(nombre_nuevo),'') is null or nullif(btrim(siglas_nuevas),'') is null then raise invalid_parameter_value; end if;
   update public.entidad e set nombre_entidad=upper(btrim(nombre_nuevo)), siglas=upper(btrim(siglas_nuevas))
    where e.ruc=identificador and e.nombre_entidad=nombre_anterior and e.siglas=siglas_anteriores returning e.* into resultado;
 elsif accion='eliminar' then
   -- El trigger proteger_baja_entidad comprueba Datos dentro de esta operación.
   delete from public.entidad e where e.ruc=identificador and e.nombre_entidad=nombre_anterior and e.siglas=siglas_anteriores returning e.* into resultado;
 else
   raise invalid_parameter_value;
 end if;
 if resultado.ruc is null then return null; end if;
 return to_jsonb(resultado);
end $$;
revoke all on function public.modificar_entidad_por_perfil(text,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.modificar_entidad_por_perfil(text,text,text,text,text,text,text) to anon,authenticated;