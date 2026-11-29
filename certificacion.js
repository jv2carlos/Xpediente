(() => {
  const ventana = $('cert');
  const formulario = $('cert-form');
  const campos = formulario.elements;
  const selector = $('cert-opciones');
  let registro, datos, editando, esperando;

  const combos = [...formulario.querySelectorAll('select')];
  function opcionesCert() {
    for (const combo of combos) {
      const anterior = combo.value;
      const opciones = combo.name === 'nomenclatura' ? datos.nomenclaturas : datos.dependencias;
      combo.replaceChildren(new Option('Seleccione…',''), ...opciones.map(nombre => new Option(nombre,nombre)));
      combo.value = anterior;
    }
  }
  function controlesCert() {
    for (const campo of formulario.querySelectorAll('input,textarea')) campo.readOnly = !editando || esperando;
    for (const combo of combos) combo.disabled = !editando || esperando;
    for (const boton of formulario.querySelectorAll('[data-lista]')) boton.disabled = esperando || !datos;
    $('cert-modo').textContent = esperando ? 'Procesando…' : editando ? 'Edición' : 'Solo lectura';
    $('cert-nuevo').disabled = esperando || editando || !datos || !!datos.solicitud;
    $('cert-editar').disabled = esperando || editando || !datos?.solicitud;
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
    const respuesta = await db.rpc('certificacion_expediente', {token, registro, ficha, revision:datos?.solicitud?.version ?? null});
    if (respuesta.error) throw respuesta.error;
    return respuesta.data;
  }
  $('abrir-cert').onclick = async () => {
    if (!actual || modo !== 'consulta') return;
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
    llenar({informe:datos.informe_previo, fecha:datos.hoy});
    editando = true; controlesCert(); campos.informe.focus();
  };
  $('cert-editar').onclick = () => { editando = true; controlesCert(); campos.informe.focus(); };
  const previa = $('cert-previa');
  const hoja = $('previa-hoja');
  let urlFormato;
  $('cert-imprimir').onclick = () => {
    if (!datos?.solicitud || editando || esperando || actual?.id !== registro) return;
    const formato = formatoCertificacion(actual, datos.solicitud, panel);
    urlFormato = URL.createObjectURL(new Blob([formato.html], {type:'text/html;charset=utf-8'}));
    $('previa-informe').textContent = 'Informe N° ' + formato.informe;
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
  let campoAlta;
  let guardandoAlta = false;
  for (const boton of formulario.querySelectorAll('[data-lista]')) {
    boton.onclick = () => {
      campoAlta = boton.dataset.lista;
      const nomenclatura = campoAlta === 'nomenclatura';
      $('cert-lista-titulo').textContent = nomenclatura ? 'Crear nomenclatura' : 'Crear dependencia';
      $('cert-alta-etiqueta').textContent = nomenclatura ? 'Nomenclatura' : 'Nombre de la dependencia';
      $('cert-alta-entidad').replaceChildren(...datos.entidades_catalogo.map(e => new Option(e.nombre + ' · ' + e.ruc,e.ruc)));
      $('cert-alta-entidad').value = datos.ruc;
      $('cert-alta-nombre').value = '';
      $('cert-alta-aviso').textContent = '';
      selector.showModal();
      $('cert-alta-nombre').focus();
    };
  }
  selector.oncancel = e => { if (guardandoAlta) e.preventDefault(); };
  $('cert-alta').onsubmit = async e => {
    e.preventDefault();
    if (guardandoAlta) return;
    const entidad = $('cert-alta-entidad').value;
    const tipo = campoAlta === 'nomenclatura' ? 'nomenclatura' : 'dependencia';
    const valor = $('cert-alta-nombre').value.trim();
    if (!valor) { $('cert-alta-aviso').textContent = 'Ingrese un nombre.'; return; }
    guardandoAlta = true;
    for (const control of $('cert-alta').elements) control.disabled = true;
    try {
      const {data:nombre,error} = await db.rpc('crear_opcion_certificacion',{token,entidad,tipo,valor});
      if (error) throw error;
      if (entidad === datos.ruc) {
        const lista = tipo === 'nomenclatura' ? datos.nomenclaturas : datos.dependencias;
        if (!lista.includes(nombre)) lista.push(nombre);
        lista.sort((a,b)=>a.localeCompare(b,'es'));
        opcionesCert();
        if (editando) campos[campoAlta].value = nombre;
      }
      selector.close();
      $('cert-aviso').textContent = 'Opción guardada para ' + datos.entidades_catalogo.find(e => e.ruc === entidad).nombre + '.';
    } catch { $('cert-alta-aviso').textContent = 'No se pudo guardar la opción para la entidad seleccionada.'; }
    finally {
      guardandoAlta = false;
      for (const control of $('cert-alta').elements) control.disabled = false;
    }
  };
  $('cert-volver').onclick = () => selector.close();
  formulario.onsubmit = async evento => {
    evento.preventDefault();
    if (!editando || esperando || !formulario.reportValidity()) return;
    const ficha = Object.fromEntries(new FormData(formulario));
    esperando = true; controlesCert();
    try {
      datos = await consultar(ficha);
      llenar(datos.solicitud);
      editando = false;
      $('cert-aviso').textContent = 'Solicitud guardada.';
    } catch (error) {
      $('cert-aviso').textContent = error.code === '40001' ? 'La solicitud cambió en otra sesión. Cierre y vuelva a abrirla.' : 'No se pudo guardar. Revise los campos y vuelva a intentarlo.';
    } finally { esperando = false; controlesCert(); }
  };
})();