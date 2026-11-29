(() => {
  const ventana = $('cert');
  const formulario = $('cert-form');
  const campos = formulario.elements;
  const selector = $('cert-opciones');
  let registro, datos, editando, esperando;

  function controlesCert() {
    for (const campo of formulario.querySelectorAll('input,textarea')) campo.readOnly = !editando || esperando;
    for (const boton of formulario.querySelectorAll('[data-lista]')) boton.disabled = !editando || esperando;
    $('cert-modo').textContent = esperando ? 'Procesando…' : editando ? 'Edición' : 'Solo lectura';
    $('cert-nuevo').disabled = esperando || editando || !datos || !!datos.solicitud;
    $('cert-editar').disabled = esperando || editando || !datos?.solicitud;
    $('cert-guardar').disabled = esperando || !editando;
    $('cert-imprimir').disabled = esperando || editando || !datos?.solicitud;
    for (const boton of ventana.querySelectorAll('[data-cerrar]')) boton.disabled = esperando;
  }
  function llenar(solicitud) {
    for (const campo of formulario.querySelectorAll('input,textarea')) campo.value = solicitud?.[campo.name] ?? '';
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
  for (const boton of formulario.querySelectorAll('[data-lista]')) {
    boton.onclick = () => {
      const nombre = boton.dataset.lista;
      const opciones = nombre === 'nomenclatura' ? datos.nomenclaturas : datos.dependencias;
      $('cert-lista-titulo').textContent = boton.getAttribute('aria-label');
      const lista = $('cert-lista');
      lista.replaceChildren();
      for (const valor of opciones) {
        const opcion = document.createElement('button');
        opcion.textContent = valor;
        opcion.onclick = () => { campos[nombre].value = valor; selector.close(); campos[nombre].focus(); };
        lista.append(opcion);
      }
      if (!opciones.length) lista.textContent = 'Sin opciones registradas. Puede escribir el valor en el formulario.';
      selector.showModal();
    };
  }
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