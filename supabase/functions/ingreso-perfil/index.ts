const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'apikey, authorization, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const responder = (data: object, status: number) => Response.json(data, { status, headers });
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, {headers});
  if (req.method !== 'POST') return responder({}, 405);
  const invalido = () => responder({error:'Credenciales inválidas'}, 401);
  try {
    const {entidad, perfil, clave} = await req.json();
    if (!/^\d{11}$/.test(entidad) || !Number.isSafeInteger(perfil) || typeof clave !== 'string' || !clave || clave.length > 4096) return invalido();
    const url = Deno.env.get('SUPABASE_URL');
    const privada = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const cuenta = await fetch(url + '/rest/v1/rpc/cuenta_para_ingreso', {
      method:'POST', headers:{apikey:privada, Authorization:'Bearer ' + privada, 'Content-Type':'application/json'},
      body: JSON.stringify({entidad,perfil})
    });
    if (!cuenta.ok) return responder({error:'Servicio no disponible'},503);
    const [usuario] = await cuenta.json();
    if (!usuario) return invalido();
    const auth = await fetch(url + '/auth/v1/token?grant_type=password', {
      method:'POST', headers:{apikey:Deno.env.get('SUPABASE_ANON_KEY')!, 'Content-Type':'application/json'},
      body:JSON.stringify({email:usuario.correo,password:clave})
    });
    if (!auth.ok) return auth.status === 429 ? responder({error:'Demasiados intentos'},429) : invalido();
    const sesion = await auth.json();
    if (sesion.user?.id !== usuario.uid) return invalido();
    return responder({access_token:sesion.access_token, refresh_token:sesion.refresh_token},200);
  } catch {
    return responder({error:'Solicitud no disponible'},400);
  }
});