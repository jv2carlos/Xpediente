function conectarSupabase() {
  const cliente = window.supabase?.createClient(
    'https://nctnqitbjxbxlufcltzn.supabase.co',
    'sb_publishable_vXaf87WuzVPemRbwltMgBQ_SAo6Dv30'
  );
  if (window === window.top) vigilarInactividad(cliente);
  return cliente;
}

function administraEntidades(usuario) {
  return usuario?.is_anonymous !== true && usuario?.app_metadata?.admin_entidades === true;
}

function administraUsuarios(usuario) {
  return usuario?.is_anonymous !== true && usuario?.app_metadata?.admin_usuarios === true;
}

// Solo la ventana principal administra el reloj de sus formularios y vistas previas.
function vigilarInactividad(cliente) {
  const limite = 30 * 60 * 1000;
  const token = sessionStorage.getItem('xped-perfil');
  const gestion = /\/(usuarios|entidades|claves-asignadas)\.html$/.test(location.pathname);
  if (!token && !gestion) return;

  const clave = 'xped-ultima-actividad';
  let ultima = Number(sessionStorage.getItem(clave)) || Date.now();
  if (!sessionStorage.getItem(clave)) sessionStorage.setItem(clave, String(ultima));
  let reloj, pendiente, enviado = 0, cerrado = false;
  const documentos = new WeakSet();

  function salir() {
    if (cerrado) return;
    cerrado = true;
    clearTimeout(reloj);
    clearTimeout(pendiente);
    document.documentElement.hidden = true;
    if (sessionStorage.getItem('xped-perfil') === token) {
      sessionStorage.removeItem('xped-perfil');
      sessionStorage.removeItem(clave);
    }
    if (token && cliente) {
      void Promise.resolve(cliente.rpc('cerrar_sesion_directorio',{token})).catch(()=>{});
    }
    const volver = () => location.replace('./index.html');
    if (gestion && cliente) {
      setTimeout(volver, 1500);
      cliente.auth.signOut({scope:'local'}).then(volver,volver);
    } else volver();
  }

  function comprobar() {
    if (cerrado) return;
    clearTimeout(reloj);
    const resta = ultima + limite - Date.now();
    if (resta <= 0) return salir();
    reloj = setTimeout(comprobar, resta);
  }

  async function sincronizar(lectura = false) {
    if (!token || !cliente || cerrado) return;
    const marca = ultima;
    if (!lectura) { enviado = Date.now(); pendiente = null; }
    try {
      const {data,error} = await cliente.rpc('actividad_directorio', {
        token, demora_ms: lectura ? null : Math.max(0, Date.now()-marca)
      });
      if (cerrado || error || data == null) return;
      if (data <= 0) return salir();
      if (lectura && marca === ultima) {
        ultima = Math.min(ultima, Date.now() + data - limite);
        comprobar();
      }
    } catch { /* El reloj local sigue corriendo sin conexión. */ }
  }

  function actividad(evento) {
    if (cerrado || !evento.isTrusted) return;
    const ahora = Date.now();
    if (ahora >= ultima + limite) return salir();
    ultima = ahora;
    sessionStorage.setItem(clave, String(ahora));
    // El temporizador comprueba la última acción antes de cerrar.
    if (!token) return;
    clearTimeout(pendiente);
    if (ahora - enviado >= 30000) void sincronizar();
    else pendiente = setTimeout(() => sincronizar(), enviado + 30000 - ahora);
  }

  function observar(doc) {
    if (!doc || documentos.has(doc)) return;
    documentos.add(doc);
    for (const tipo of ['pointerdown','pointermove','keydown','input','wheel','touchstart','touchmove']) {
      doc.addEventListener(tipo,actividad,{capture:true,passive:true});
    }
    doc.addEventListener('load', e => {
      if (e.target.tagName === 'IFRAME') observar(e.target.contentDocument);
    },true);
    for (const marco of doc.querySelectorAll('iframe')) observar(marco.contentDocument);
  }

  observar(document);
  document.addEventListener('visibilitychange', comprobar);
  window.addEventListener('focus', comprobar);
  window.addEventListener('pageshow', evento => {
    if (!evento.persisted) return;
    if (sessionStorage.getItem('xped-perfil') !== token || cerrado) return location.replace('./index.html');
    ultima = Number(sessionStorage.getItem(clave)) || ultima;
    comprobar();
    void sincronizar(true);
  });
  window.addEventListener('pagehide', () => {
    if (pendiente && sessionStorage.getItem('xped-perfil') === token) {
      clearTimeout(pendiente);
      void sincronizar();
    }
  });
  comprobar();
  void sincronizar(true);
}
