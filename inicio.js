(() => {
  const token=sessionStorage.getItem('xped-perfil');
  const estado=document.getElementById('inicio-estado');
  const db=conectarSupabase();
  const salir=()=>location.replace('./index.html');
  const acceso = document.getElementById('acceso-modal');
  const marco = acceso.querySelector('iframe');
  document.querySelectorAll('nav a').forEach(enlace => {
    enlace.onclick = evento => {
      if (evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey) return;
      evento.preventDefault();
      marco.src = enlace.href;
      acceso.showModal();
    };
  });
  acceso.onclose = () => {
    if (acceso.open) return;
    marco.removeAttribute('src');
    acceso.classList.remove('segmentacion');
    acceso.setAttribute('aria-label','Bienvenido');
    marco.title = 'Bienvenida y acceso de usuarios';
  };
  window.addEventListener('pagehide', () => acceso.close());
  document.getElementById('inicio-salir').onclick=async()=>{
    try { if(token && db) await db.rpc('cerrar_sesion_directorio',{token}); }
    finally {sessionStorage.removeItem('xped-perfil');salir();}
  };
  if(!token || !db) {estado.hidden=true;return;}
  document.getElementById('inicio-acceso').hidden=true;
  document.getElementById('inicio-salir').hidden=false;
  db.rpc(location.hash === '#documentos' ? 'identidad_documentos' : 'panel_procedimientos',{token}).then(({data,error})=>{
    if(error || !data) {sessionStorage.removeItem('xped-perfil');location.replace('./index.html');return;}
    document.getElementById('inicio-usuario').textContent=[data.nombre,data.iniciales,data.entidad].filter(Boolean).join(' · ');
    if (location.hash === '#segmentacion') {
      history.replaceState(null, '', location.pathname + location.search);
      acceso.classList.add('segmentacion');
      acceso.setAttribute('aria-label','Segmentación');
      marco.title = 'Matriz de segmentación de bienes y servicios';
      marco.src = './segmentacion.html?v=' + Date.now();
      acceso.showModal();
    }
    if (location.hash === '#documentos') {
      document.getElementById('fases').hidden = true;
      document.getElementById('documentos').hidden = false;
    }
    estado.hidden=true;
  }).catch(()=>{estado.textContent='No se pudo verificar la sesión. Recarga la página.';});
})();
