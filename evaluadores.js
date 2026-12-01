(() => {
  const dialog = $('evaluadores'), auxiliar = $('ev-aux'), aviso = $('ev-aviso');
  const formularios = {propuesta: $('ev-propuesta'), comite: $('ev-comite')};
  const roles = ['Presidente titular','Presidente suplente','Primer miembro','Suplente 1','Segundo miembro','Suplente 2'];
  let id, guardados = {}, edicion = null, ocupado = false, listo = false;

  const referencias = {propuesta:{},comite:{}};
  const anioActual = () => new Intl.DateTimeFormat('es-PE',{year:'numeric',timeZone:'America/Lima'}).format(new Date());
  const combos = [formularios.propuesta.elements.destino, formularios.propuesta.elements.solicitante];
  let dependencias = [];
  const nomenclaturas = {propuesta:[], comite:[]};
  function opcionesNomen(clave, valor, historico) {
    const combo = formularios[clave].elements.nomenclatura;
    combo.replaceChildren(new Option('Seleccione una nomenclatura…',''),...nomenclaturas[clave].map(item =>
      new Option(nomenclaturaConAnio(item.nombre,clave),String(item.id))));
    combo.value = String(valor ?? '');
    if (!combo.value && historico) {
      combo.add(new Option(nomenclaturaConAnio(historico,clave),''));
      combo.selectedIndex = combo.options.length-1;
    }
  }
  const clavesNomen = {propuesta:'nomenclatura_dec', comite:'nomenclatura_comite'};
  function opcionesDependencias() {
    for (const combo of combos) {
      const anterior = combo.value;
      combo.replaceChildren(new Option('Seleccione una dependencia…',''),...dependencias.map(d=>new Option(d.nombre,String(d.id))));
      combo.value = anterior;
    }
  }
  for (const combo of combos) combo.onchange = () => {
    referencias.propuesta[combo.name] = combo.value;
  };
  function controles() {
    $('ev-modo').textContent = ocupado ? 'Procesando…' : edicion ? 'Edición' : 'Solo lectura';
    $('ev-cerrar').disabled = ocupado;
    for (const [clave,form] of Object.entries(formularios)) {
      const activo = edicion === clave, existe = !!guardados[clave];
      for (const campo of form.querySelectorAll('input')) campo.readOnly = campo.name === 'nomenclatura' || !activo || ocupado;
      for (const combo of form.querySelectorAll('select')) combo.disabled = !activo || ocupado;
      form.classList.toggle('ev-creando',activo && !existe);
      const permite = selector => form.querySelector(selector);
      permite('[data-new]').textContent = activo && !existe ? 'Guardar' : 'Nuevo';
      permite('[data-edit]').textContent = activo && existe ? 'Actualizar' : 'Editar';
      permite('[data-new]').disabled = !listo || ocupado || existe || (!!edicion && !activo);
      permite('[data-edit]').disabled = !listo || ocupado || !existe || (!!edicion && !activo);
      permite('[data-cancel]').disabled = !activo || ocupado;
      permite('[data-print]').disabled = !existe || !!edicion || ocupado;
      for (const boton of form.querySelectorAll('[data-catalogo]')) boton.disabled = !activo || ocupado;
    }
    dialog.querySelector('[data-members]').disabled = edicion !== 'propuesta' || ocupado;
    dialog.querySelector('[data-team]').disabled = !listo || ocupado || (!guardados.propuesta && edicion !== 'propuesta');
  }
  function nomenclaturaConAnio(nombre, clave) {
    if (!nombre) return '';
    const anio = guardados[clave]?.ficha.anio_nomenclatura || anioActual();
    return anio + '-' + nombre.replace(/^(?:[12]\d{3}\s*-\s*)+/,'');
  }
  function llenar(clave) {
    referencias[clave] = {...guardados[clave]?.ficha._catalogo};
    opcionesNomen(clave,referencias[clave][clavesNomen[clave]],guardados[clave]?.ficha.nomenclatura);
    if (clave === 'propuesta') {
      opcionesDependencias();
      for (const combo of combos) {
        const historico = guardados.propuesta?.ficha[combo.name];
        const item = dependencias.find(d=>String(d.id) === String(referencias.propuesta[combo.name])) ||
          dependencias.find(d=>d.nombre === historico);
        if (item) referencias.propuesta[combo.name] = item.id;
        else if (historico) combo.append(new Option(historico,''));
        combo.selectedIndex = item ? dependencias.indexOf(item)+1 : historico ? combo.options.length-1 : 0;
      }
    }
    for (const campo of formularios[clave].querySelectorAll('input')) {
      const valor = guardados[clave]?.ficha[campo.name] ?? '';
      campo.value = campo.name === 'nomenclatura' ? nomenclaturaConAnio(valor, clave) : valor;
    }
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
    try {
      const [fichas,catalogoDependencias,catalogoComite,catalogoDec] = await Promise.all([consultar(),db.rpc('gestionar_catalogo_certificacion',{token,entidad:panel.ruc,tipo:'dependencia',accion:'listar'}),db.rpc('gestionar_nomenclatura_comite',{token,entidad:panel.ruc,accion:'listar',registro:null,anterior:null,valor:null}),db.rpc('gestionar_nomenclatura_dec',{token,entidad:panel.ruc,accion:'listar',registro:null,anterior:null,valor:null})]);
      if (catalogoComite.error) throw catalogoComite.error;
      nomenclaturas.comite = catalogoComite.data.filas;
      if (catalogoDec.error) throw catalogoDec.error;
      nomenclaturas.propuesta = catalogoDec.data.filas;
      if (catalogoDependencias.error) throw catalogoDependencias.error;
      dependencias = catalogoDependencias.data.filas;
      guardados = fichas; llenar('propuesta'); llenar('comite'); listo = true;
    }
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
    form.elements.nomenclatura.onchange = () => { referencias[clave][clavesNomen[clave]] = form.elements.nomenclatura.value; };
    form.onsubmit = async e => {
      e.preventDefault();
      if (ocupado || edicion !== clave || !form.reportValidity()) return;
      const ficha = Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim().toLocaleUpperCase("es-PE")]));
      if (clave === 'propuesta') {
        for (const combo of combos) {
          referencias.propuesta[combo.name] = combo.value;
          ficha[combo.name] = combo.selectedOptions[0].text;
        }
        for (const campo of form.querySelectorAll('input[required]')) {
          if (!campo.value.trim()) { aviso.textContent = 'Complete el campo '+(campo.getAttribute('aria-label') || campo.name)+'.'; campo.focus(); return; }
        }
      }
      if (clave === 'comite') {
        for (const campo of form.querySelectorAll('input[required]')) {
          if (!campo.value.trim()) { aviso.textContent = 'Complete el campo '+campo.name+'.'; campo.focus(); return; }
        }
      }
      delete referencias[clave].nomenclatura;
      referencias[clave][clavesNomen[clave]] = form.elements.nomenclatura.value;
      ficha._catalogo = referencias[clave];
      if (!/^[0-9]+$/.test(ficha.oficio)) { aviso.textContent = 'Ingrese el número de oficio.'; form.elements.oficio.focus(); return; }
      ocupado = true; controles();
      try {
        guardados = await consultar({bloque:clave,ficha,revision:guardados[clave]?.version ?? null});
        if (guardados.expediente && actual?.id === id) {
          const cambio = guardados.expediente;
          actual.etapa_seleccion = cambio.etapa_seleccion;
          actual.fecha_estado = cambio.fecha_estado;
          if (actual.version_ficha + 1 === cambio.version_ficha) actual.version_ficha = cambio.version_ficha;
          mostrar(actual);
        }
        edicion = null; llenar('propuesta'); llenar('comite'); aviso.textContent = 'Sección guardada.';
      } catch(error) {
        aviso.textContent = error.code === '40001' ? 'La sección cambió en otra sesión. Vuelva a abrir el formulario.' : 'No se pudo guardar. Revise los datos e intente nuevamente.';
      } finally { ocupado = false; controles(); }
    };
    for (const selector of ['[data-new]','[data-edit]']) form.querySelector(selector).onclick = () => {
      if (edicion === clave) form.requestSubmit(); else iniciar(clave);
    };
    form.querySelector('[data-cancel]').onclick = () => { edicion = null; llenar(clave); aviso.textContent = ''; controles(); };
    for (const boton of form.querySelectorAll('[data-catalogo]')) {
      boton.onclick = () => abrirCatalogo(clave,boton.dataset.catalogo);
    }
    for (const campo of form.querySelectorAll('input')) {
      campo.oninput = () => {
        if (campo.inputMode === 'numeric') campo.value = campo.value.replace(/\D/g,'');
        else if (campo.type !== 'date') {
          const pos = campo.selectionStart;
          const texto = campo.value.toLocaleUpperCase('es-PE');
          if (campo.value !== texto) { campo.value = texto; campo.setSelectionRange(pos,pos); }
        }
        delete referencias[clave][campo.name];
      };
    }
    form.querySelector('[data-print]').onclick = () => {
      document.body.classList.add('ev-print','ev-'+clave);
      for (const campo of dialog.querySelectorAll('input,textarea,select')) {
        const valor = document.createElement('span'); valor.className = 'ev-impreso'; valor.textContent = campo.tagName === 'SELECT' ? (campo.selectedOptions[0]?.text ?? '') : campo.value;
        campo.after(valor);
      }
      try { window.print(); }
      finally {
        dialog.querySelectorAll('.ev-impreso').forEach(n=>n.remove());
        document.body.classList.remove('ev-print','ev-'+clave);
      }
    };
  }
  const catalogo = $('ev-catalogo'), nombre = $('ev-cat-nombre'), mensaje = $('ev-cat-aviso');
  let claveCatalogo, campoCatalogo, tipo, elegido, accion, trabajando = false;
  function esOficioDec() {
    return claveCatalogo === 'propuesta' && campoCatalogo === 'nomenclatura';
  }
  function claveReferencia() {
    if (tipo !== 'nomenclatura') return campoCatalogo;
    return esOficioDec() ? 'nomenclatura_dec' : 'nomenclatura_comite';
  }
  function botonesCatalogo() {
    nombre.disabled = trabajando || accion === 'consulta';
    $('ev-cat-cerrar').disabled = trabajando;
    $('ev-cat-nuevo').disabled = trabajando;
    $('ev-cat-guardar').disabled = trabajando || accion === 'consulta';
    $('ev-cat-guardar').textContent = accion === 'editar' ? 'Actualizar' : 'Guardar';
    for (const id of ['ev-cat-editar','ev-cat-eliminar','ev-cat-elegir']) $(id).disabled = trabajando || !elegido || accion !== 'consulta';
  }
  function seleccionar(item) {
    elegido = item; accion = 'consulta'; nombre.value = item?.nombre ?? '';
    for (const fila of $('ev-cat-filas').rows) fila.setAttribute('aria-selected',String(fila.dataset.id === String(item?.id)));
    botonesCatalogo();
  }
  function usar(item) {
    const campo = formularios[claveCatalogo].elements[campoCatalogo];
    campo.value = campo.tagName === 'SELECT' ? String(item.id) : tipo === 'nomenclatura' ? nomenclaturaConAnio(item.nombre, claveCatalogo) : item.nombre;
    if (tipo === 'nomenclatura') delete referencias[claveCatalogo].nomenclatura;
    referencias[claveCatalogo][claveReferencia()] = item.id;
  }
  async function gestionar(operacion) {
    if (trabajando) return;
    trabajando = true; botonesCatalogo(); mensaje.textContent = '';
    try {
      const parametros = {token,entidad:panel.ruc,accion:operacion,registro:elegido?.id ?? null,anterior:elegido?.nombre ?? null,valor:nombre.value.trim().toLocaleUpperCase('es-PE')};
      let rpc = 'gestionar_catalogo_certificacion';
      if (tipo === 'nomenclatura') rpc = esOficioDec() ? 'gestionar_nomenclatura_dec' : 'gestionar_nomenclatura_comite';
      else parametros.tipo = tipo;
      const {data,error} = await db.rpc(rpc,parametros);
      if (error) throw error;
      if (tipo === 'nomenclatura') {
        nomenclaturas[claveCatalogo] = data.filas;
        opcionesNomen(claveCatalogo,formularios[claveCatalogo].elements.nomenclatura.value);
      }
      if (tipo === 'dependencia') {
        dependencias = data.filas;
        opcionesDependencias();
      }
      const filas = $('ev-cat-filas'); filas.replaceChildren();
      for (const item of data.filas) {
        const fila = filas.insertRow(); fila.dataset.id = item.id;
        const boton = document.createElement('button'); boton.type = 'button'; boton.textContent = item.nombre;
        boton.onclick = () => { if (!trabajando) seleccionar(item); };
        fila.insertCell().append(boton);
      }
      const id = data.id ?? referencias[claveCatalogo][claveReferencia()];
      seleccionar(data.filas.find(x=>String(x.id) === String(id)) ?? null);
      if (operacion === 'eliminar' && !data.filas.some(x=>x.id===referencias[claveCatalogo][claveReferencia()])) {
        if (referencias[claveCatalogo][claveReferencia()]) formularios[claveCatalogo].elements[campoCatalogo].value = '';
        delete referencias[claveCatalogo][claveReferencia()];
      }
      if (elegido && (operacion === 'crear' || operacion === 'editar')) usar(elegido);
      mensaje.textContent = operacion === 'listar' ? (data.filas.length ? '' : 'Todavía no hay registros en esta entidad.') : 'Cambio guardado.';
    } catch (error) {
      mensaje.textContent = error.code === '23503' ? 'Este registro ya se usa en una solicitud y no se puede eliminar.' : error.code === '23505' ? 'Este nombre ya existe en la entidad.' : 'No se pudo completar la operación. Vuelva a cargar el catálogo.';
    } finally { trabajando = false; botonesCatalogo(); }
  }
  function abrirCatalogo(clave,campo) {
    claveCatalogo = clave; campoCatalogo = campo; tipo = campo === 'nomenclatura' ? campo : 'dependencia';
    $('ev-cat-titulo').textContent = esOficioDec() ? 'Nomenclatura solicitud evaluadores DEC' : tipo === 'nomenclatura' ? 'Nomenclaturas de la solicitud para designar miembros del comité' : 'Dependencias por entidad';
    $('ev-cat-col').textContent = $('ev-cat-label').textContent = tipo === 'nomenclatura' ? 'Nomenclatura' : 'Dependencia';
    $('ev-cat-entidad').textContent = panel.entidad + ' · ' + panel.ruc;
    $('ev-cat-filas').replaceChildren(); seleccionar(null); catalogo.showModal(); gestionar('listar');
  }
  nombre.oninput = () => {nombre.value = nombre.value.toLocaleUpperCase('es-PE');};
  $('ev-cat-nuevo').onclick = () => { seleccionar(null); accion = 'crear'; botonesCatalogo(); nombre.focus(); };
  $('ev-cat-editar').onclick = () => { accion = 'editar'; botonesCatalogo(); nombre.focus(); };
  $('ev-cat-form').onsubmit = e => { e.preventDefault(); if (accion !== 'consulta' && nombre.value.trim()) gestionar(accion); };
  $('ev-cat-eliminar').onclick = () => { if (elegido && confirm('¿Eliminar «'+elegido.nombre+'» de esta entidad?')) gestionar('eliminar'); };
  $('ev-cat-elegir').onclick = () => { if (elegido) { usar(elegido); catalogo.close(); } };
  $('ev-cat-cerrar').onclick = () => catalogo.close();
  catalogo.oncancel = e => { if (trabajando) e.preventDefault(); };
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