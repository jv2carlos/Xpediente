-- Restaura únicamente datos JSON de la aplicación. Nunca ejecuta SQL del archivo.
create function public.restaurar_xped(datos jsonb, sello text, revision text, confirmacion text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  tablas constant text[] := array[
    'public.entidad','public.usuarios','public.usuario_entidad','public.tipo_procedimientos',
    'public."ModalidadPago"','public."Segmentacion"','public.f_financ','public.objeto_conv',
    'public.dependencias','public.nomenclatura','public.datos','public."Certificaciones"',
    'public."Consentidos_BP"','public."SegmentacionesPAC"','xped_acceso.convocatorias',
    'xped_acceso.programacion_pac','xped_acceso.plantilla_tipos_procedimiento',
    'xped_acceso.certificaciones','xped_acceso.evaluadores_expediente','xped_acceso.evaluador_catalogo_usado'];

  tabla text; origen jsonb; actual jsonb; resultado jsonb; secuencia text;
  mayor bigint; ultimo bigint; i int; faltan boolean;
begin
  -- La misma comprobación de propietario y sesión temporal que en Herramientas.
  perform public.herramientas_xped('resumen');
  if confirmacion is distinct from 'RESTAURAR' then raise exception 'CONFIRMACION_REQUERIDA'; end if;
  if jsonb_typeof(datos) is distinct from 'object' or
     encode(extensions.digest(datos::text,'sha256'),'hex') is distinct from sello or
     not (datos ?& tablas) or datos - tablas <> '{}'::jsonb then
    raise exception 'RESPALDO_INVALIDO';
  end if;
  perform set_config('lock_timeout','4s',true);
  execute 'lock table '||array_to_string(tablas,',')||',xped_acceso.claves,xped_acceso.sesiones in access exclusive mode';
  if public.herramientas_xped('resumen')->>'revision' is distinct from revision then raise exception 'DATOS_CAMBIARON'; end if;
  if exists(select from xped_acceso.sesiones) or exists(select from xped_acceso.claves) then
    raise exception 'DESTINO_OCUPADO';
  end if;
  foreach tabla in array tablas loop
    origen:=(datos->>tabla)::jsonb;
    if jsonb_typeof(origen) is distinct from 'array' then raise exception 'RESPALDO_INVALIDO'; end if;
    execute format('select coalesce(jsonb_agg(to_jsonb(t)),''[]''::jsonb) from %s t',tabla) into actual;
    if tabla in ('public.entidad','public.tipo_procedimientos','public."ModalidadPago"','public."Segmentacion"',
        'public.f_financ','public.objeto_conv','xped_acceso.convocatorias','xped_acceso.programacion_pac',
        'xped_acceso.plantilla_tipos_procedimiento') then
      -- Solo permitir filas conservadas que coincidan con la copia, excepto el contador reiniciado.
      if tabla='public.tipo_procedimientos' then
        if exists(select from jsonb_array_elements(actual) a where (a->>'nroproceso')::int<>0) then
          raise exception 'DESTINO_OCUPADO';
        end if;
        select exists(select a-'nroproceso' from jsonb_array_elements(actual) a
                      except select b-'nroproceso' from jsonb_array_elements(origen) b) into faltan;
      else
        select exists(select a from jsonb_array_elements(actual) a
                      except select b from jsonb_array_elements(origen) b) into faltan;
      end if;
      if faltan then raise exception 'CATALOGOS_DISTINTOS'; end if;
    elsif actual <> '[]'::jsonb then raise exception 'DESTINO_OCUPADO';
    end if;
  end loop;
  -- Evitar altas automáticas duplicadas. Mantener las restricciones y claves foráneas activas.
  if exists(select from pg_trigger where not tgisinternal and tgenabled<>'O'
    and tgrelid in (select x::regclass from unnest(tablas) x)) then raise exception 'ESQUEMA_DISTINTO'; end if;
  for i in reverse cardinality(tablas)..1 loop
    tabla:=tablas[i];
    execute format('alter table %s disable trigger user',tabla);
    execute format('delete from %s',tabla);
  end loop;
  foreach tabla in array tablas loop
    execute format('insert into %s overriding system value select * from jsonb_populate_recordset(null::%s,$1)',tabla,tabla)
      using (datos->>tabla)::jsonb;
    execute format('alter table %s enable trigger user',tabla);
    if exists(select from pg_attribute where attrelid=tabla::regclass and attname='id' and not attisdropped) then
      secuencia:=pg_get_serial_sequence(tabla,'id');
      if secuencia is not null then
        execute format('select max(id) from %s',tabla) into mayor;
        execute format('select last_value from %s',secuencia) into ultimo;
        if mayor>=ultimo then execute format('alter sequence %s restart with %s',secuencia,mayor+1); end if;
      end if;
    end if;
  end loop;
  resultado:=public.herramientas_xped('resumen');
  if resultado->>'revision' is distinct from sello then raise exception 'ESQUEMA_DISTINTO'; end if;
  return resultado;
end $$;
revoke all on function public.restaurar_xped(jsonb,text,text,text) from public,anon;
grant execute on function public.restaurar_xped(jsonb,text,text,text) to authenticated;
notify pgrst, 'reload schema';
