(() => {
  const dialog = $('evaluadores'), auxiliar = $('ev-aux'), aviso = $('ev-aviso');
  const formularios = {propuesta: $('ev-propuesta'), comite: $('ev-comite')};
  const roles = ['Presidente titular','Presidente suplente','Primer miembro','Suplente 1','Segundo miembro','Suplente 2'];
  let id, guardados = {}, edicion = null, ocupado = false, listo = false;

  function controles() {
    $('ev-modo').textContent = ocupado ? 'Procesando…' : edicion ? 'Edición' : 'Solo lectura';
    $('ev-cerrar').disabled = ocupado;
    for (const [clave,form] of Object.entries(formularios)) {
      const activo = edicion === clave, existe = !!guardados[clave];
      for (const campo of form.querySelectorAll('input')) campo.readOnly = !activo || ocupado;
      const permite = selector => form.querySelector(selector);
      permite('[data-new]').textContent = activo && !existe ? 'Guardar' : 'Nuevo';
      permite('[data-edit]').textContent = activo && existe ? 'Actualizar' : 'Editar';
      permite('[data-new]').disabled = !listo || ocupado || existe || (!!edicion && !activo);
      permite('[data-edit]').disabled = !listo || ocupado || !existe || (!!edicion && !activo);
      permite('[data-cancel]').disabled = !activo || ocupado;
      permite('[data-print]').disabled = !existe || !!edicion || ocupado;
      permite('[data-oficio]').disabled = !activo || ocupado;
    }
    dialog.querySelector('[data-members]').disabled = edicion !== 'propuesta' || ocupado;
    dialog.querySelector('[data-team]').disabled = !listo || ocupado || (!guardados.propuesta && edicion !== 'propuesta');
  }
  function llenar(clave) {
    for (const campo of formularios[clave].querySelectorAll('input')) campo.value = guardados[clave]?.ficha[campo.name] ?? '';
  }
  async function consultar(extra = {}) {
    const {data,error} = await db.rpc('evaluadores_expediente',{token,registro:id,...extra});
    if (error) throw error;
    return data;
  }
  $('abrir-evaluadores').onclick = async () => {
    if (!actual || modo !== 'consulta' || ocupado) return;
    id = actual.id; guardados = {}; edicion = null; listo = false; ocupado = true;
    $('ev-codigo').textContent = $('codigo').textContent;
    $('ev-den').value = actual.denominacion ?? '';
    $('ev-cuantia').value = actual.cuantia == null ? '' : moneda.format(actual.cuantia);
    $('ev-plazo').value = actual.plazo_entrega ?? '';
    $('ev-objeto').value = actual.objeto_contractual ?? '';
    aviso.textContent = ''; llenar('propuesta'); llenar('comite'); controles(); dialog.showModal();
    try { guardados = await consultar(); llenar('propuesta'); llenar('comite'); listo = true; }
    catch { aviso.textContent = 'No se pudo cargar Evaluadores. Cierre y vuelva a abrir el formulario.'; }
    finally { ocupado = false; controles(); }
  };
  function cerrar() {
    if (!ocupado && (!edicion || confirm('¿Descartar los cambios de esta sección?'))) dialog.close();
  }
  $('ev-cerrar').onclick = cerrar;
  dialog.oncancel = e => { e.preventDefault(); cerrar(); };
  function iniciar(clave) {
    edicion = clave; aviso.textContent = ''; controles(); formularios[clave].elements.oficio.focus();
  }
  function tituloAux(titulo) {
    $('ev-aux-titulo').textContent = titulo;
    const contenido = $('ev-aux-contenido'); contenido.replaceChildren(); return contenido;
  }
  $('ev-aux-volver').onclick = () => auxiliar.close();
  for (const [clave,form] of Object.entries(formularios)) {
    form.onsubmit = async e => {
      e.preventDefault();
      if (ocupado || edicion !== clave || !form.reportValidity()) return;
      const ficha = Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]));
      if (!ficha.oficio) { aviso.textContent = 'Ingrese el número de oficio.'; form.elements.oficio.focus(); return; }
      ocupado = true; controles();
      try {
        guardados = await consultar({bloque:clave,ficha,revision:guardados[clave]?.version ?? null});
        edicion = null; llenar('propuesta'); llenar('comite'); aviso.textContent = 'Sección guardada.';
      } catch(error) {
        aviso.textContent = error.code === '40001' ? 'La sección cambió en otra sesión. Vuelva a abrir el formulario.' : 'No se pudo guardar. Revise los datos e intente nuevamente.';
      } finally { ocupado = false; controles(); }
    };
    for (const selector of ['[data-new]','[data-edit]']) form.querySelector(selector).onclick = () => {
      if (edicion === clave) form.requestSubmit(); else iniciar(clave);
    };
    form.querySelector('[data-cancel]').onclick = () => { edicion = null; llenar(clave); aviso.textContent = ''; controles(); };
    form.querySelector('[data-oficio]').onclick = () => {
      const contenido = tituloAux('OFICIO N°');
      const label = document.createElement('label'); label.textContent = 'Número de oficio';
      const input = document.createElement('input'); input.maxLength = 100; input.value = form.elements.oficio.value;
      const aplicar = document.createElement('button'); aplicar.type = 'button'; aplicar.textContent = 'Aceptar';
      aplicar.onclick = () => { form.elements.oficio.value = input.value.trim(); auxiliar.close(); };
      label.append(input); contenido.append(label,aplicar); auxiliar.showModal(); input.focus();
    };
    form.querySelector('[data-print]').onclick = () => {
      document.body.classList.add('ev-print','ev-'+clave);
      for (const campo of dialog.querySelectorAll('input,textarea')) {
        const valor = document.createElement('span'); valor.className = 'ev-impreso'; valor.textContent = campo.value;
        campo.after(valor);
      }
      try { window.print(); }
      finally {
        dialog.querySelectorAll('.ev-impreso').forEach(n=>n.remove());
        document.body.classList.remove('ev-print','ev-'+clave);
      }
    };
  }
  for (const campo of formularios.propuesta.querySelectorAll('input[inputmode=numeric]')) {
    campo.oninput = () => { campo.value = campo.value.replace(/\D/g,''); };
  }
  dialog.querySelector('[data-members]').onclick = () => formularios.propuesta.elements.integrante_0.focus();
  dialog.querySelector('[data-team]').onclick = () => {
    const contenido = tituloAux('CONFORMACIÓN DE LOS EVALUADORES');
    const lista = document.createElement('dl');
    roles.forEach((rol,i)=>{
      const titulo = document.createElement('dt'); titulo.textContent = rol;
      const dato = document.createElement('dd');
      dato.textContent = ['integrante','dni','dependencia'].map(k=>formularios.propuesta.elements[k+'_'+i].value).filter(Boolean).join(' · ') || 'Sin designar';
      lista.append(titulo,dato);
    });
    contenido.append(lista); auxiliar.showModal();
  };
})();