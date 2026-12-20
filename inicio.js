(() => {
  const token=sessionStorage.getItem('xped-perfil');
  const estado=document.getElementById('inicio-estado');
  const db=conectarSupabase();
  const salir=()=>location.replace('./index.html');
  document.querySelectorAll('[data-panel]').forEach(b=>b.onclick=()=>{
    for(const id of ['fases','documentos','segmentacion']) document.getElementById(id).hidden=id!==b.dataset.panel;
    document.querySelectorAll('[data-panel]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
  });
  document.getElementById('inicio-salir').onclick=async()=>{
    try { if(token && db) await db.rpc('cerrar_sesion_directorio',{token}); }
    finally {sessionStorage.removeItem('xped-perfil');salir();}
  };
  if(!token || !db) {estado.hidden=true;return;}
  document.getElementById('inicio-acceso').hidden=true;
  document.getElementById('inicio-salir').hidden=false;
  db.rpc('panel_procedimientos',{token}).then(({data,error})=>{
    if(error || !data) {sessionStorage.removeItem('xped-perfil');location.replace('./index.html');return;}
    document.getElementById('inicio-usuario').textContent=[data.nombre,data.iniciales,data.entidad].filter(Boolean).join(' · ');
    estado.hidden=true;
  }).catch(()=>{estado.textContent='No se pudo verificar la sesión. Recarga la página.';});
})();