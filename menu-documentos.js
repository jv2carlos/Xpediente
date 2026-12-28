(() => {
  const el = id => document.getElementById(id);
  const botones = [...document.querySelectorAll('[data-opcion]')];
  const token = sessionStorage.getItem('xped-perfil');
  const db = conectarSupabase();
  const etiquetas = {todos:'Todos los objetos', no_bienes:'Solo objetos diferentes a bienes', bienes:'Solo bienes'};
  const bloquear = () => botones.forEach(b => b.disabled = true);
  const volver = () => {sessionStorage.removeItem('xped-perfil'); location.replace('./index.html');};
  async function cargar() {
    bloquear();
    el('reintentar').hidden = true;
    if (!token) {volver(); return;}
    if (!db) {el('estado').textContent='No se pudo conectar. Recarga la página.'; return;}
    el('estado').textContent='Verificando acceso…';
    try {
      const {data,error} = await db.rpc('menu_documentos',{token});
      if (error) throw error;
      if (!data) {volver(); return;}
      el('identidad').textContent=[data.nombre,data.entidad,data.tipo].filter(Boolean).join(' · ');
      el('identidad').hidden=false;
      el('alcance').textContent=etiquetas[data.alcance] || '';
      el('alcance').hidden=false;
      botones.forEach(b => {b.disabled=!data.opciones.includes(b.dataset.opcion); b.title=b.disabled?'Sin acceso a esta opción':'';});
      el('estado').textContent='';
    } catch {
      el('estado').textContent='No se pudo verificar el acceso. Intenta nuevamente.';
      el('reintentar').hidden=false;
    }
  }
  botones.forEach(b => b.addEventListener('click', async () => {
    if (b.disabled) return;
    try {
      const {data,error} = await db.rpc('autorizar_opcion_documentos',{token,opcion:b.dataset.opcion});
      if (error) throw error;
      if (!data) {await cargar(); return;}
      if(b.dataset.opcion==='expedientes'){location.href='./expedientes-contratacion.html';return;}
      if(b.dataset.opcion==='areas'){location.href='./expedientes-contratacion.html?vista=areas';return;}
      if(b.dataset.opcion==='cotizaciones'){location.href='./expedientes-ctz.html';return;}
      el('detalle-titulo').textContent=b.textContent;
      el('detalle').showModal();
    } catch {el('estado').textContent='No se pudo verificar el acceso a esta opción.';}
  }));
  el('reintentar').onclick=cargar;
  el('salir').onclick=async () => {
    if (token && db) {
      try {
        const {error}=await db.rpc('cerrar_sesion_directorio',{token});
        if (error) throw error;
      } catch {el('estado').textContent='No se pudo cerrar la sesión. Intenta nuevamente.'; return;}
    }
    volver();
  };
  window.addEventListener('pageshow',e=>{if(e.persisted) cargar();});
  cargar();
})();
