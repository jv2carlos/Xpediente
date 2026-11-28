function conectarSupabase() {
  return window.supabase?.createClient(
    'https://nctnqitbjxbxlufcltzn.supabase.co',
    'sb_publishable_vXaf87WuzVPemRbwltMgBQ_SAo6Dv30'
  );
}

function administraEntidades(usuario) {
  return usuario?.is_anonymous !== true && usuario?.app_metadata?.admin_entidades === true;
}

function administraUsuarios(usuario) {
  return usuario?.is_anonymous !== true && usuario?.app_metadata?.admin_usuarios === true;
}
