const cors = {
  'Access-Control-Allow-Origin':'*',
  'Access-Control-Allow-Headers':'apikey, authorization, content-type, x-client-info',
  'Access-Control-Allow-Methods':'POST, OPTIONS',
  'Cache-Control':'no-store'
};
const respuesta = (status: number, mensaje: string) => Response.json({mensaje}, {status,headers:cors});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null,{headers:cors});
  if (req.method !== 'POST') return respuesta(405,'Método no permitido.');
  const token = req.headers.get('Authorization');
  if (!token?.startsWith('Bearer ')) return respuesta(401,'Inicie sesión.');
  const url = Deno.env.get('SUPABASE_URL')!;
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
  const privada = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const adminHeaders = {apikey:privada,Authorization:'Bearer ' + privada,'Content-Type':'application/json'};
  try {
    const sesion = await fetch(url+'/auth/v1/user',{headers:{apikey:anon,Authorization:token}});
    if (!sesion.ok) return respuesta(401,'Inicie sesión de nuevo.');
    const admin = await sesion.json();
    if (admin.is_anonymous || admin.app_metadata?.admin_usuarios !== true) return respuesta(403,'Permiso de usuarios requerido.');
    const {perfil,clave} = await req.json();
    if (!Number.isSafeInteger(perfil) || perfil < 1 || typeof clave !== 'string' || clave.length < 8 || new TextEncoder().encode(clave).length > 72) {
      return respuesta(400,'Use una contraseña de al menos 8 caracteres y hasta 72 bytes.');
    }
    const perfiles = await fetch(url+'/rest/v1/usuarios?select=id,ruc,cuenta_auth_id&id=eq.'+perfil,{headers:adminHeaders});
    if (!perfiles.ok) return respuesta(503,'No se pudo verificar el perfil.');
    const [persona] = await perfiles.json();
    if (!persona || !Array.isArray(admin.app_metadata.entidades_ruc) || !admin.app_metadata.entidades_ruc.includes(persona.ruc)) {
      return respuesta(403,'La entidad del perfil no está asignada a su cuenta.');
    }
    const endpoint = url+'/auth/v1/admin/users';
    let destino = endpoint;
    let metodo = 'POST';
    let cuerpo: Record<string,unknown> = {password:clave};
    if (persona.cuenta_auth_id) {
      destino += '/' + persona.cuenta_auth_id;
      const previa = await fetch(destino,{headers:adminHeaders});
      if (!previa.ok) return respuesta(503,'No se pudo verificar la cuenta vinculada.');
      const cuenta = await previa.json();
      const meta = cuenta.app_metadata;
      if (meta?.perfil_gestionado !== perfil || meta.admin_usuarios || meta.admin_entidades) {
        return respuesta(403,'Esta cuenta administra su contraseña directamente en Supabase Auth.');
      }
      metodo = 'PUT';
    } else {
      cuerpo = {...cuerpo, email:crypto.randomUUID()+'@usuarios.xped-x.invalid', email_confirm:true,
        app_metadata:{perfil_gestionado:perfil,entidades_ruc:[persona.ruc]}};
    }
    const guardado = await fetch(destino,{method:metodo,headers:adminHeaders,body:JSON.stringify(cuerpo)});
    if (!guardado.ok) return respuesta(guardado.status === 422 ? 422 : 409,'Supabase no aceptó la clave o el perfil cambió. Actualice e inténtelo de nuevo.');
    return respuesta(200,'Contraseña asignada.');
  } catch {
    return respuesta(503,'No se pudo completar la asignación.');
  }
});