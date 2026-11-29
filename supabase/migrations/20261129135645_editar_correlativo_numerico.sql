create or replace function public.gestionar_tipos_procedimiento(
 token text, entidad text, accion text, registro integer, anterior text,
 valor text, abreviatura text, abreviatura_anterior text, correlativo_actual text, contador_leido integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 perfil record;
 item public.tipo_procedimientos%rowtype;
 nombre text := upper(btrim(valor));
 proximo integer;
 abr text := upper(btrim(abreviatura));
begin
 select * into strict perfil from public.consultar_sesion_directorio(token);
 if entidad is null or (entidad is distinct from perfil.entidad and not coalesce(perfil.gestion_entidades,false)) then raise insufficient_privilege; end if;
 if accion is null or accion not in ('listar','crear','editar','eliminar') then raise invalid_parameter_value; end if;
 if accion in ('crear','editar') and (nullif(nombre,'') is null or length(nombre)>255 or nullif(abr,'') is null or length(abr)>255) then raise invalid_parameter_value; end if;
 if accion in ('editar','eliminar') then
  select * into item from public.tipo_procedimientos t where t.id=registro and t.ruc=entidad for update;
  if not found or anterior is distinct from item.tipo_procedimiento or abreviatura_anterior is distinct from item.tipo_procedimiento_abr then raise serialization_failure; end if;
 end if;
 if accion in ('crear','editar') then
  if correlativo_actual is null or correlativo_actual !~ '^[0-9]{1,10}$' then raise invalid_parameter_value; end if;
  if correlativo_actual::bigint > 2147483645 then raise invalid_parameter_value; end if;
  if accion='editar' and item.nroproceso is distinct from contador_leido then raise serialization_failure; end if;
  proximo := correlativo_actual::integer+1;
  if correlativo_actual::integer=0 and coalesce(item.nroproceso,0)=0 then proximo:=0; end if;
  if exists(select from public.datos d where (d.entidad_ruc=entidad or (d.entidad_ruc is null and entidad='20172474501' and upper(trim(d.sigla))='UNSAAC'))
    and (upper(trim(d.tipo_procedimiento)) in (nombre,abr,upper(item.tipo_procedimiento),upper(item.tipo_procedimiento_abr)) or upper(trim(d.tipo_procedimiento_abr)) in (abr,upper(item.tipo_procedimiento_abr)))
    and d.nro_procedimiento>=proximo) then raise exception 'El correlativo es menor que un número ya registrado.' using errcode='23514'; end if;
 end if;
 if accion='crear' then
  insert into public.tipo_procedimientos(ruc,tipo_procedimiento,tipo_procedimiento_abr,nroproceso) values(entidad,nombre,abr,proximo) returning * into item;
 elsif accion='eliminar' then
  if exists(select from public.datos d where (d.entidad_ruc=entidad or (d.entidad_ruc is null and entidad='20172474501' and upper(trim(d.sigla))='UNSAAC'))
    and (upper(trim(d.tipo_procedimiento)) in (upper(anterior),upper(abreviatura_anterior)) or upper(trim(d.tipo_procedimiento_abr))=upper(abreviatura_anterior))) then raise foreign_key_violation; end if;
  delete from public.tipo_procedimientos where id=registro and ruc=entidad;
 elsif accion='editar' then
  if nombre is distinct from anterior or abr is distinct from abreviatura_anterior then
   update public.datos d set tipo_procedimiento=nombre,tipo_procedimiento_abr=abr,version_ficha=version_ficha+1
    where (d.entidad_ruc=entidad or (d.entidad_ruc is null and entidad='20172474501' and upper(trim(d.sigla))='UNSAAC'))
    and (upper(trim(d.tipo_procedimiento)) in (upper(anterior),upper(abreviatura_anterior)) or upper(trim(d.tipo_procedimiento_abr))=upper(abreviatura_anterior));
  end if;
  update public.tipo_procedimientos set tipo_procedimiento=nombre,tipo_procedimiento_abr=abr,nroproceso=proximo where id=registro and ruc=entidad;
 end if;
 return jsonb_build_object('id',item.id,'entidades',(select jsonb_agg(jsonb_build_object('ruc',e.ruc,'nombre',e.nombre_entidad) order by e.nombre_entidad) from public.entidad e where e.ruc=perfil.entidad or perfil.gestion_entidades),
 'filas',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'nombre',t.tipo_procedimiento,'abr',t.tipo_procedimiento_abr,'correlativo',t.nroproceso) order by t.id) from public.tipo_procedimientos t where t.ruc=entidad),'[]'::jsonb));
end $$;
revoke all on function public.gestionar_tipos_procedimiento(text,text,text,integer,text,text,text,text,text,integer) from public;
grant execute on function public.gestionar_tipos_procedimiento(text,text,text,integer,text,text,text,text,text,integer) to anon,authenticated;
