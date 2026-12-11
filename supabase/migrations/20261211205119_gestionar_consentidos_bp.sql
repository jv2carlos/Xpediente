create function public.consentidos_bp(token text, registro integer, ficha jsonb default null,
  item_anterior text default null, revision text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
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

  if ficha is not null then
    nuevo.id_expediente := registro;
    nuevo.item := trim(ficha->>'numeroItem');
    nuevo.ruc_destinatario := nullif(trim(ficha->>'ruc'), '');
    nuevo.razon_social := nullif(trim(ficha->>'razon'), '');
    nuevo.monto_adjudicado_s := nullif(ficha->>'monto','')::numeric;
    nuevo.fecha_adjudicado := nullif(ficha->>'adjudicado','')::date;
    nuevo.fecha_consentido := nullif(ficha->>'consentido','')::date;
    nuevo.fecha_probable_formalizacion := nullif(ficha->>'formalizacion','')::date;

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
    'formalizacion', coalesce(c.fecha_probable_formalizacion::text,''),
    'revision', c.xmin::text) order by c.item)
    from public."Consentidos_BP" c where c.id_expediente = registro), '[]'::jsonb);
end;
$$;

revoke all on function public.consentidos_bp(text,integer,jsonb,text,text) from public;
grant execute on function public.consentidos_bp(text,integer,jsonb,text,text) to anon, authenticated;
