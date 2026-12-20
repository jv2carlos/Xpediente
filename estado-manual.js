(() => {
  const grupo=document.querySelector('.estado-seleccion');
  const original=grupo.querySelector('[name=etapa_seleccion]');
  const fecha=grupo.querySelector('[name=fecha_estado]');
  const selector=document.createElement('select');
  selector.setAttribute('aria-label','Nuevo estado del procedimiento');
  selector.hidden=true;
  for(const estado of ['CONSULTAS Y OBSERVACIONES','INTEGRACION','OFERTAS','BUENA PRO','CONSENTIR']) selector.add(new Option(estado,estado));
  original.parentElement.append(selector);
  const guardar=document.createElement('button');
  guardar.type='button'; guardar.textContent='💾'; guardar.title='Guardar estado'; guardar.setAttribute('aria-label','Guardar estado');
  guardar.disabled=true; grupo.append(guardar);
  let editando=false, registro=null;
  function cerrar() {
    editando=false; registro=null; selector.hidden=true; original.hidden=false;
    fecha.readOnly=true; guardar.disabled=true;
  }
  const mostrarOriginal=mostrar;
  mostrar=function(r) { cerrar(); return mostrarOriginal(r); };
  grupo.title='Doble clic para editar el estado y la fecha';
  grupo.addEventListener('dblclick',()=>{
    if(editando || ocupado || modo!=='consulta' || !actual) return;
    registro={id:actual.id,version:actual.version_ficha};
    editando=true; original.hidden=true; selector.hidden=false;
    if([...selector.options].some(o=>o.value===original.value)) selector.value=original.value;
    fecha.readOnly=false; guardar.disabled=false; selector.focus();
  });
  grupo.addEventListener('keydown',e=>{
    if(e.key==='Escape' && editando) {e.preventDefault(); mostrar(actual);}
  });
  guardar.onclick=async()=>{
    if(!editando || !registro || !fecha.reportValidity() || !fecha.value) return;
    if(!await preguntarRegistro('¿Está seguro de guardar el estado y la fecha?')) return;
    const destino=registro;
    if(!destino || actual?.id!==destino.id || modo!=='consulta') return;
    guardar.disabled=true;
    try {
      const {error}=await db.rpc('actualizar_estado_manual',{token,registro:destino.id,estado:selector.value,fecha:fecha.value,version_leida:destino.version});
      if(error) throw error;
      cerrar(); await cargar(destino.id);
      $('estado').textContent='Estado y fecha guardados.';
    } catch {
      $('estado').textContent='No se pudo guardar. Recargue el expediente si cambió.';
      guardar.disabled=false;
    }
  };
})();
