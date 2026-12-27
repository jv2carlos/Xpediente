create or replace function public.guardar_cuadro_cotizacion(token text,expediente_id bigint,datos jsonb)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare c record; e public."Expedientes"%rowtype; prov jsonb; a jsonb; d record; oferta bigint; n integer;
  indice integer; precio text; hoy date:=(now() at time zone 'America/Lima')::date;
begin
  select * into c from xped_acceso.contexto_cotizacion(token,expediente_id);
  select * into e from public."Expedientes" x where x."Id"=expediente_id for update;
  if e."CTZ" is null then raise exception 'Primero guarde la cotización'; end if;
  if exists(select 1 from public."ExpedienteBuenaPro" b where b."RucEntidad"=c.entidad and b."EXP"=e."EXP") then
    raise exception 'El expediente tiene buena pro registrada. No se puede modificar el cuadro'; end if;
  a:=coalesce(datos->'proveedores','[]'::jsonb);
  if jsonb_typeof(a)<>'array' or jsonb_array_length(a)>100 then raise exception 'Proveedores inválidos'; end if;
  if exists(select 1 from jsonb_array_elements(a) p where coalesce(p->>'ruc','') !~ '^[0-9]{11}$'
    or nullif(btrim(p->>'razon'),'') is null or jsonb_typeof(coalesce(p->'precios','[]'::jsonb))<>'array')
    or (select count(*) from jsonb_array_elements(a))<>(select count(distinct p->>'ruc') from jsonb_array_elements(a) p) then
    raise exception 'Ingrese proveedores únicos con RUC y razón social válidos'; end if;
  if exists(select 1 from jsonb_array_elements(a) p cross join lateral jsonb_array_elements(coalesce(p->'precios','[]'::jsonb)) v
    where v<>'null'::jsonb and (v#>>'{}') !~ '^[0-9]{1,12}(\.[0-9]{1,4})?$') then
    raise exception 'Precios inválidos'; end if;
  n:=e."CUADRO_C";
  if n is null then
    n:=xped_acceso.siguiente_numero_cotizacion(c.entidad,c.usuario,'CC');
    update public."Expedientes" x set "CUADRO_C"=n,"FECHA_CC"=hoy,"ActualizadoEn"=now() where x."Id"=expediente_id;
  end if;
  delete from public."ExpedienteOfertasCTZ1" l where l."RucEntidad"=c.entidad and l."EXP"=e."EXP" and l."CTZ"=e."CTZ";
  delete from public."ExpedienteOfertasCTZ2" o where o."RucEntidad"=c.entidad and o."EXP"=e."EXP" and o."CTZ"=e."CTZ";
  for prov in select value from jsonb_array_elements(a) loop
    insert into public."ExpedienteOfertasCTZ2" ("RucEntidad","UsuarioId","EXP","CTZ","RUC","RAZON_SOCIAL","PLAZO","GARANTIA","TELEFONO","DIRECCION","OBSERVACION","USER")
      values(c.entidad,c.usuario,e."EXP",e."CTZ",prov->>'ruc',upper(btrim(prov->>'razon')),prov->>'plazo',prov->>'garantia',prov->>'telefono',prov->>'direccion',prov->>'observacion',c.iniciales)
      returning "Id" into oferta;
    indice:=0;
    for d in select x.* from public."ExpedienteDetalle" x where x."RucEntidad"=c.entidad and x."EXP"=e."EXP" order by x."ITEM" loop
      precio:=prov->'precios'->>indice;
      if precio is not null then
        insert into public."ExpedienteOfertasCTZ1" ("RucEntidad","UsuarioId","EXP","DetalleId","OfertaId","CTZ","RUC","ITEM","DETALLE","UNIDADMEDIDA","CANTIDAD","PRECIO_UNITARIO","USER")
        values(c.entidad,c.usuario,e."EXP",d."Id",oferta,e."CTZ",prov->>'ruc',d."ITEM",d."DETALLE",d."UNIDADMEDIDA",d."CANTIDAD",precio::numeric,c.iniciales);
      end if;
      indice:=indice+1;
    end loop;
  end loop;
  return public.obtener_cuadro_cotizacion(token,expediente_id);
end $f$;
