(() => {
  const dialogo = $('aprobacion');
  const form = $('ap-form');
  const campos = form.elements;
  const editables = $('ap-campos');
  function llenarLista(lista, filas) {
    lista.replaceChildren(new Option('Seleccione…', ''), ...filas.map(item => new Option(item.nombre, item.id)));
  }
  for (const boton of form.querySelectorAll('[data-ap-alta]')) {
    boton.onclick = () => {
      const campo = boton.dataset.apAlta;
      const combo = campos[campo];
      $('cert-opciones').dispatchEvent(new CustomEvent('catalogo-aprobacion', {detail:{
        campo,
        actualizar(filas, creado) {
          const seleccionado = creado ?? combo.value;
          llenarLista(combo, filas);
          combo.value = String(seleccionado);
          if (combo.selectedIndex < 0) combo.selectedIndex = 0;
          datos.catalogos[campo] = filas;
        }
      }}));
    };
  }

  let datos, registro, editando = false, esperando = false;
  const aviso = $('ap-aviso'), confirmar = $('ap-confirmar');
  const listas = ['segmentacion','pagos','dependencia','nomenclatura'];
  function controles() {
    editables.disabled = !editando || esperando;
    $('ap-nuevo').textContent = editando ? 'Cancelar' : 'Nuevo';
    $('ap-nuevo').disabled = esperando || !datos || (!editando && datos.existe);
    $('ap-editar').disabled = esperando || editando || !datos?.existe;
    $('ap-guardar').disabled = esperando || !editando;
    $('ap-anexo').disabled = $('ap-imprimir').disabled = esperando || editando || !datos?.existe;
    $('ap-cerrar').disabled = esperando;
    $('ap-modo').textContent = esperando ? 'Procesando…' : editando ? 'Edición' : 'Solo lectura';
  }
  function restaurar() {
    campos.clasificador_gasto.value = datos.clasificador_gasto ?? '';
    for (const [nombre,valor] of Object.entries(datos.valores)) {
      const campo = campos[nombre];
      if (nombre === 'clase') {
        for (const radio of campo) radio.checked = radio.value === valor;
      } else if (valor != null) campo.value = String(valor);
      else if (['poi','referencia','no_objecion','competitivo'].includes(nombre)) campo.selectedIndex = datos.existe ? -1 : 0;
      else campo.value = '';
    }
  }
  async function consultar(ficha = null) {
    const {data,error} = await db.rpc('solicitud_aprobacion_expediente',{token,registro,ficha,revision:datos?.version ?? null});
    if (error) throw error;
    return data;
  }
  $('abrir-aprobacion').onclick = async () => {
    if (!actual || modo !== 'consulta' || ocupado || esperando) return;
    registro = actual.id; datos = null; editando = false; esperando = true;
    form.reset(); aviso.textContent = ''; controles();
    $('ap-codigo').textContent = codigoExpediente(actual);
    for (const nombre of ['denominacion','plazo_entrega','objeto_contractual']) campos[nombre].value = actual[nombre] ?? '';
    campos.cuantia.value = actual.cuantia == null ? '' : moneda.format(actual.cuantia);
    dialogo.showModal();
    try {
      datos = await consultar();
      for (const nombre of listas) llenarLista(campos[nombre],datos.catalogos[nombre] || []);
      restaurar();
    } catch { aviso.textContent = 'No se pudo cargar la solicitud. Cierre y vuelva a abrir.'; }
    finally { esperando = false; controles(); }
  };
  $('ap-nuevo').onclick = () => {
    restaurar(); editando = !editando; aviso.textContent = ''; controles();
    if (editando) campos.ccp.focus();
  };
  $('ap-editar').onclick = () => { editando = true; controles(); campos.numero.focus(); };
  function cerrar() {
    if (!esperando && (!editando || confirm('¿Cerrar y descartar los cambios?'))) dialogo.close();
  }
  $('ap-cerrar').onclick = cerrar;
  dialogo.oncancel = evento => { evento.preventDefault(); cerrar(); };
  form.onsubmit = evento => {
    evento.preventDefault();
    if (!editando || esperando) return;
    for (const campo of [campos.numero,campos.designacion,campos.clasificador_gasto]) campo.value = campo.value.trim();
    if (!form.reportValidity()) return;
    confirmar.returnValue = ''; confirmar.showModal();
  };
  confirmar.onclose = async () => {
    if (confirmar.returnValue !== 'si' || esperando || !editando) return;
    const ficha = Object.fromEntries(new FormData(form));
    ficha.designacion = ficha.designacion.toUpperCase();
    esperando = true; controles();
    try {
      datos = await consultar(ficha); editando = false; restaurar();
      if (actual?.id === registro) {
        actual.etapa_seleccion = datos.estado; actual.fecha_estado = datos.fecha_estado;
        actual.version_ficha = datos.version; mostrar(actual);
      }
      aviso.textContent = 'Solicitud guardada.';
    } catch (error) {
      aviso.textContent = error.code === '40001' ? 'El expediente cambió. Cierre y vuelva a abrir la solicitud.' : 'No se pudo guardar la solicitud. Revise los campos.';
    } finally { esperando = false; controles(); }
  };
  function abrirImpresion(modelo) {
    if (datos?.existe && !esperando && !editando) mostrarFormatoAprobacion(modelo, actual, datos.valores, datos.catalogos, panel.iniciales, datos.clasificador_gasto);
  }
  $('ap-imprimir').onclick = () => abrirImpresion('sol');
  $('ap-anexo').onclick = () => abrirImpresion('anx');
  $('ap-imprimir-pdf').onclick = () => window.print();
  $('ap-previa-cerrar').onclick = () => $('ap-previa').close();
})();