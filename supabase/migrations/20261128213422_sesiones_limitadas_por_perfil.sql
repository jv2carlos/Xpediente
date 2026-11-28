create schema if not exists xped_acceso;
revoke all on schema xped_acceso from public, anon, authenticated;
create table xped_acceso.claves (
 perfil bigint primary key references public.usuarios(id) on delete cascade,
 resumen text not null, fallos int not null default 0, ventana timestamptz
);
create table xped_acceso.sesiones (
 huella bytea primary key, perfil bigint not null references public.usuarios(id) on delete cascade,
 entidad text not null, vence timestamptz not null
);
create index on xped_acceso.sesiones(perfil);
create function public.abrir_sesion_directorio(entidad text,perfil bigint,clave text)
returns text language plpgsql security definer set search_path='' as $$
declare c xped_acceso.claves%rowtype; token text;
begin
 if clave is null or octet_length(clave) not between 1 and 72 then return null; end if;
 select k.* into c from xped_acceso.claves k join public.usuarios u on u.id=k.perfil
 where k.perfil=$2 and u.ruc=$1 for update of k;
 if not found then return null; end if;
 if c.ventana is null or c.ventana <= now()-interval '15 minutes' then c.fallos:=0; c.ventana:=now(); end if;
 if c.fallos >=5 then return null; end if;
 if extensions.crypt(clave,c.resumen) <> c.resumen then
 update xped_acceso.claves k set fallos=c.fallos+1, ventana=c.ventana where k.perfil=$2; return null;
 end if;
 update xped_acceso.claves k set fallos=0,ventana=null where k.perfil=$2;
 token:=encode(extensions.gen_random_bytes(32),'hex');
 delete from xped_acceso.sesiones where vence<=now();
 insert into xped_acceso.sesiones values(extensions.digest(token,'sha256'),$2,$1,now()+interval '4 hours');
 return token;
end $$;
create function public.consultar_sesion_directorio(token text)
returns table(perfil bigint,entidad text,nombre text,gestion_usuarios boolean,gestion_entidades boolean)
language sql stable security definer set search_path='' as $$
 select u.id::bigint,u.ruc::text,u.nombre_usuario::text,
 coalesce(a.raw_app_meta_data->'admin_usuarios'='true'::jsonb,false),
 coalesce(a.raw_app_meta_data->'admin_entidades'='true'::jsonb,false)
 from xped_acceso.sesiones s join public.usuarios u on u.id=s.perfil and u.ruc=s.entidad
 left join auth.users a on a.id=u.cuenta_auth_id
 where s.huella=extensions.digest(token,'sha256') and s.vence>now()
$$;
create function public.cerrar_sesion_directorio(token text) returns void language sql security definer set search_path='' as $$
 delete from xped_acceso.sesiones where huella=extensions.digest(token,'sha256')
$$;
create function public.asignar_clave_directorio(perfil bigint,clave text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from auth.users a join public.usuarios u on u.id=$1
 where a.id=auth.uid() and not coalesce(a.is_anonymous,false)
 and a.raw_app_meta_data->'admin_usuarios'='true'::jsonb and (a.raw_app_meta_data->'entidades_ruc') ? u.ruc::text)
 then raise insufficient_privilege; end if;
 if clave is null or octet_length(clave) not between 1 and 72 then raise exception 'Clave fuera de rango'; end if;
 insert into xped_acceso.claves as k(perfil,resumen) values ($1,extensions.crypt($2,extensions.gen_salt('bf',10)))
 on conflict on constraint claves_pkey do update set resumen=excluded.resumen,fallos=0,ventana=null;
 delete from xped_acceso.sesiones s where s.perfil=$1;
end $$;
revoke all on function public.abrir_sesion_directorio(text,bigint,text),public.consultar_sesion_directorio(text),public.cerrar_sesion_directorio(text),public.asignar_clave_directorio(bigint,text) from public,anon,authenticated;
grant execute on function public.abrir_sesion_directorio(text,bigint,text),public.consultar_sesion_directorio(text),public.cerrar_sesion_directorio(text) to anon,authenticated;
grant execute on function public.asignar_clave_directorio(bigint,text) to authenticated;