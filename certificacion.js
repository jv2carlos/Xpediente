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
    for (const boton of ventana.querySelectorAll('[data-cerrar]')) boton.disabled = esperando;
  }
  function llenar(solicitud) {
    for (const campo of formulario.querySelectorAll('input,textarea,select')) {
      const valor = solicitud?.[campo.name] ?? '';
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
    $('propuesta-oficial').hidden = !oficial;
    $('propuesta-oficial').disabled = !oficial;
    $('cert-titulo').textContent = oficial ? tituloOficial : 'Solicitud de Certificación';
    $('previa-titulo').textContent = 'Vista previa · ' + $('cert-titulo').textContent;
    formulario.querySelector('.cert-prevision').style.display = oficial ? 'none' : '';
    campos.informe.pattern = oficial ? '[0-9]{1,100}' : '.*';
    campos.informe.inputMode = oficial ? 'numeric' : 'text';
    registro = actual.id;
    datos = null;
    editando = false;
    esperando = true;
    llenar(null);
    $('cert-codigo').textContent = $('codigo').textContent;
    $('cert-den').value = actual.denominacion ?? '';
    $('cert-cuantia').value = actual.cuantia == null ? '' : moneda.format(actual.cuantia);
    $('cert-plazo').value = actual.plazo_entrega ?? '';
    $('cert-objeto').value = actual.objeto_contractual ?? '';
    $('cert-aviso').textContent = '';
    controlesCert();
    ventana.showModal();
    try {
      datos = await consultar();
      opcionesCert();
      llenar(datos.solicitud);
    } catch { $('cert-aviso').textContent = 'No se pudo cargar la solicitud. Cierre y vuelva a abrirla.'; }
    finally { esperando = false; controlesCert(); }
  };
  function cerrar() {
    if (!esperando && (!editando || confirm('¿Descartar los cambios de la solicitud?'))) ventana.close();
  }
  ventana.oncancel = evento => { evento.preventDefault(); cerrar(); };
  ventana.querySelectorAll('[data-cerrar]').forEach(boton => boton.onclick = cerrar);
  $('cert-nuevo').onclick = () => {
    llenar({informe:datos.informe_previo, fecha:datos.fecha_previa ?? datos.hoy});
    editando = true; controlesCert(); campos.informe.focus();
  };
  $('cert-editar').onclick = () => {
    if (editando && !datos.solicitud) {
      editando = false;
      llenar(null);
      $('cert-aviso').textContent = '';
      controlesCert();
      $('cert-nuevo').focus();
      return;
    }
    editando = true;
    controlesCert();
    campos.informe.focus();
  };
  function formatoOficial(sol) {
    const papel = document.createElement('main');
    papel.className = 'papel';
    const texto = (tag, valor) => {
      const elemento = document.createElement(tag);
      elemento.textContent = valor;
      papel.append(elemento);
    };
    const informe = [sol.informe, sol.fecha.slice(0,4), sol.nomenclatura].join('-');
    texto('h1', tituloOficial);
    texto('h2', $('cert-codigo').textContent);
    for (const [campo, valor] of [
      ['Documento N°', informe], ['Fecha', sol.fecha.split('-').reverse().join('-')],
      ['Dependencia destino', sol.destino], ['Dependencia que solicita', sol.solicitante],
      ['Denominación', actual.denominacion], ['Cuantía', $('cert-cuantia').value],
      ['Plazo de entrega', actual.plazo_entrega], ['Objeto', actual.objeto_contractual]
    ]) {
      if (campo === 'Dependencia destino') {
        const tabla = document.createElement('table');
        const titulo = tabla.insertRow().insertCell();
        titulo.colSpan = 3;
        titulo.textContent = $('propuesta-oficial').querySelector('thead th').textContent;
        const fila = tabla.insertRow();
        for (const dato of ['OFICIAL DE COMPRA',[sol.oficial_nombre,sol.oficial_dni].filter(Boolean).join(' - '),sol.oficial_dependencia]) fila.insertCell().textContent = dato || '';
        papel.append(tabla);
      }
      texto('h3',campo); texto('p',valor);
    }
    return {informe, html:'<!doctype html><html lang="es"><meta charset="utf-8"><title>Solicitud de Oficial de Compras</title><style>@page{size:A4 portrait;margin:20mm}body{font:11pt Arial;color:#172d3a}h1{font-size:16pt;text-align:center}h2{font-size:13pt}h3{margin:1em 0 .2em;font-size:10pt}p{margin:0;overflow-wrap:anywhere}table{width:100%;border-collapse:collapse;margin:12pt 0}td{border:1px solid black;padding:5pt;text-align:center}tr:first-child td,tr:nth-child(2) td:first-child{background:#fff2cc;font-weight:bold}tr:first-child td{text-align:left}</style>'+papel.outerHTML+'</html>'};
  }
  const previa = $('cert-previa');
  const hoja = $('previa-hoja');
  let urlFormato;
  $('cert-imprimir').onclick = () => {
    if (!datos?.solicitud || editando || esperando || actual?.id !== registro) return;
    const formato = oficial ? formatoOficial(datos.solicitud) : formatoCertificacion(actual, datos.solicitud, panel);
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
      const {data,error} = await db.rpc('gestionar_catalogo_certificacion',{token,entidad,tipo:tipoAlta,accion,registro:previo?.id ?? null,anterior:previo?.nombre ?? null,valor});
      if (error) throw error;
      filasAlta = data.filas;
      if (entidad === datos.ruc) {
        const nombres = filasAlta.map(i=>i.nombre);
        const clave = tipoAlta === 'nomenclatura' ? 'nomenclaturas' : 'dependencias';
        const camposTipo = tipoAlta === 'nomenclatura' ? ['nomenclatura'] : (oficial ? ['destino','solicitante','oficial_dependencia'] : ['destino','solicitante']);
        const seleccion = camposTipo.map(c=>campos[c].value);
        const nuevo = filasAlta.find(i=>i.id === data.id)?.nombre;
        datos[clave] = nombres;
        if (accion === 'editar' && datos.solicitud && nuevo !== previo.nombre) {
          const usados = camposTipo.filter(c=>datos.solicitud[c]?.toUpperCase() === previo.nombre.toUpperCase());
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
  for (const boton of formulario.querySelectorAll('[data-lista]')) {
    boton.onclick = () => {
      campoAlta = boton.dataset.lista;
      tipoAlta = campoAlta === 'nomenclatura' ? 'nomenclatura' : 'dependencia';
      const nomen = tipoAlta === 'nomenclatura';
      $('cert-lista-titulo').textContent = nomen ? 'Nomenclaturas por entidad' : 'Dependencias por entidad';
      $('catalogo-columna').textContent = $('cert-alta-etiqueta').textContent = nomen ? 'Nomenclatura' : 'Nombre de la dependencia';
      entidadAlta.replaceChildren(...datos.entidades_catalogo.map(e=>new Option(e.nombre + ' · ' + e.ruc,e.ruc)));
      entidadAlta.value = datos.ruc;
      selector.showModal(); cargarAlta();
    };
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
    const ficha = Object.fromEntries(new FormData(formulario));
    esperando = true; controlesCert();
    try {
      datos = await consultar(ficha);
      if (actual?.id === registro) {
        actual.etapa_seleccion = datos.etapa_seleccion;
        actual.fecha_estado = datos.fecha_estado;
        if (actual.version_ficha + 1 === datos.version_ficha) actual.version_ficha = datos.version_ficha;
        mostrar(actual);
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