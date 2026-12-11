(() => {
  const ventana = $('cert');
  const formulario = $('cert-form');
  const campos = formulario.elements;
  const selector = $('cert-opciones');
  let registro, datos, editando, esperando;

  let oficial = false;
  const tituloOficial = 'SOLICITUD Y PROPUESTA PARA DESIGNAR OFICIAL DE COMPRAS';
  const combos = [...formulario.querySelectorAll('select')];
  function opcionesCert() {
    for (const combo of combos) {
      const anterior = combo.value;
      const opciones = combo.name === 'nomenclatura' ? datos.nomenclaturas : datos.dependencias;
      combo.replaceChildren(new Option('Seleccione…',''), ...opciones.map(nombre => new Option(nombre, nombre)));
      combo.value = anterior;
    }
  }
  function controlesCert() {
    for (const campo of formulario.querySelectorAll('input,textarea')) campo.readOnly = !editando || esperando;
    for (const combo of combos) combo.disabled = !editando || esperando;
    for (const boton of formulario.querySelectorAll('[data-lista]')) boton.disabled = esperando || !datos;
    $('cert-modo').textContent = esperando ? 'Procesando…' : editando ? 'Edición' : 'Solo lectura';
    $('cert-nuevo').disabled = esperando || editando || !datos || !!datos.solicitud;
    const nueva = editando && !datos?.solicitud;
    $('cert-editar').textContent = nueva ? 'Cancelar' : 'Editar';
    $('cert-editar').disabled = esperando || (!nueva && (editando || !datos?.solicitud));
    $('cert-guardar').disabled = esperando || !editando;
    $('cert-imprimir').disabled = esperando || editando || !datos?.solicitud;
    $('oc-designacion').hidden = !oficial;
    $('oc-anexo').hidden = !oficial;
    $('oc-anexo').disabled = esperando || !datos;
    $('oc-designacion').disabled = !oficial || $('cert-imprimir').disabled;
    for (const boton of ventana.querySelectorAll('[data-cerrar]')) boton.disabled = esperando;
  }
  function llenar(solicitud) {
    for (const campo of formulario.querySelectorAll('input,textarea,select')) {
      const valor = solicitud?.[campo.name] ?? '';
      if (oficial && campo.name === 'nomenclatura' && valor && !datos.nomenclaturas.includes(valor)) {
        const historica = new Option(valor, valor);
        historica.disabled = true;
        campo.add(historica);
      }
      campo.value = campo.tagName === 'SELECT' && valor ? [...campo.options].find(o => o.value.toUpperCase() === valor.toUpperCase())?.value ?? '' : valor;
    }
  }
  async function consultar(ficha = null) {
    const respuesta = await db.rpc(oficial ? 'solicitud_oficial_expediente' : 'certificacion_expediente', {token, registro, ficha, revision:datos?.solicitud?.version ?? null});
    if (respuesta.error) throw respuesta.error;
    return respuesta.data;
  }
  $('abrir-cert').onclick = () => abrirSolicitud(false);
  ventana.addEventListener('abrir-oficial', () => abrirSolicitud(true));
  async function abrirSolicitud(esOficial) {
    if (!actual || modo !== 'consulta') return;
    oficial = esOficial;
    ventana.classList.toggle('solicitud-oficial', oficial);
    $('propuesta-oficial').hidden = !oficial;
    $('propuesta-oficial').disabled = !oficial;
    $('cert-titulo').textContent = oficial ? tituloOficial : 'Solicitud de Certificación';
    const formato = oficial ? formatoOficial(datos.solicitud, designacion) : formatoCertificacion(actual, datos.solicitud, panel);
    abrirPrevia(designacion ? 'Designación de Oficial de Compras' : $('cert-titulo').textContent, formato, oficial ? 'Carta' : 'A4');
  }
  previa.addEventListener('acta-bases', evento => abrirPrevia(evento.detail.titulo, evento.detail, 'A4'));
  function abrirPrevia(titulo, formato, papel) {
    $('previa-titulo').textContent = 'Vista previa · ' + titulo;
    $('previa-informe').nextElementSibling.textContent = 'Revisa el formato y presiona Imprimir / Guardar PDF. Usa papel ' + papel + ' en orientación vertical.';
    hoja.title = titulo;
    urlFormato = URL.createObjectURL(new Blob([formato.html], {type:'text/html;charset=utf-8'}));
    $('previa-informe').textContent = 'Documento N° ' + formato.informe;
    $('previa-abrir').href = urlFormato;
    $('previa-imprimir').disabled = true;
    hoja.onload = () => { if (urlFormato && hoja.contentDocument?.querySelector('.papel')) $('previa-imprimir').disabled = false; };
    hoja.src = urlFormato;
    previa.showModal();
  };
  $('previa-imprimir').onclick = () => {
    hoja.contentWindow.focus();
    hoja.contentWindow.print();
  };
  $('previa-x').onclick = $('previa-volver').onclick = () => previa.close();
  previa.onclose = () => {
    hoja.onload = null;
    hoja.removeAttribute('src');
    $('previa-abrir').removeAttribute('href');
    if (urlFormato) URL.revokeObjectURL(urlFormato);
    urlFormato = null;
  };
  const entidadAlta = $('cert-alta-entidad');
  const nombreAlta = $('cert-alta-nombre');
  const avisoAlta = $('cert-alta-aviso');
  let campoAlta, tipoAlta, elegido, filasAlta = [], modoAlta = 'consulta', ocupadoAlta = false;
  let aprobacion = null;
  function controlesAlta() {
    const lectura = modoAlta === 'consulta';
    entidadAlta.disabled = ocupadoAlta;
    nombreAlta.disabled = ocupadoAlta || lectura;
    $('catalogo-nuevo').disabled = ocupadoAlta;
    $('cert-alta-guardar').disabled = ocupadoAlta || lectura;
    $('cert-alta-guardar').textContent = modoAlta === 'editar' ? 'Actualizar' : 'Guardar';
    $('catalogo-editar').disabled = $('catalogo-eliminar').disabled = ocupadoAlta || !elegido || !lectura;
    $('cert-volver').disabled = ocupadoAlta;
  }
  function seleccionarAlta(item) {
    elegido = item;
    modoAlta = 'consulta';
    nombreAlta.value = item?.nombre ?? '';
    for (const fila of $('catalogo-filas').rows) fila.setAttribute('aria-selected', String(fila.dataset.id === String(item?.id)));
    controlesAlta();
  }
  function mostrarGridAlta(id) {
    const cuerpo = $('catalogo-filas');
    cuerpo.replaceChildren();
    for (const item of filasAlta) {
      const fila = cuerpo.insertRow();
      fila.dataset.id = item.id;
      const boton = document.createElement('button');
      boton.type = 'button'; boton.textContent = item.nombre;
      boton.onclick = () => { if (!ocupadoAlta) { avisoAlta.textContent = ''; seleccionarAlta(item); } };
      fila.insertCell().append(boton);
    }
    if (aprobacion) {
      for (let i = filasAlta.length; i < 4; i++) {
        const fila = cuerpo.insertRow();
        fila.setAttribute('aria-hidden', 'true');
        fila.insertCell();
      }
    }
    seleccionarAlta(filasAlta.find(item=>item.id === id) ?? null);
  }
  async function gestionarAlta(accion) {
    if (ocupadoAlta) return;
    const previo = elegido;
    const valor = nombreAlta.value.trim();
    if ((accion === 'crear' || accion === 'editar') && !valor) { avisoAlta.textContent = 'Ingrese un nombre.'; return; }
    const entidad = entidadAlta.value;
    ocupadoAlta = true; controlesAlta();
    avisoAlta.textContent = '';
    try {
      const parametros = {token,entidad,accion,registro:previo?.id ?? null,anterior:previo?.nombre ?? null,valor};
      const {data,error} = aprobacion && tipoAlta === 'nomenclatura'
        ? await db.rpc('gestionar_nomenclatura_conformacion', parametros)
        : !aprobacion && oficial && tipoAlta === 'nomenclatura'
        ? await db.rpc('gestionar_nomenclatura_dec', parametros)
        : await db.rpc('gestionar_catalogo_certificacion', {...parametros,tipo:tipoAlta});
      if (error) throw error;
      filasAlta = data.filas;
      if (aprobacion) {
        if (data.entidades?.length) {
          entidadAlta.replaceChildren(...data.entidades.map(e => new Option(e.nombre + ' · ' + e.ruc, e.ruc)));
          entidadAlta.value = entidad;
        }
        if (entidad === panel.ruc) aprobacion.actualizar(filasAlta, accion === 'crear' ? data.id : null);
      } else if (entidad === datos.ruc) {
        const nombres = filasAlta.map(i=>i.nombre);
        const clave = tipoAlta === 'nomenclatura' ? 'nomenclaturas' : 'dependencias';
        const camposTipo = tipoAlta === 'nomenclatura' ? ['nomenclatura'] : ['destino','solicitante'];
        const seleccion = camposTipo.map(c=>campos[c].value);
        const nuevo = filasAlta.find(i=>i.id === data.id)?.nombre;
        datos[clave] = nombres;
        if (accion === 'editar' && datos.solicitud && nuevo !== previo.nombre) {
          const usados = camposTipo.filter(c=>datos.solicitud[c]?.toUpperCase() === previo.nombre.toUpperCase());
          if (oficial && tipoAlta === 'dependencia' && datos.solicitud.oficial_dependencia === previo.nombre) datos.solicitud.oficial_dependencia = nuevo;
          if (usados.length && !oficial) datos.solicitud.version++;
          for (const c of usados) datos.solicitud[c] = nuevo;
        }
        opcionesCert();
        camposTipo.forEach((c,i)=>{
          if (accion === 'editar' && seleccion[i] === previo.nombre) campos[c].value = nuevo;
        });
        if (editando && accion === 'crear') campos[campoAlta].value = nuevo;
      }
      mostrarGridAlta(accion === 'eliminar' ? null : data.id);
      avisoAlta.textContent = {crear:'Registro guardado.',editar:'Registro actualizado.',eliminar:'Registro eliminado.',listar:filasAlta.length ? '' : 'Esta entidad aún no tiene registros.'}[accion];
    } catch (error) {
      avisoAlta.textContent = error.code === '23503' && accion === 'eliminar' ? 'Este registro ya se usa en una solicitud.' :
        error.code === '23505' ? 'Ya existe ese nombre en esta entidad.' :
        error.code === '40001' ? 'El registro cambió. Vuelva a abrir el catálogo.' : 'No se pudo completar la operación.';
    } finally { ocupadoAlta = false; controlesAlta(); }
  }
  async function cargarAlta() {
    filasAlta = []; mostrarGridAlta(null);
    await gestionarAlta('listar');
  }
  function abrirCatalogo(campo, entidades, ruc, origen = null) {
    aprobacion = origen;
    selector.classList.toggle('cuatro-filas', !!origen);
    campoAlta = campo;
    tipoAlta = campo === 'nomenclatura' ? 'nomenclatura' : 'dependencia';
    const nomen = tipoAlta === 'nomenclatura';
    $('cert-lista-titulo').textContent = nomen ? 'Nomenclaturas por entidad' : 'Dependencias por entidad';
    $('catalogo-columna').textContent = $('cert-alta-etiqueta').textContent = nomen ? 'Nomenclatura' : 'Nombre de la dependencia';
    nombreAlta.maxLength = origen && nomen ? 150 : 500;
    entidadAlta.replaceChildren(...entidades.map(e => new Option(e.nombre + ' · ' + e.ruc, e.ruc)));
    entidadAlta.value = ruc;
    selector.showModal();
    cargarAlta();
  }
  selector.addEventListener('catalogo-aprobacion', ({detail}) => {
    abrirCatalogo(detail.campo, [{nombre:panel.entidad, ruc:panel.ruc}], panel.ruc, detail);
  });
  for (const boton of formulario.querySelectorAll('[data-lista]')) {
    boton.onclick = () => abrirCatalogo(boton.dataset.lista, datos.entidades_catalogo, datos.ruc);
  }
  entidadAlta.onchange = cargarAlta;
  $('catalogo-nuevo').onclick = () => { seleccionarAlta(null); modoAlta = 'crear'; avisoAlta.textContent = ''; controlesAlta(); nombreAlta.focus(); };
  $('catalogo-editar').onclick = () => { modoAlta = 'editar'; avisoAlta.textContent = ''; controlesAlta(); nombreAlta.focus(); };
  $('cert-alta').onsubmit = e => { e.preventDefault(); if (modoAlta !== 'consulta') gestionarAlta(modoAlta); };
  $('catalogo-eliminar').onclick = () => { if (elegido && confirm('¿Eliminar «' + elegido.nombre + '» de esta entidad?')) gestionarAlta('eliminar'); };
  selector.oncancel = e => { if (ocupadoAlta) e.preventDefault(); };
  $('cert-volver').onclick = () => selector.close();
  formulario.onsubmit = async evento => {
    evento.preventDefault();
    if (!editando || esperando || !formulario.reportValidity()) return;
    if (oficial && !datos.solicitud && !confirm('¿Deseas guardar la solicitud de designación de Oficial de Compras?')) return;
    const ficha = Object.fromEntries(new FormData(formulario));
    if (oficial) ficha.oficial_dependencia = datos.solicitud?.oficial_dependencia || ficha.solicitante;
    esperando = true; controlesCert();
    try {
      datos = await consultar(ficha);
      if (actual?.id === registro) {
        if (oficial) actual.tipo_evaluadores = datos.tipo_evaluadores;
        actual.etapa_seleccion = datos.etapa_seleccion;
        actual.fecha_estado = datos.fecha_estado;
        if (actual.version_ficha + 1 === datos.version_ficha) actual.version_ficha = datos.version_ficha;
        mostrar(actual);
        $('cert-codigo').textContent = codigoExpediente(actual);
      }
      opcionesCert();
      llenar(datos.solicitud);
      editando = false;
      $('cert-aviso').textContent = 'Solicitud guardada.';
    } catch (error) {
      $('cert-aviso').textContent = error.code === '40001' ? 'La solicitud cambió en otra sesión. Cierre y vuelva a abrirla.' : 'No se pudo guardar. Revise los campos y vuelva a intentarlo.';
    } finally { esperando = false; controlesCert(); }
  };
})();