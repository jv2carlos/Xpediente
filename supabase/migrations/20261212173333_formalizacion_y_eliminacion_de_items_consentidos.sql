create function public.formalizacion_consentido(consentido date)
returns date language plpgsql immutable strict security invoker set search_path='' as $$
declare
  dia date := consentido;
  contados integer := 0;
  anio integer; siglo integer; ciclo integer; correccion integer;
  epacta integer; ajuste integer; base integer; pascua date;
begin
  while contados < 10 loop
    dia := dia + 1;
    if anio is distinct from extract(year from dia)::integer then
      -- Cómputo gregoriano del Domingo de Pascua para los dos feriados móviles.
      anio := extract(year from dia)::integer;
      siglo := anio / 100;
      ciclo := anio % 19;
      correccion := (siglo - (siglo + 8) / 25 + 1) / 3;
      epacta := (19*ciclo + siglo - siglo/4 - correccion + 15) % 30;
      ajuste := (32 + 2*(siglo%4) + 2*((anio%100)/4) - epacta - anio%4) % 7;
      base := epacta + ajuste - 7*((ciclo + 11*epacta + 22*ajuste)/451) + 114;
      pascua := make_date(anio,base/31,base%31+1);
    end if;
    if extract(isodow from dia) <= 5 and dia not in (pascua-3,pascua-2)
      and to_char(dia,'MM-DD') not in ('01-01','05-01','06-07','06-29','07-23','07-28','07-29','08-06','08-30','10-08','11-01','12-08','12-09','12-25') then
      contados := contados+1;
    end if;
  end loop;
  return dia;
end $$;
revoke all on function public.formalizacion_consentido(date) from public;
grant execute on function public.formalizacion_consentido(date) to anon,authenticated;

CREATE OR REPLACE FUNCTION public.consentidos_bp(token text, registro integer, ficha jsonb DEFAULT NULL::jsonb, item_anterior text DEFAULT NULL::text, revision text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  p record;
  nuevo public."Consentidos_BP"%rowtype;
begin
  select * into strict p from public.consultar_sesion_directorio(token);
  perform 1 from public.datos d
    join public.usuarios u on u.id = p.perfil
    join public.entidad e on e.ruc = p.entidad
    where d.id = registro and d.creador_id = p.perfil and d.entidad_ruc = p.entidad
      and upper(trim(d.ini)) = upper(trim(u.iniciales))
      and upper(trim(d.sigla)) = upper(trim(e.siglas))
    for update of d;
  if not found then raise insufficient_privilege; end if;

  if ficha = '{"accion":"eliminar"}'::jsonb then
    delete from public."Consentidos_BP" c where c.id_expediente=registro
      and c.item=item_anterior and c.xmin::text=revision;
    if not found then raise serialization_failure; end if;
  elsif ficha is not null then
    nuevo.id_expediente := registro;
    nuevo.item := trim(ficha->>'numeroItem');
    nuevo.ruc_destinatario := nullif(trim(ficha->>'ruc'), '');
    nuevo.razon_social := upper(nullif(trim(ficha->>'razon'), ''));
    if nuevo.ruc_destinatario is not null and nuevo.ruc_destinatario !~ '^[0-9]{11}$' then raise invalid_parameter_value; end if;
    if nullif(ficha->>'monto','') !~ '^[0-9]+([.][0-9]{1,2})?$' then raise invalid_parameter_value; end if;
    nuevo.monto_adjudicado_s := nullif(ficha->>'monto','')::numeric;
    nuevo.fecha_adjudicado := nullif(ficha->>'adjudicado','')::date;
    nuevo.fecha_consentido := nullif(ficha->>'consentido','')::date;
    nuevo.fecha_probable_formalizacion := public.formalizacion_consentido(nuevo.fecha_consentido);

    if item_anterior is null then
      insert into public."Consentidos_BP" select nuevo.*;
    else
      update public."Consentidos_BP" c set
        item = nuevo.item, ruc_destinatario = nuevo.ruc_destinatario,
        razon_social = nuevo.razon_social, monto_adjudicado_s = nuevo.monto_adjudicado_s,
        fecha_adjudicado = nuevo.fecha_adjudicado, fecha_consentido = nuevo.fecha_consentido,
        fecha_probable_formalizacion = nuevo.fecha_probable_formalizacion
      where c.id_expediente = registro and c.item = item_anterior and c.xmin::text = revision;
      if not found then raise serialization_failure; end if;
    end if;
  end if;

  return coalesce((select jsonb_agg(jsonb_build_object(
    'numeroItem', c.item, 'ruc', coalesce(c.ruc_destinatario,''),
    'razon', coalesce(c.razon_social,''), 'monto', c.monto_adjudicado_s::text,
    'adjudicado', coalesce(c.fecha_adjudicado::text,''),
    'consentido', coalesce(c.fecha_consentido::text,''),
    'formalizacion', coalesce(public.formalizacion_consentido(c.fecha_consentido)::text,''),
    'revision', c.xmin::text) order by c.item)
    from public."Consentidos_BP" c where c.id_expediente = registro), '[]'::jsonb);
end;
$function$
;
