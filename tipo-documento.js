(() => {
  const dialogo = document.getElementById('tipo-doc-dialog');
  const porId = id => document.getElementById('tipo-doc-' + id);
  const form = porId('form'), campos = porId('campos'), entidad = porId('entidad'), filas = porId('filas'), aviso = porId('aviso');
  let registros = [], seleccionado = null, modo = 'consulta', ocupado = false;
  const copia = r => ({documento:r.documento,tipo:r.tipo,nro:r.nro});
  function controles() {
    const consulta = modo === 'consulta';
    campos.disabled = ocupado || consulta;
    form.elements.documento.readOnly = modo === 'editar';
    form.elements.documento.setAttribute('aria-readonly', String(modo === 'editar'));
    entidad.disabled = ocupado || !consulta;
    porId('nuevo').disabled = ocupado || !consulta || !entidad.value;
    porId('editar').disabled = ocupado || !consulta || !seleccionado;
    porId('eliminar').disabled = ocupado || !consulta || !seleccionado;
    porId('guardar').disabled = ocupado || consulta;
    porId('cancelar').disabled = ocupado || consulta;
    porId('cerrar').disabled = ocupado;
    for (const fila of filas.rows) fila.tabIndex = consulta && !ocupado ? 0 : -1;
  }
  function mostrar(r) {
    seleccionado = r || null;
    form.elements.documento.value = r?.documento ?? '';
    form.elements.tipo.value = r?.tipo ?? '';
    form.elements.nro.value = r?.nro ?? 0;
    for (const fila of filas.rows) fila.setAttribute('aria-selected', String(fila.dataset.codigo === r?.documento));
    controles();
  }
  function pintar(datos, preferido) {
    registros = datos.filas || [];
    entidad.replaceChildren(...(datos.entidades || []).map(e => new Option(e.nombre + ' · ' + e.ruc,e.ruc)));
    entidad.value = datos.entidad;
    filas.replaceChildren();
    for (const r of registros) {
      const fila = filas.insertRow();
      fila.dataset.codigo = r.documento;
      for (const valor of [r.documento,r.tipo,r.nro]) fila.insertCell().textContent = valor;
      fila.onclick = () => { if (!ocupado && modo === 'consulta') mostrar(r); };
      fila.onkeydown = e => {
        if (ocupado || modo !== 'consulta') return;
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); mostrar(r); }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          const siguiente = e.key === 'ArrowDown' ? fila.nextElementSibling : fila.previousElementSibling;
          if (siguiente) { siguiente.click(); siguiente.focus(); }
        }
      };
    }
    mostrar(registros.find(r => r.documento === preferido) || null);
  }
  async function solicitar(accion, datos = {}) {
    ocupado = true; controles();
    try {
      const {data,error} = await db.rpc('gestionar_tipo_documento', {
        token, entidad:entidad.value || null, accion, documento:datos.documento ?? null,
        anterior:datos.anterior ?? null, ficha:datos.ficha ?? null
      });
      if (error) throw error;
      return data;
    } finally { ocupado = false; controles(); }
  }
  function errorVisible(error) {
    const mensajes = {
      '40001':'El registro cambió. Cierre y vuelva a abrir el formulario.',
      '23505':'Ya existe ese código para la entidad.',
      '23503':'El documento tiene números asignados y no se puede eliminar.',
      '22023':'Revise el documento, el tipo y el contador. El contador no puede ser menor al número ya asignado.',
      '42501':'No tiene permiso para esta entidad.'
    };
    aviso.textContent = mensajes[error?.code] || 'No se pudo completar la operación. Vuelva a intentar.';
  }
  async function cargar(ruc = null) {
    try {
      const datos = await solicitar('listar',{});
      if (ruc && datos.entidades.some(e => e.ruc === ruc) && datos.entidad !== ruc) {
        entidad.value = ruc;
        pintar(await solicitar('listar'),null);
      } else pintar(datos,null);
      aviso.textContent = registros.length ? '' : 'No hay tipos de documento para esta entidad.';
    } catch (error) { errorVisible(error); }
  }
  document.getElementById('abrir-tipo-documento').onclick = async () => {
    if (dialogo.open) return;
    modo = 'consulta'; seleccionado = null; registros = [];
    entidad.replaceChildren(); filas.replaceChildren(); aviso.textContent = 'Cargando…';
    dialogo.showModal();
    await cargar();
  };
  entidad.onchange = async () => {
    const ruc = entidad.value;
    filas.replaceChildren(); mostrar(null); aviso.textContent = 'Cargando…';
    await cargar(ruc);
  };
  porId('nuevo').onclick = () => {
    modo = 'crear'; mostrar(null); aviso.textContent = '';
    form.elements.documento.focus();
  };
  porId('editar').onclick = () => {
    if (!seleccionado) return;
    modo = 'editar'; controles(); aviso.textContent = ''; form.elements.tipo.focus();
  };
  porId('cancelar').onclick = () => {
    modo = 'consulta'; mostrar(seleccionado); aviso.textContent = '';
  };
  form.elements.tipo.oninput = () => { form.elements.tipo.value = form.elements.tipo.value.toLocaleUpperCase('es-PE'); };
  form.onsubmit = async e => {
    e.preventDefault();
    if (ocupado || modo === 'consulta' || !form.reportValidity()) return;
    const ficha = {documento:form.elements.documento.value.trim(),tipo:form.elements.tipo.value.trim().toLocaleUpperCase('es-PE'),nro:Number(form.elements.nro.value)};
    if (!await preguntarRegistro('¿Guardar el tipo de documento ' + ficha.documento + '?')) return;
    try {
      const datos = await solicitar(modo, {documento:seleccionado?.documento, anterior:seleccionado ? copia(seleccionado) : null, ficha});
      modo = 'consulta'; pintar(datos,datos.seleccion); aviso.textContent = 'Tipo de documento guardado.';
    } catch (error) { errorVisible(error); }
  };
  porId('eliminar').onclick = async () => {
    const r = seleccionado;
    if (!r || !await confirmarEliminacion(r.documento)) return;
    try {
      const datos = await solicitar('eliminar',{documento:r.documento,anterior:copia(r)});
      pintar(datos,null); aviso.textContent = 'Tipo de documento eliminado.';
    } catch (error) { errorVisible(error); }
  };
  async function cerrar() {
    if (ocupado) return;
    if (modo !== 'consulta' && !await preguntarRegistro('¿Descartar los cambios?')) return;
    dialogo.close();
  }
  porId('cerrar').onclick = cerrar;
  dialogo.oncancel = e => { e.preventDefault(); cerrar(); };
  controles();
})();
