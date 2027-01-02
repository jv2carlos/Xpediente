(() => {
  const dialog = $('evaluadores'), auxiliar = $('ev-aux'), aviso = $('ev-aviso');
  const formularios = {propuesta: $('ev-propuesta'), comite: $('ev-comite')};
  let id, guardados = {}, edicion = null, ocupado = false, listo = false;

  const referencias = {propuesta:{},comite:{}};
  const anioActual = () => new Intl.DateTimeFormat('es-PE',{year:'numeric',timeZone:'America/Lima'}).format(new Date());
  const combos = [formularios.propuesta.elements.destino, formularios.propuesta.elements.solicitante];
  let dependencias = [];
  const nomenclaturas = {propuesta:[], comite:[], conformacion:[]};
  function opcionesNomen(clave, valor, historico, campo = 'nomenclatura') {
    const combo = formularios[clave].elements[campo];
    const catalogo = campo === 'conformacion' ? 'conformacion' : clave;
    combo.replaceChildren(new Option(campo === 'conformacion' ? 'Nomenclatura Comité' : 'Seleccione una nomenclatura…',''),...nomenclaturas[catalogo].map(item =>
      new Option(nomenclaturaFormulario(item.nombre),String(item.id))));
    combo.value = String(valor ?? '');
    if (!combo.value && historico) {
      combo.add(new Option(nomenclaturaFormulario(historico),''));
      combo.selectedIndex = combo.options.length-1;
    } else if (campo === 'nomenclatura' && !combo.value && combo.options.length === 2) {
      combo.selectedIndex = 1;
    } else if (campo === 'conformacion' && !combo.value && combo.options.length > 1) {
      combo.selectedIndex = 1;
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
      for (const campo of form.querySelectorAll('input')) campo.readOnly = campo.name === 'oficio' || campo.name === 'nomenclatura' || !activo || ocupado;
      for (const combo of form.querySelectorAll('select')) combo.disabled = !activo || ocupado;
      form.classList.toggle('ev-creando',activo && !existe);
      const permite = selector => form.querySelector(selector);
      permite('[data-new]').textContent = activo && !existe ? 'Guardar' : 'Nuevo';
      permite('[data-edit]').textContent = activo && existe ? 'Actualizar' : 'Editar';
      permite('[data-new]').disabled = !listo || ocupado || existe || (!!edicion && !activo);
      permite('[data-edit]').disabled = !listo || ocupado || !existe || (!!edicion && !activo);
      permite('[data-cancel]').disabled = !activo || ocupado;
      permite('[data-print]').disabled = !existe || !!edicion || ocupado;
      for (const boton of form.querySelectorAll('[data-catalogo]')) {
        const disponible = boton.dataset.catalogo === 'conformacion' ? listo && (!edicion || activo) : activo;
        boton.disabled = ocupado || !disponible;
      }
    }
    dialog.querySelector('[data-team]').disabled = !listo || ocupado || (!guardados.propuesta && edicion !== 'propuesta');
  }
  function nomenclaturaConAnio(nombre, clave) {
    if (!nombre) return '';
    const anio = guardados[clave]?.ficha.anio_nomenclatura || anioActual();
    return anio + '-' + nombre.replace(/^(?:[12]\d{3}\s*-\s*)+/,'');
  }
  function nomenclaturaFormulario(nombre) {
    return nombre.replace(/^(?:[12]\d{3}\s*-\s*)+/, '');
  }
  function llenar(clave) {
    referencias[clave] = {...guardados[clave]?.ficha._catalogo};
    opcionesNomen(clave,referencias[clave][clavesNomen[clave]],guardados[clave]?.ficha.nomenclatura);
    if (clave === 'propuesta') {
      opcionesNomen(clave,referencias.propuesta.nomenclatura_conformacion,guardados.propuesta?.ficha.conformacion,'conformacion');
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
      const valor = guardados[clave]?.ficha[campo.name] ?? (clave === 'propuesta' ? guardados.miembros?.[campo.name] : '') ?? '';
      if (campo.name === 'referencia') {
        campo.value = String(valor || actual.nro_rq || '').replace(/\D/g, '');
      } else {
        campo.value = campo.name === 'nomenclatura' ? nomenclaturaFormulario(valor) : campo.name === 'oficio' && valor ? String(valor).padStart(3,'0') : valor;
      }
    }
  }
  async function consultar(extra = {}) {
    const {data,error} = await db.rpc('evaluadores_expediente',{token,registro:id,...extra});
    if (error) throw error;
    return data;
  }
  const selectorEvaluador = $('selector-evaluador');
  const selectorForm = $('form-selector-evaluador');
  const avisoSelector = $('aviso-selector-evaluador');
  const tiposEvaluador = {comite:'COMITÉ', oficial:'OFICIAL DE COMPRAS', jurado:'JURADO'};
  let guardandoTipo = false;
  selectorEvaluador.addEventListener('cancel', evento => { if (guardandoTipo) evento.preventDefault(); });
  function confirmarAsignacionJurado() {
    selectorForm.toggleAttribute('data-confirmar-guardado', selectorForm.elements.tipo.value === 'jurado');
  }
  function restaurarSelector() {
    selectorForm.reset();
    const guardado = String(actual.tipo_evaluadores ?? '').trim();
    const elegido = Object.keys(tiposEvaluador).find(k => tiposEvaluador[k].localeCompare(guardado, 'es', {sensitivity:'base'}) === 0);
    if (elegido) selectorForm.elements.tipo.value = elegido;
    confirmarAsignacionJurado();
    $('selector-continuar').textContent = guardado ? 'Continuar' : 'Seleccionar';
    for (const radio of selectorForm.elements.tipo) radio.disabled = !!elegido && radio.value !== elegido;
    avisoSelector.textContent = '';
    $('selector-tipo-guardado').textContent = guardado || 'Sin asignar';
    $('selector-codigo').textContent = codigoExpediente(actual);
  }
  $('abrir-evaluadores').onclick = () => {
    if (!actual || modo !== 'consulta' || ocupado) return;
    restaurarSelector();
    const tipo = tiposEvaluador[selectorForm.elements.tipo.value];
    selectorEvaluador.showModal();
    if (tipo === 'JURADO') avisoSelector.textContent = 'El formulario de Jurado aún no está disponible.';
  };
  const deshacer = $('confirmar-deshacer-evaluador');
  const aceptarBorrado = $('aceptar-deshacer-evaluador');
  const cancelarBorrado = $('cancelar-deshacer-evaluador');
  const mensajeBorrado = $('aviso-deshacer-evaluador');
  let origenBorrado, expedienteBorrado, revisionBorrado, consultaBorrado = 0;
  async function prepararBorrado(evento) {
    if (!actual || deshacer.open) return;
    origenBorrado = evento.currentTarget.closest('dialog');
    expedienteBorrado = actual.id;
    const consulta = ++consultaBorrado;
    revisionBorrado = null;
    aceptarBorrado.disabled = true;
    cancelarBorrado.disabled = false;
    $('codigo-deshacer-evaluador').textContent = codigoExpediente(actual);
    mensajeBorrado.textContent = 'Comprobando el expediente…';
    deshacer.showModal();
    try {
      const {data,error} = await db.rpc('deshacer_evaluador',{token,registro:expedienteBorrado});
      if (consulta !== consultaBorrado || !deshacer.open) return;
      if (error) throw error;
      revisionBorrado = data;
      aceptarBorrado.disabled = false;
      mensajeBorrado.textContent = '';
    } catch {
      if (consulta === consultaBorrado) mensajeBorrado.textContent = 'No se pudo comprobar el expediente. Cancela y vuelve a intentarlo.';
    }
  }
  for (const boton of document.querySelectorAll('[data-deshacer-evaluador]')) boton.onclick = prepararBorrado;
  cancelarBorrado.onclick = () => deshacer.close();
  deshacer.oncancel = evento => { if (cancelarBorrado.disabled) evento.preventDefault(); };
  aceptarBorrado.onclick = async () => {
    if (aceptarBorrado.disabled || !revisionBorrado || actual?.id !== expedienteBorrado) return;
    aceptarBorrado.disabled = cancelarBorrado.disabled = true;
    mensajeBorrado.textContent = 'Eliminando datos del evaluador…';
    try {
      const {data,error} = await db.rpc('deshacer_evaluador',{token,registro:expedienteBorrado,revision:revisionBorrado});
      if (error) throw error;
      actual.tipo_evaluadores = null;
      $('codigo').textContent = codigoExpediente(actual);
      actual.version_ficha = data.version_ficha;
      deshacer.close();
      if (origenBorrado !== selectorEvaluador) origenBorrado.close();
      restaurarSelector();
      if (!selectorEvaluador.open) selectorEvaluador.showModal();
      avisoSelector.textContent = 'Datos eliminados. Elige el nuevo tipo de evaluador.';
    } catch (error) {
      mensajeBorrado.textContent = error.code === '40001' ? 'El expediente cambió. Cancela y revisa los datos antes de volver a intentarlo.' : 'No se pudo confirmar la eliminación. Cancela y vuelve a consultar el expediente.';
    } finally { cancelarBorrado.disabled = false; }
  };
  $('cerrar-selector-evaluador').onclick = () => selectorEvaluador.close();
  selectorForm.onchange = () => { confirmarAsignacionJurado(); avisoSelector.textContent = ''; };
  selectorForm.onsubmit = async evento => {
    evento.preventDefault();
    if (guardandoTipo || !actual || modo !== 'consulta') return;
    const tipo = tiposEvaluador[selectorForm.elements.tipo.value];
    if (tipo) await abrirFormularioEvaluador(tipo);
  };
  async function abrirFormularioEvaluador(tipo) {
    if (tipo === 'OFICIAL DE COMPRAS') {
      selectorEvaluador.close();
      $('cert').dispatchEvent(new Event('abrir-oficial'));
      return;
    }
    if (tipo === 'JURADO') {
      guardandoTipo = true;
      selectorForm.inert = true;
      $('cerrar-selector-evaluador').disabled = true;
      try {
        const {error} = await db.rpc('evaluadores_expediente',{token,registro:actual.id,bloque:'tipo',ficha:{tipo}});
        if (error) throw error;
        actual.tipo_evaluadores = tipo;
        restaurarSelector();
      } catch {
        avisoSelector.textContent = 'No se pudo guardar el tipo de evaluador. Vuelva a intentarlo.';
        return;
      } finally {
        guardandoTipo = false;
        selectorForm.inert = false;
        $('cerrar-selector-evaluador').disabled = false;
      }
      avisoSelector.textContent = 'Tipo guardado. El formulario de Jurado aún no está disponible.';
      return;
    }
    selectorEvaluador.close();
    if (!actual || modo !== 'consulta' || ocupado) return;
    id = actual.id; guardados = {}; edicion = null; listo = false; ocupado = true;
    $('ev-codigo').textContent = $('codigo').textContent;
    $('ev-den').value = actual.denominacion ?? '';
    aviso.textContent = ''; llenar('propuesta'); llenar('comite'); controles(); dialog.showModal();
    try {
      const [fichas,catalogoDependencias,catalogoEvaluador,catalogoConformacion] = await Promise.all([consultar(),db.rpc('gestionar_catalogo_certificacion',{token,entidad:panel.ruc,tipo:'dependencia',accion:'listar'}),db.rpc('nomenclaturas_evaluador',{token,entidad:panel.ruc}),db.rpc('gestionar_nomenclatura_conformacion',{token,entidad:panel.ruc,accion:'listar',registro:null,anterior:null,valor:null})]);
      if (catalogoEvaluador.error) throw catalogoEvaluador.error;
      nomenclaturas.comite = catalogoEvaluador.data.comite;
      nomenclaturas.propuesta = catalogoEvaluador.data.propuesta;
      if (catalogoConformacion.error) throw catalogoConformacion.error;
      nomenclaturas.conformacion = catalogoConformacion.data.filas;
      if (catalogoDependencias.error) throw catalogoDependencias.error;
      dependencias = catalogoDependencias.data.filas;
      guardados = fichas; llenar('propuesta'); llenar('comite'); listo = true;
    }
    catch { aviso.textContent = 'No se pudo cargar Evaluadores. Cierre y vuelva a abrir el formulario.'; }
    finally { ocupado = false; controles(); }
  }
  function cerrar() {
    if (!ocupado && (!edicion || confirm('¿Descartar los cambios de esta sección?'))) dialog.close();
  }
  $('ev-cerrar').onclick = cerrar;
  dialog.oncancel = e => { e.preventDefault(); cerrar(); };
  function iniciar(clave) {
    edicion = clave; aviso.textContent = ''; controles(); formularios[clave].elements.nomenclatura.focus();
  }
  const comboComite = formularios.propuesta.elements.conformacion;
  let desplegarComite = false;
  auxiliar.addEventListener('close', () => {
    if (!desplegarComite) return;
    desplegarComite = false;
    if (!edicion) iniciar('propuesta');
    if (comboComite.disabled) return;
    comboComite.size = Math.max(2,Math.min(6,comboComite.options.length));
    comboComite.focus();
  });
  function cerrarListaComite() { comboComite.removeAttribute('size'); }
  comboComite.addEventListener('blur', cerrarListaComite);
  comboComite.addEventListener('change', cerrarListaComite);
  comboComite.addEventListener('keydown', e => {
    if (e.key === 'Escape' && comboComite.size > 1) {
      e.preventDefault(); e.stopPropagation(); cerrarListaComite();
    }
  });
  $('ev-aux-volver').onclick = () => auxiliar.close();
  for (const [clave,form] of Object.entries(formularios)) {
    form.elements.nomenclatura.onchange = () => { referencias[clave][clavesNomen[clave]] = form.elements.nomenclatura.value; };
    form.addEventListener('invalid', () => {
      const campo = form.querySelector(':invalid');
      const etiquetas = {nomenclatura:'Nomenclatura',area:'Área usuaria',referencia:'Referencia',fecha:'Fecha',destino:'Dependencia destino',solicitante:'Dependencia origen'};
      if (campo) aviso.textContent = 'Complete el campo '+(etiquetas[campo.name] || campo.getAttribute('aria-label') || campo.name)+'.';
    }, true);
    form.onsubmit = async e => {
      e.preventDefault();
      if (ocupado || edicion !== clave || !form.reportValidity()) return;
      const ficha = Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim().toLocaleUpperCase("es-PE")]));
      // El número lo asigna Supabase al guardar y se conserva al actualizar.
      delete ficha.oficio;
      if (clave === 'propuesta') {
        for (const combo of combos) {
          referencias.propuesta[combo.name] = combo.value;
          ficha[combo.name] = combo.selectedOptions[0].text;
        }
        for (const campo of form.querySelectorAll('input[required]:not([name="oficio"]):not(:disabled)')) {
          if (!campo.value.trim()) { aviso.textContent = 'Complete el campo '+(campo.getAttribute('aria-label') || campo.name)+'.'; campo.focus(); return; }
        }
      }
      if (clave === 'comite') {
        for (const campo of form.querySelectorAll('input[required]:not([name="oficio"]):not(:disabled)')) {
          if (!campo.value.trim()) { aviso.textContent = 'Complete el campo '+campo.name+'.'; campo.focus(); return; }
        }
      }
      delete referencias[clave].nomenclatura;
      referencias[clave][clavesNomen[clave]] = form.elements.nomenclatura.value;
      if (clave === 'propuesta') {
        if (form.elements.conformacion.value) referencias.propuesta.nomenclatura_conformacion = form.elements.conformacion.value;
        else delete referencias.propuesta.nomenclatura_conformacion;
      }
      ficha._catalogo = referencias[clave];
      ocupado = true; controles();
      try {
        const revision = guardados[clave]?.version ?? null;
        guardados = await consultar({bloque:clave,ficha,revision});
        if (revision === null && actual?.id === id) actual.tipo_evaluadores = 'COMITÉ';
        if (guardados.expediente && actual?.id === id) {
          const cambio = guardados.expediente;
          actual.etapa_seleccion = cambio.etapa_seleccion;
          actual.fecha_estado = cambio.fecha_estado;
          if (actual.version_ficha + 1 === cambio.version_ficha) actual.version_ficha = cambio.version_ficha;
          mostrar(actual);
          $('ev-codigo').textContent = codigoExpediente(actual);
        }
        edicion = null; llenar('propuesta'); llenar('comite');
        const numero = guardados.numero_documento;
        if (numero != null) form.elements.oficio.value = String(numero).padStart(3,'0');
        aviso.textContent = numero != null ? 'Solicitud guardada. Documento N° '+String(numero).padStart(3,'0')+'.' : 'Sección guardada.';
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
    form.querySelector('[data-print]').onclick = () => previsualizar(clave);
  }
  const catalogo = $('ev-catalogo'), nombre = $('ev-cat-nombre'), mensaje = $('ev-cat-aviso');
  let claveCatalogo, campoCatalogo, tipo, elegido, accion, trabajando = false;
  function esOficioDec() {
    return claveCatalogo === 'propuesta' && campoCatalogo === 'nomenclatura';
  }
  function claveReferencia() {
    if (tipo !== 'nomenclatura') return campoCatalogo;
    if (campoCatalogo === 'conformacion') return 'nomenclatura_conformacion';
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
    if (campoCatalogo === 'conformacion' && !edicion) iniciar('propuesta');
    const campo = formularios[claveCatalogo].elements[campoCatalogo];
    campo.value = campo.tagName === 'SELECT' ? String(item.id) : tipo === 'nomenclatura' ? nomenclaturaFormulario(item.nombre) : item.nombre;
    if (tipo === 'nomenclatura') delete referencias[claveCatalogo].nomenclatura;
    referencias[claveCatalogo][claveReferencia()] = item.id;
  }
  async function gestionar(operacion) {
    if (trabajando) return;
    trabajando = true; botonesCatalogo(); mensaje.textContent = '';
    try {
      const parametros = {token,entidad:panel.ruc,accion:operacion,registro:elegido?.id ?? null,anterior:elegido?.nombre ?? null,valor:nombre.value.trim().toLocaleUpperCase('es-PE')};
      let rpc = 'gestionar_catalogo_certificacion';
      if (tipo === 'nomenclatura') rpc = 'gestionar_' + claveReferencia();
      else parametros.tipo = tipo;
      const {data,error} = await db.rpc(rpc,parametros);
      if (error) throw error;
      if (tipo === 'nomenclatura') {
        if (campoCatalogo === 'conformacion') {
          nomenclaturas.conformacion = data.filas;
          opcionesNomen(claveCatalogo,formularios[claveCatalogo].elements[campoCatalogo].value,null,campoCatalogo);
        } else {
          nomenclaturas.propuesta = nomenclaturas.comite = data.filas;
          for (const clave of ['propuesta','comite']) {
            opcionesNomen(clave,formularios[clave].elements.nomenclatura.value,null);
          }
        }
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
    claveCatalogo = clave; campoCatalogo = campo; tipo = ['nomenclatura','conformacion'].includes(campo) ? 'nomenclatura' : 'dependencia';
    $('ev-cat-titulo').textContent = campo === 'conformacion' ? 'Nomenclaturas de conformación del comité' : esOficioDec() ? 'Nomenclatura solicitud evaluadores DEC' : tipo === 'nomenclatura' ? 'Nomenclaturas de la solicitud para designar miembros del comité' : 'Dependencias por entidad';
    $('ev-cat-col').textContent = $('ev-cat-label').textContent = tipo === 'nomenclatura' ? 'Nomenclatura' : 'Dependencia';
    $('ev-cat-entidad').textContent = panel.entidad + ' · ' + panel.ruc;
    $('ev-cat-filas').replaceChildren(); seleccionar(null); catalogo.showModal(); gestionar('listar');
  }
  nombre.oninput = () => {nombre.value = nombre.value.toLocaleUpperCase('es-PE');};
  $('ev-cat-nuevo').onclick = () => { seleccionar(null); accion = 'crear'; botonesCatalogo(); nombre.focus(); };
  $('ev-cat-editar').onclick = () => { accion = 'editar'; botonesCatalogo(); nombre.focus(); };
  $('ev-cat-form').onsubmit = e => { e.preventDefault(); if (accion !== 'consulta' && nombre.value.trim()) gestionar(accion); };
  $('ev-cat-eliminar').onclick = async () => {
    const registro = elegido;
    if (registro && await confirmarEliminacion(registro.nombre) && elegido === registro) gestionar('eliminar');
  };
  $('ev-cat-elegir').onclick = () => { if (elegido) { usar(elegido); catalogo.close(); } };
  $('ev-cat-cerrar').onclick = () => catalogo.close();
  catalogo.oncancel = e => { if (trabajando) e.preventDefault(); };
  async function previsualizar(formato) {
    const clave = formato === 'comite' ? 'comite' : 'propuesta';
    const form = formularios[clave];
    const propuesta = Object.fromEntries([...form.elements].filter(c => c.name).map(c => [c.name,
      c.tagName === 'SELECT' ? (c.selectedOptions[0]?.text ?? '') : c.value]));
    if (!form.elements.nomenclatura.value && !guardados[clave]?.ficha.nomenclatura) propuesta.nomenclatura = '';
    if (formato === 'conformacion') propuesta.nomenclatura = form.elements.conformacion.value ? propuesta.conformacion : '';
    propuesta.nomenclatura = nomenclaturaConAnio(propuesta.nomenclatura, clave);
    const cuantia = actual.cuantia == null ? '' : moneda.format(actual.cuantia);
    let numeros;
    try { numeros = await consultarNumeracionDocumento(id); }
    catch { aviso.textContent = 'No se pudo consultar la numeración. Vuelva a intentar.'; return; }
    vistaComite(formato, actual, propuesta, $('ev-codigo').textContent, panel.iniciales, cuantia, numeros);
  }
  function mostrarAviso(titulo, mensaje) {
    $('ev-aux-titulo').textContent = titulo;
    $('ev-aux-contenido').textContent = mensaje;
    auxiliar.showModal();
  }
  dialog.querySelector('[data-team]').onclick = () => {
    if (!formularios.propuesta.elements.conformacion.value) {
      desplegarComite = true;
      mostrarAviso('Comité', 'Seleccione la nomenclatura para el comité antes de abrir la vista previa.');
      return;
    }
    previsualizar('conformacion');
  };
  dialog.querySelector('[data-anexo]').onclick = () => {
    const campos = formularios.propuesta.elements;
    for (let i = 0; i < 6; i++) {
      if (!campos['integrante_'+i].value.trim() || !/^\d{8}$/.test(campos['dni_'+i].value)) {
        mostrarAviso('Anexo 03','Complete los nombres y los DNI de los seis integrantes.');
        return;
      }
    }
    previsualizar('anexo');
  };
})();

function vistaComite(formato, expediente, propuesta, codigo, iniciales, importe, numeros = {}) {
  const conformacion = formato === 'conformacion';
  const au = formato === 'comite';
  const anexoOficial = formato === 'anexo-oficial';
  const anexo = formato === 'anexo' || anexoOficial;
  const a4 = true;
  const previa = document.createElement('dialog');
  previa.setAttribute('aria-label', 'Vista previa · ' + codigo);
  previa.style.cssText = 'width:min(1000px,96vw);height:92vh;padding:0;border:2px solid #193f61;background:#dde5eb';
  const marco = document.createElement('iframe');
  marco.title = 'Vista previa de impresión · ' + codigo;
  marco.style.cssText = 'display:block;width:100%;height:100%;border:0';
  previa.append(marco);
  document.body.append(previa);
  previa.addEventListener('close', () => previa.remove(), {once:true});
  previa.showModal();
  const ventana = marco.contentWindow;
  const esc = valor => String(valor ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fecha = fechaCorta;
  const nomenComite = (propuesta.nomenclatura ?? '').replace(/^\d{4}-/, '').trim().replace(/[\s-]+/g, '-');
  const fechaRecepcion = fechaCorta(expediente.fecha_recepcion);
  const codigoDocumento = conformacion ? 'Conform_Comite' : au ? 'Solic_AU' : 'Solic_Comite';
  const rotulo = rotuloDocumento(numeros,codigoDocumento,conformacion ? 'RESOLUCION' : au ? 'CARTA' : 'MEMORANDUM');
  const partesNomen = nomenComite.split('-').filter(Boolean);
  const siglaEntidad = partesNomen.length > 1 ? partesNomen.pop() : (nomenComite === expediente.sigla ? nomenComite : '');
  const prefijoComite = partesNomen.join('-') || 'COMITÉ';
  const tipoAbreviado = expediente.tipo_procedimiento_abr || String(codigo).match(/^([A-Z-]+)-\d/)?.[1] || '';
  const nombreResolucion = ('-'+prefijoComite+'-').includes('-'+tipoAbreviado+'-')
    ? [prefijoComite,siglaEntidad].filter(Boolean).join('-')
    : [prefijoComite,tipoAbreviado,siglaEntidad].filter(Boolean).join('-');
  const numeroProceso = String(expediente.nro_procedimiento ?? String(codigo).match(/\d+/)?.[0] ?? '').padStart(3,'0');
  const anioProceso = expediente.anio_expediente || String(codigo).match(/-(\d{4})-/)?.[1] || '';
  const oficio = conformacion
    ? (nomenComite ? [numeroProceso,anioProceso,nombreResolucion].filter(Boolean).join('-') : '')
    : [numeroDocumento(numeros,codigoDocumento,propuesta.oficio), propuesta.nomenclatura].filter(Boolean).join('-');
  const tipo = expediente.tipo_procedimiento;
  const tramite = [tipo, 'N°', codigo.replace(/^[^-]+(?:-[A-Z]+)*-(?=\d)/,'').split('-').slice(0,-1).join('-')].join(' ');
  const titulo = anexo ? 'ANEXO N° 3' : au ? 'SOLICITUD DE PROPUESTA PARA CONFORMACIÓN DE MIEMBROS PARA INTEGRAR EL COMITÉ.' : conformacion ? 'DESIGNACIÓN DE COMITÉ' : 'SOLICITUD Y PROPUESTA DE MIEMBROS PARA CONFORMAR EL COMITÉ';
  const banda = (n, nombre, filas = 1) => `<tr><th class="num" rowspan="${filas}">${n}</th><th colspan="3">${nombre}</th></tr>`;
  const fila = (n, nombre, dato, clase = '') => `<tr${clase ? ' class="'+clase+'"' : ''}>${n === null ? '' : `<th class="num">${n}</th>`}<th>${nombre}</th><td colspan="2">${esc(dato)}</td></tr>`;
  const bloque = (n, nombre, cuerpo) => banda(n,nombre,conformacion ? 2 : 1)+`<tr>${conformacion ? '' : '<th></th>'}<td colspan="3">${cuerpo}</td></tr>`;

  const miembros = (indices, cargos) => `<tr><th>CARGO</th><th>NOMBRES Y APELLIDOS · DNI</th><th>DEPENDENCIA</th></tr>` + indices.map((i,j)=>`<tr class="${conformacion ? 'miembro-comite' : 'miembro-dec'}"><th>${cargos[j]}</th><td>${esc([propuesta['integrante_'+i],propuesta['dni_'+i]].filter(Boolean).join(' - '))}</td><td>${esc(propuesta['dependencia_'+i])}</td></tr>`).join('');
  const firma = (n, cargo) => `<tr><th class="num" rowspan="${conformacion ? 2 : 1}">${n}</th><td colspan="3" class="firma"></td></tr><tr>${conformacion ? '' : '<th></th>'}<th colspan="3" class="centro">${cargo}</th></tr>`;
  const legal = 'Artículo 56. Evaluadores 56.1. Los procedimientos de selección competitivos se encuentran a cargo de evaluadores, conforme a los siguientes tipos: a) Oficial de compra: comprador público de la DEC. b) Comité: conformado por tres integrantes de los cuales al menos uno es comprador público de la DEC y uno es experto o profesional que cuente con conocimiento técnico y/o experiencia en el objeto de contratación. c) Jurado: conformado por tres o cinco expertos en el objeto de contratación.';
  const legal59 = 'Artículo 59. Comité 59.1. La autoridad de la gestión administrativa designa a los integrantes titulares y suplentes de los comités. Los suplentes solo actúan en ausencia de los titulares, tomando su lugar en adelante. En dicho caso, la autoridad de la gestión administrativa evalúa el motivo de la ausencia del titular a efectos de determinar su responsabilidad, si la hubiere.';
  const encabezado = `<header${conformacion ? ' class="titulo-comite"' : a4 ? '' : ' class="titulo-dec"'}>${titulo}${au?'':`<small>${esc(iniciales)}</small>`}</header><h2>${esc(tramite)}</h2>`;
  const tabla = cuerpo => `<table><colgroup><col style="width:6%"><col style="width:${conformacion ? 32 : 31}%"><col style="width:${conformacion ? 36 : 34}%"><col style="width:${conformacion ? 26 : 29}%"></colgroup>${cuerpo}</table>`;
  const tipoCompleto = [tipo, ...(!/\bPARA\b/i.test(tipo || '') ? [({BIEN:'PARA BIENES','SERVICIO EN GENERAL':'PARA SERVICIOS EN GENERAL','CONSULTORIA DE OBRA':'PARA CONSULTORÍA DE OBRA',OBRA:'PARA OBRAS'})[expediente.objeto_contractual] || ''] : [])].filter(Boolean).join(' ');
  const codigoCompleto = String(codigo).replace(/^[A-Z-]+(?=\d)/,'');
  const tituloProcedimiento = tipoCompleto+' N° '+codigoCompleto;
  let paginas;
  if (anexo) {
    const fechaAnexo = fechaCortaHoy();
    const personas = anexoOficial ? [[propuesta.oficial_nombre, propuesta.oficial_dni]]
      : [0,2,4,1,3,5].map(i => [propuesta['integrante_'+i], propuesta['dni_'+i]]);
    paginas = personas.map(([nombre,dni]) => hojaAnexo03(esc(nombre),esc(dni),fechaAnexo));
  } else if (au) {
    paginas = [hojaSolicitudAU({titulo,tramite,oficio,solicitud:propuesta,expediente,iniciales,esc,fecha,fechaRecepcion,rotulo})];
  } else if (conformacion) {
    paginas=[hojaResolucionComite({tramite:tituloProcedimiento,oficio,rotulo,solicitud:propuesta,expediente,importe,fecha,fechaRecepcion,esc,legal,legal59,iniciales})];
  } else {
    paginas=[hojaSolicitudDEC({tramite:tituloProcedimiento,oficio,rotulo,solicitud:propuesta,expediente,importe,iniciales,fecha,esc,legal}),
      '<h3>PROPUESTA DE MIEMBROS DEL COMITÉ</h3><aside>(PARA SER LLENADO POR EL ÁREA USUARIA O ÁREA COMPETENTE)</aside>'+tabla(banda(10,'PROPUESTA DE MIEMBRO(S) TITULAR(ES) Y SUPLENTE(S)',7)+'<tr><td colspan="3">Sobre la base del pedido formulado por la dependencia encargada de las contrataciones, se propone lo siguiente:</td></tr>'+miembros([2,3,4,5],['Primer miembro','Suplente','Segundo miembro','Suplente'])+bloque(11,'OBSERVACIONES','&nbsp;')+firma(12,'NOMBRE, DENOMINACIÓN DEL CARGO Y FIRMA DEL FUNCIONARIO RESPONSABLE DEL ÁREA USUARIA O DEL ÁREA COMPETENTE'))];
  }
  const css=`@page{size:${a4?'A4':'letter'} portrait;margin:0}*{box-sizing:border-box}body{margin:0;background:#dde5eb;color:#111;font:10pt Arial,sans-serif}nav{position:sticky;top:0;background:#193f61;color:white;padding:12px;z-index:1}button{padding:7px 12px;margin:0 5px}article{background:white;width:${a4?'210mm':'215.9mm'};height:${a4?'297mm':'279.4mm'};padding:${a4?'8mm 11mm':'10mm 17mm'};margin:10px auto;display:flex;flex-direction:column;break-after:page}article:last-child{break-after:auto}main{flex:1;min-height:0}section{font-size:${a4?'9':'9.2'}pt}header,h2,h3,aside{border:1px solid black;margin:0;padding:4px}header,h2{text-align:center;background:#83daee;font-weight:bold;font-size:13pt}header{position:relative}small{position:absolute;right:3px;bottom:2px;font-size:6pt}h2{background:#c9ebf6;font-size:12pt}h3,aside{background:#eee}aside{font-size:7pt}table{width:100%;border-collapse:collapse;table-layout:fixed}td,th{border:1px solid #222;padding:2.5px 4px;overflow-wrap:anywhere;vertical-align:middle}th{background:#c9ebf6;text-align:left}th.num,.centro{text-align:center}.legal{color:#153dad;font-size:.9em}.firma{height:${conformacion?'38mm':a4?'19mm':'calc(30mm + 16.25pt)'}}footer{text-align:center;font-size:8pt;margin-top:2mm}@media print{body{background:white}nav{display:none}article{margin:0}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}}`;
  const doc=ventana.document;
  doc.open();
  doc.write(`<!doctype html><html lang="es"><meta charset="utf-8"><title>${titulo} · ${esc(codigo)}</title><style>${css}
    article.anexo03{padding:13mm 30mm 20mm;color:black;font-family:Arial,sans-serif}
    .anexo03 section{font-size:10pt;line-height:1.16;text-align:justify}
    .anexo03 h1,.anexo03 h2{text-align:center;background:none;border:0;padding:0}
    .anexo03 h1{font-size:13pt;margin:0 0 5mm}
    .anexo03 h2{font-size:10pt;margin:0 0 4mm}
    .anexo03 p,.anexo03 ul{margin:0 0 4mm}
    .anexo03 ul{padding-left:7.5mm}
    .anexo03 .firma-anexo{margin-top:16mm}
    .anexo03 .fecha-anexo{text-align:right;font-style:italic}
    .anexo03 .nota-anexo{position:absolute;bottom:3mm;left:0;right:0;font-size:9pt}
    .nota-anexo:before{content:'';display:block;width:50mm;border-top:1px solid;margin-bottom:1.5mm}
    .anexo03 main{position:relative}.anexo03 footer{display:none}
    article.solicitud-dec {padding:12mm 12.5mm 8mm}
    .solicitud-dec section {font:8.5pt Arial,sans-serif;color:#111}
    .solicitud-dec header {display:grid;place-items:center;min-height:10.5mm;background:#89d8f3;color:#8b0000;font-size:10.5pt;padding:2mm 10mm}
    .solicitud-dec header small {font-size:7pt;color:#111}
    .solicitud-dec h2 {min-height:10mm;display:grid;place-items:center;background:#c6eaf6;font-size:10.5pt;padding:1mm 2mm}
    .solicitud-dec h3 {margin-top:1mm;background:linear-gradient(#fff,#aaa);font-size:10pt;padding:1.5mm 1mm}
    .solicitud-dec aside {font-size:6.8pt;padding:1mm;background:#eee}
    .solicitud-dec table {margin-top:1mm;table-layout:fixed}
    .solicitud-dec th,.solicitud-dec td {border:1px solid #111;padding:1mm;overflow-wrap:break-word;vertical-align:top}
    .solicitud-dec th {background:#c6eaf6}
    .solicitud-dec td {background:#fff;font-size:8.5pt}
    .solicitud-dec .num {text-align:center}
    .solicitud-dec .derecha {text-align:right;font-weight:normal}
    .solicitud-dec .centro {text-align:center;vertical-align:middle;font-weight:bold}
    .solicitud-dec .dato {vertical-align:middle;font-weight:bold}
    .solicitud-dec .detalle {background:#c6eaf6}
    .solicitud-dec .banda {background:#c6eaf6}
    .solicitud-dec .denominacion {height:23mm}
    .solicitud-dec .tipo {height:12mm;font-size:12pt;font-weight:bold}
    .solicitud-dec .cargo {height:11mm;vertical-align:middle;padding-left:3mm}
    .solicitud-dec .parrafo {text-align:justify;line-height:1.15;padding:1mm}
    .solicitud-dec .legal {color:#153dad;font-size:8pt}
    .solicitud-dec .observaciones {height:5mm}
    .solicitud-dec .firma {height:36mm}
    .solicitud-dec .miembros-celda {padding:0}
    .solicitud-dec .miembros-tabla {margin:0;width:100%;border-collapse:collapse}
    .solicitud-dec .miembros-tabla td {font-weight:bold}
    .solicitud-dec table tr {break-inside:avoid}
    article.resolucion-comite {padding:7.5mm 12.5mm 8mm}
    .resolucion-comite section {font:9pt Arial,sans-serif;color:#111}
    .resolucion-comite header,.resolucion-comite h2 {background:#61c5ed;border:1px solid #111;text-align:center;display:grid;place-items:center;padding:1mm}
    .resolucion-comite header {height:7mm;font-size:12pt;border-bottom:0;position:relative;padding-inline:12mm}
    .resolucion-comite header small {position:absolute;right:2mm;top:50%;bottom:auto;transform:translateY(-50%);font:normal 8pt Arial,sans-serif;color:#111}
    .resolucion-comite h2 {min-height:7mm;font-size:11.5pt}
    .resolucion-comite table {table-layout:fixed;border-collapse:collapse;width:100%}
    .resolucion-comite th,.resolucion-comite td {border:1px solid #111;padding:.9mm .8mm;vertical-align:top;overflow-wrap:break-word}
    .resolucion-comite th {background:#c4eaf7;text-align:left;font-size:8.5pt}
    .resolucion-comite td {background:#fff;font-size:8.5pt}
    .resolucion-comite .num {text-align:center}
    .resolucion-comite .centro {text-align:center;vertical-align:middle}
    .resolucion-comite .derecha {text-align:right;font-weight:normal;vertical-align:middle}
    .resolucion-comite .dato {font-weight:bold;vertical-align:middle}
    .resolucion-comite .numero-resolucion {color:#b00000}
    .resolucion-comite .codigo-resolucion {font-size:7pt;white-space:nowrap;letter-spacing:-.1pt}
    .resolucion-comite .tipo {font-size:12pt;font-weight:bold;height:7mm}
    .resolucion-comite .subnum {display:inline-block;min-width:12mm;text-align:center}
    .resolucion-comite .denominacion {height:22mm}
    .resolucion-comite .area {height:19mm}
    .resolucion-comite .texto-largo {font-size:7pt;text-align:justify}
    .resolucion-comite .miembros-celda {padding:0}
    .resolucion-comite .miembros-tabla {margin:0}
    .resolucion-comite .miembros-tabla th,.resolucion-comite .miembros-tabla td {vertical-align:middle}
    .resolucion-comite .cab-miembro {background:#eee;text-align:center}
    .resolucion-comite .cargo {font-weight:normal;padding-left:3mm;height:8mm}
    .resolucion-comite .miembro,.resolucion-comite .miembro-dep {font-size:8pt}
    .resolucion-comite .legal {font-size:8pt;color:#153dad;height:32mm}
    .resolucion-comite .parrafo {text-align:justify;line-height:1.15;padding:1mm}
    .resolucion-comite .observaciones {height:5mm}
    .resolucion-comite .firma {height:29mm}
    .resolucion-comite tr {break-inside:avoid}
    .den-convocatoria td {line-height:1.2;height:calc(5lh + 6px)}
    nav.conformacion #cerrar {background:#841c2d;color:white;border:1px solid #631523}
    .titulo-comite {height:calc(2lh + 20px);display:grid;place-items:center;padding-inline:3em}
    .titulo-comite small {font-size:7pt;bottom:auto;top:50%;transform:translateY(-50%)}
    .miembro-comite {height:calc(2.4em + 6px);line-height:1.2}
    .titulo-dec {min-height:calc(2lh + 20px);display:grid;place-items:center;text-align:center;padding-inline:2em}
    .miembro-dec {height:calc(2 * 1.2em + 6px);line-height:1.2}
    .au {font: bold 8pt Arial,sans-serif;border:1px solid black}
    .au header {background:#00afe3;font-size:11pt;padding:2mm 12mm}
    .au header small {font-size:7pt}
    .au h2 {background:#93e5f7;font-size:11pt;padding:3mm}
    .au th {background:#93e5f7}
    .au td,.au th {padding:1.1mm .7mm}
    .au .derecha {text-align:right}
    .au .banda {background:linear-gradient(white,#aaa);font-size:10pt}
    .au .parrafo {font-weight:normal;text-align:justify;padding:2mm 1mm}
    .au .firma {height:32.5mm}
    .au .den {height:15mm}
    .au .destinatario {white-space:pre-line}
    .au .destinatario p {margin:5mm 0 0}
    .au .miembro {height:6mm}
    .au .centro th {text-align:center}
    </style><nav${conformacion ? ' class="conformacion"' : ''}>Vista previa · ${esc(codigo)} <button id="imprimir">Imprimir / Guardar PDF</button><button id="cerrar">Cerrar</button></nav>${paginas.map((p,i)=>`<article${anexo?' class="anexo03"': conformacion ? ' class="resolucion-comite"' : !au && i===0 ? ' class="solicitud-dec"' : ''}><main><section>${p}</section></main><footer>${i+1} de ${paginas.length}</footer></article>`).join('')}</html>`);
  doc.close();
  function ajustar() {
    for(const main of doc.querySelectorAll('main')) {
      const section=main.firstElementChild;
      section.style.zoom='1';
      if(section.offsetHeight>main.clientHeight) section.style.zoom=String((main.clientHeight-2)/section.offsetHeight);
    }
  }
  ajustar();
  ventana.onbeforeprint=ajustar;
  doc.getElementById('imprimir').onclick=()=>{ajustar();ventana.focus();ventana.print();};
  doc.getElementById('cerrar').onclick=()=>previa.close();
  return true;
}

function hojaSolicitudAU({titulo,tramite,oficio,solicitud,expediente,iniciales,esc,fecha,fechaRecepcion,rotulo = 'CARTA N°'}) {
  const area = String(solicitud.area ?? '');
  const separador = /\s-\s*|-\s+/.test(area) ? /(\s-|-(?=\s))[ \t]*(?=\S)/ : /(-)(?=\S)/;
  const destinatario = area.replace(separador, '$1\n');
  const numeral = (n, filas) => `<th class="num" rowspan="${filas}">${n}</th>`;
  const valores = ['Primer miembro:', 'Suplente:', 'Segundo miembro:', 'Suplente:']
    .map(cargo => `<tr class="miembro"><th>${cargo}</th><td colspan="2"></td><td></td><td></td></tr>`).join('');
  return `<div class="au">
    <header>${titulo}<small>${esc(iniciales)}</small></header><h2>${esc(tramite)}</h2>
    <table><colgroup><col style="width:4.5%"><col style="width:20.5%"><col style="width:14.5%"><col style="width:20.5%"><col style="width:12.5%"><col style="width:27.5%"></colgroup>
    <tr>${numeral(1,3)}<th rowspan="3">DATOS DEL DOCUMENTO</th><th colspan="3" class="derecha">${esc(rotulo)}</th><td>${esc(oficio)}</td></tr>
    <tr><th colspan="3" class="derecha">REFERENCIA</th><td>${esc(expediente.nro_rq)}</td></tr>
    <tr><th colspan="3" class="derecha">Fecha</th><td class="centro">${esc(fecha(solicitud.fecha))}</td></tr>
    <tr><td colspan="6" class="destinatario">${esc(destinatario)}<p>Presente. -</p></td></tr>
    <tr><th colspan="2">ASUNTO:</th><td colspan="4">SOLICITA PROPUESTA PARA CONFORMACIÓN DE MIEMBROS PARA INTEGRAR EL COMITÉ.</td></tr>
    <tr><td colspan="6">Es grato dirigirme a Ud., con la finalidad de que se sirva alcanzar la propuesta de miembros para integrar el Comité para dar continuidad al Procedimiento de Selección:</td></tr>
    <tr><th colspan="6" class="banda">DATOS DEL PROCEDIMIENTO DE SELECCIÓN</th></tr>
    <tr>${numeral(2,4)}<th colspan="2">Denominación de la Convocatoria</th><td colspan="3" class="den">${esc(expediente.denominacion)}</td></tr>
    <tr><th colspan="2">Tipo de Procedimiento de Selección</th><td colspan="3">${esc(tramite)}</td></tr>
    <tr><th rowspan="2" class="centro">Requerimiento</th><th>Nro Req, Exp</th><td colspan="3">${esc(expediente.nro_rq)}</td></tr>
    <tr><th>Fecha Recepción:</th><td colspan="3">${esc(fechaRecepcion)}</td></tr>
    <tr>${numeral(3,2)}<th colspan="5">BASE LEGAL</th></tr>
    <tr><td colspan="5" class="parrafo">El numeral 52.1 del artículo 52 de la Ley N° 32069 – Ley General de Contrataciones Públicas, establece que “Los procedimientos competitivos están a cargo de evaluadores, los cuales pueden ser compradores públicos de la dependencia encargada de las contrataciones, comités o jurados, conforme a los requisitos, condiciones y excepciones establecidas en el reglamento”.<br>De acuerdo al literal b) del numeral 56.1 del artículo 56 del Reglamento de la Ley General de Contrataciones Públicas, aprobado mediante Decreto Supremo N° 009-2025-EF, establece que “Comité: conformado por tres integrantes de los cuales al menos uno es comprador público de la DEC y uno es experto o profesional que cuente con conocimiento técnico y/o experiencia en el objeto de contratación”.</td></tr>
    <tr>${numeral(4,2)}<th colspan="5">SOLICITUD DE PROPUESTA</th></tr>
    <tr><td colspan="5" class="parrafo">En tal sentido, sírvase usted alcanzar la propuesta de dos miembros para integrar el Comité con su respectivo suplente, los mismos que deben tener conocimiento técnico del objeto de la convocatoria bajo su entera responsabilidad, para lo cual debe precisar los siguientes datos:</td></tr>
    <tr><th colspan="6" class="banda">PROPUESTA DE MIEMBROS DEL COMITÉ</th></tr>
    <tr>${numeral(5,7)}<th colspan="5">PROPUESTA DE MIEMBRO(S) TITULAR(ES) Y SUPLENTE(S)</th></tr>
    <tr><th colspan="5">Sobre la base del pedido formulado por la dependencia encargada de las contrataciones, se propone lo siguiente:</th></tr>
    <tr class="centro"><th></th><th colspan="2">INTEGRANTE</th><th>N° DNI</th><th>DEPENDENCIA</th></tr>${valores}
    <tr>${numeral(6,2)}<td colspan="5" class="firma"></td></tr>
    <tr><th colspan="5" class="centro">NOMBRE, DENOMINACIÓN DEL CARGO Y FIRMA DEL JEFE DE LA DEPENDENCIA ENCARGADA DE LAS CONTRATACIONES</th></tr>
    </table></div>`;
}

function hojaAnexo03(nombre,dni,fecha) {
  return `<h1>ANEXO N° 3</h1><h2>CONSENTIMIENTO PARA EL TRATAMIENTO DE DATOS PERSONALES</h2>
  <p>Con la finalidad de dar cumplimiento a la Ley N° 29733, Ley de Protección de Datos Personales y su Reglamento, aprobado por Decreto Supremo N° 016-2024-JUS, relativa a la protección de la información de las personas en lo que respecta al tratamiento de datos personales y su consentimiento, siguiendo las recomendaciones e instrucciones emitidas por la Autoridad Nacional de Datos Personales.</p>
  <p>SE INFORMA:</p><ul>
  <li>Los datos de carácter personal solicitados y facilitados por usted, son incorporados en los bancos de datos personales pertenecientes al Organismo Especializado para las Contrataciones Públicas Eficientes (en adelante OECE) como único destinatario.</li>
  <li>Solo son solicitados aquellos datos estrictamente necesarios para prestar adecuadamente los servicios solicitados al OECE o en el cumplimiento de las funciones de la entidad contratante establecidas en el artículo 11 de la Ley N° 32069, Ley General de Contrataciones Públicas, puede ser necesario recoger datos de contacto de terceros, tales como tutores, o personas a cargo designadas por los mismos.</li>
  <li>Todos los datos recogidos cuentan con el compromiso de confidencialidad, con las medidas de seguridad establecidas legalmente, y bajo ningún concepto son cedidos o tratados por terceras personas, físicas o jurídicas, sin el previo consentimiento del ciudadano, tutor o representante legal, salvo en aquellos casos en los que su uso sea imprescindible para el cumplimiento de las funciones de la entidad y en obligación legal de ser comunicado.</li>
  <li>Los nombres y apellidos de los usuarios activos de las entidades contratantes son publicados en la Plataforma Única del Estado Peruano GOB.PE/OECE, con la finalidad de informar a los mismos.</li>
  <li>Una vez finalizada la actualización en el SEACE de los datos del ciudadano, éstos son archivados y conservados con la confidencialidad y seguridad de la información definida por la normatividad de la materia.</li></ul>
  <p>Asimismo, señalo haber sido informado de la Política de Privacidad del OECE que incluye la posibilidad de ejercer los derechos de acceso, rectificación, cancelación y oposición (ARCO) y derecho de información, indicándolo por escrito a través de los canales formales para su presentación. Dicha política se encuentra publicada en el portal institucional del OECE.</p>
  <p>Manifiesto mi consentimiento al tratamiento de mis datos personales, ante la información comunicada.</p>
  <p><b>FIRMA DE AUTORIZACIÓN:</b></p><p>Nombre y apellidos del ciudadano: <u>${nombre}</u></p><p>DNI: <u>${dni}</u></p>
  <p class="firma-anexo">FIRMA DIGITAL O MANUSCRITA<sup>1</sup>: ______________________________</p>
  <p class="fecha-anexo">${fecha}</p>
  <div class="nota-anexo"><sup>1</sup> Firmar digitalmente si cuenta con Certificado digital, emitido por una entidad autorizada o acreditada según la normativa de firmas y certificados digitales, caso contrario, realizar la firma manuscrita.</div>`;
}

function hojaSolicitudDEC({tramite,oficio,rotulo,solicitud,expediente,importe,iniciales,fecha,esc,legal}) {
  const celda=(valor,clase='')=>`<td${clase?` class="${clase}"`:''}>${esc(valor)}</td>`;
  const num=(n,filas=1)=>`<th class="num" rowspan="${filas}">${n}</th>`;
  const banda=(texto)=>`<th colspan="5" class="banda">${texto}</th>`;
  const miembro=(i,cargo)=>`<tr><th class="cargo">${cargo}</th>${celda([solicitud['integrante_'+i],solicitud['dni_'+i]].filter(Boolean).join(' - '),'centro')}${celda(solicitud['dependencia_'+i],'centro')}</tr>`;
  const partes=String(importe??'');
  return `<header>SOLICITUD Y PROPUESTA DE MIEMBROS PARA INTEGRAR EL COMITÉ <small>${esc(iniciales)}</small></header>
  <h2>${esc(tramite)}</h2><h3>SOLICITUD DE MIEMBROS DEL COMITÉ</h3>
  <aside>(PARA SER LLENADO POR LA DEPENDENCIA ENCARGADA DE LAS CONTRATACIONES DE LA ENTIDAD)</aside>
  <table><colgroup><col style="width:4.65%"><col style="width:4.65%"><col style="width:28.85%"><col style="width:18.65%"><col style="width:16.95%"><col style="width:26.25%"></colgroup>
  <tr>${num(1,3)}<th colspan="2" rowspan="3">DATOS DEL DOCUMENTO</th><th class="derecha detalle">${esc(rotulo)}</th><td colspan="2" class="dato">${esc(oficio)}</td></tr>
  <tr><th class="derecha detalle">REFERENCIA:</th><td colspan="2" class="dato">${esc(solicitud.referencia)}</td></tr>
  <tr><th class="derecha detalle">Fecha</th><td colspan="2" class="centro dato">${esc(fecha(solicitud.fecha))}</td></tr>
  <tr>${num(2)}<th colspan="2">DEPENDENCIA A LA CUAL SE SOLICITA LA PROPUESTA</th><td colspan="3" class="centro dato">${esc(solicitud.destino)}</td></tr>
  <tr>${num(3)}<th colspan="2">DEPENDENCIA QUE SOLICITA LA PROPUESTA</th><td colspan="3" class="centro dato">${esc(solicitud.solicitante)}</td></tr>
  <tr>${num(4,6)}${banda('DATOS DEL PROCEDIMIENTO DE SELECCIÓN')}</tr>
  <tr class="denominacion"><th>4.1</th><th>DENOMINACIÓN DE LA CONVOCATORIA</th><td colspan="3">${esc(expediente.denominacion)}</td></tr>
  <tr><th rowspan="2">4.2</th><th colspan="4" class="banda">TIPO DE PROCEDIMIENTO DE SELECCIÓN</th></tr>
  <tr><td colspan="4" class="centro tipo">${esc(tramite.split(' N° ')[0])}</td></tr>
  <tr><th>4.3</th><th>NOMENCLATURA DEL PROCEDIMIENTO</th><td colspan="3" class="centro dato">${esc(tramite)}</td></tr>
  <tr><th>4.4</th><th>CUANTÍA DE LA CONTRATACIÓN</th><th colspan="2" class="derecha">CUANTÍA:</th>${celda(partes,'centro dato')}</tr>
  <tr>${num(5,2)}${banda('PROPUESTA DE LA DEPENDENCIA ENCARGADA DE LAS CONTRATACIONES DE LA ENTIDAD')}</tr>
  <tr><td colspan="5" class="miembros-celda"><table class="miembros-tabla"><colgroup><col style="width:21.5%"><col style="width:51.2%"><col style="width:27.3%"></colgroup>${miembro(0,'Presidente Público Titular')}${miembro(1,'Comprador Público Suplente')}</table></td></tr>
  <tr>${num(6,2)}${banda('SOLICITUD DE PROPUESTA')}</tr>
  <tr><td colspan="5" class="parrafo">Por medio de la presente, se solicita proponer a los miembros que van a integrar el comité, de los cuales al menos uno es comprador público de la DEC y uno es experto o profesional que cuente con conocimiento técnico y/o experiencia en el objeto de contratación, se debe proponer también a los miembros suplentes, precisando a qué titular reemplazará en caso de ausencia.</td></tr>
  <tr>${num(7,2)}${banda('BASE LEGAL')}</tr><tr><td colspan="5" class="legal parrafo">${esc(legal)}</td></tr>
  <tr>${num(8,2)}${banda('OBSERVACIONES')}</tr><tr><td colspan="5" class="observaciones">&nbsp;</td></tr>
  <tr>${num(9,2)}<td colspan="5" class="firma"></td></tr>
  <tr><th colspan="5" class="centro">NOMBRE, DENOMINACIÓN DEL CARGO Y FIRMA DEL JEFE DE LA DEPENDENCIA ENCARGADA DE LAS CONTRATACIONES</th></tr>
  </table>`;
}

function hojaResolucionComite({tramite,oficio,rotulo,solicitud,expediente,importe,fecha,fechaRecepcion,esc,legal,legal59,iniciales}) {
  const num=(n,filas=1)=>`<th class="num" rowspan="${filas}">${n}</th>`;
  const banda=t=>`<th colspan="3" class="banda">${t}</th>`;
  const sub=(n,t)=>`<th><span class="subnum">${n}</span>${t}</th>`;
  const miembros=(indices,cargos,conCabecera)=>`<table class="miembros-tabla"><colgroup><col style="width:23.4%"><col style="width:48.2%"><col style="width:28.4%"></colgroup>
  ${conCabecera?'<tr><th class="centro cab-miembro">CARGO</th><th class="centro cab-miembro">NOMBRES Y APELLIDOS</th><th class="centro cab-miembro">DEPENDENCIA</th></tr>':''}
  ${indices.map((i,j)=>`<tr><th class="cargo">${cargos[j]}</th><td class="miembro">${esc([solicitud['integrante_'+i],solicitud['dni_'+i]].filter(Boolean).join(' - '))}</td><td class="miembro-dep">${esc(solicitud['dependencia_'+i])}</td></tr>`).join('')}</table>`;
  return `<header>DESIGNACIÓN DE COMITÉ<small>${esc(iniciales)}</small></header><h2>${esc(tramite)}</h2>
  <table class="resolucion-tabla"><colgroup><col style="width:5.8%"><col style="width:43%"><col style="width:24.5%"><col style="width:26.7%"></colgroup>
  <tr>${num(1,2)}<th rowspan="2">DATOS DEL DOCUMENTO</th><th class="derecha">${esc(rotulo)}</th><td class="dato codigo-resolucion">${String(oficio).match(/^\d+/)?.[0] ? '<span class="numero-resolucion">'+esc(String(oficio).match(/^\d+/)[0])+'</span>'+esc(String(oficio).replace(/^\d+/,'')) : esc(oficio)}</td></tr>
  <tr><th class="derecha">Fecha</th><td class="centro dato">${esc(fecha(solicitud.fecha))}</td></tr>
  <tr>${num(2,6)}${banda('DATOS DEL PROCEDIMIENTO DE SELECCIÓN:')}</tr>
  <tr><td colspan="3" class="tipo centro">${esc(tramite.split(' N° ')[0])}</td></tr>
  <tr>${sub('2.2','OBJETO CONTRACTUAL')}<td colspan="2" class="centro dato">${esc(({BIEN:'BIENES','SERVICIO EN GENERAL':'SERVICIOS EN GENERAL',OBRA:'OBRAS'})[expediente.objeto_contractual] || expediente.objeto_contractual)}</td></tr>
  <tr class="denominacion">${sub('2.3','DENOMINACIÓN DE LA CONVOCATORIA')}<td colspan="2" class="texto-largo">${esc(expediente.denominacion)}</td></tr>
  <tr>${sub('2.4','CUANTÍA DE LA CONTRATACIÓN')}<th class="derecha">CUANTÍA:</th><td class="centro dato cuantia">${esc(importe)}</td></tr>
  <tr>${sub('2.5','NÚMERO DE REFERENCIA DEL PAC')}<td colspan="2" class="centro">${esc(expediente.nro_ref_pac)}</td></tr>
  <tr class="area"><th>3</th><th>ÁREA USUARIA</th><td colspan="2" class="texto-largo">${esc(expediente.area_usuaria || expediente.denominacion)}</td></tr>
  <tr>${num(4,2)}<th rowspan="2">DATOS DEL REQUERIMIENTO</th><th class="derecha">Número</th><td class="centro dato">${esc(expediente.nro_rq)}</td></tr>
  <tr><th class="derecha">Fecha de Recepción</th><td class="centro dato">${esc(fechaRecepcion)}</td></tr>
  <tr>${num(5,2)}${banda('DATOS DE LOS MIEMBROS TITULARES DEL COMITÉ DE SELECCIÓN')}</tr>
  <tr><td colspan="3" class="miembros-celda">${miembros([0,2,4],['Presidente','Primer Miembro','Segundo Miembro'],true)}</td></tr>
  <tr>${num(6,2)}${banda('DATOS DE LOS MIEMBROS SUPLENTES DEL COMITÉ DE SELECCIÓN')}</tr>
  <tr><td colspan="3" class="miembros-celda">${miembros([1,3,5],['Suplente del Presidente','Suplente del Primer Miembro','Suplente del Segundo Miembro'],false)}</td></tr>
  <tr>${num(7,2)}${banda('BASE LEGAL')}</tr>
  <tr><td colspan="3" class="legal parrafo">${esc(legal)}<br><br>${esc(legal59)}</td></tr>
  <tr>${num(8,2)}${banda('OBSERVACIONES')}</tr>
  <tr><td colspan="3" class="observaciones">&nbsp;</td></tr>
  <tr>${num(9,2)}${banda('DECISIÓN QUE SE ADOPTA')}</tr>
  <tr><td colspan="3" class="parrafo">Procédase a designar a los miembros titulares y suplentes del procedimiento mencionado en el numeral 2, de acuerdo con el detalle de los numerales 5 (titulares) y 6 (suplentes) del presente documento.</td></tr>
  <tr>${num(10,2)}<td colspan="3" class="firma"></td></tr>
  <tr><th colspan="3" class="centro">NOMBRE, DENOMINACIÓN DEL CARGO Y FIRMA DEL FUNCIONARIO COMPETENTE</th></tr>
  </table>`;
}
