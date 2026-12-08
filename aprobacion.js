(() => {
  const dialogo = $('aprobacion');
  const form = $('ap-form');
  const campos = form.elements;
  const editables = $('ap-campos');
  const alta = $('ap-alta');
  const nombreAlta = $('ap-alta-nombre');
  const avisoAlta = $('ap-alta-aviso');
  const guardarAlta = $('ap-alta-guardar');
  const cancelarAlta = $('ap-alta-cancelar');
  const botonesAlta = form.querySelectorAll('[data-ap-alta]');
  let listaAlta;

  function llenarLista(lista, filas) {
    lista.replaceChildren(new Option('Seleccione…', ''), ...filas.map(item => new Option(item.nombre, item.id)));
  }
  for (const boton of botonesAlta) {
    boton.onclick = () => {
      listaAlta = campos[boton.dataset.apAlta];
      const esNomenclatura = listaAlta === campos.nomenclatura;
      $('ap-alta-titulo').textContent = esNomenclatura ? 'Agregar nomenclatura de comité' : 'Agregar dependencia';
      nombreAlta.maxLength = esNomenclatura ? 150 : 500;
      nombreAlta.value = '';
      avisoAlta.textContent = '';
      alta.showModal();
      nombreAlta.focus();
    };
  }
  cancelarAlta.onclick = () => alta.close();
  alta.oncancel = evento => { if (guardarAlta.disabled) evento.preventDefault(); };
  $('ap-alta-form').onsubmit = async evento => {
    evento.preventDefault();
    if (guardarAlta.disabled) return;
    const valor = nombreAlta.value.trim();
    if (!valor) {
      avisoAlta.textContent = 'Ingrese un nombre.';
      nombreAlta.focus();
      return;
    }
    guardarAlta.disabled = cancelarAlta.disabled = nombreAlta.disabled = true;
    avisoAlta.textContent = 'Guardando…';
    try {
      const parametros = {token, entidad:panel.ruc, accion:'crear', registro:null, anterior:null, valor};
      const {data,error} = listaAlta === campos.nomenclatura
        ? await db.rpc('gestionar_nomenclatura_conformacion', parametros)
        : await db.rpc('gestionar_catalogo_certificacion', {...parametros, tipo:'dependencia'});
      if (error) throw error;
      llenarLista(listaAlta, data.filas);
      listaAlta.value = String(data.id);
      alta.close();
      listaAlta.focus();
    } catch (error) {
      avisoAlta.textContent = error.code === '23505' ? 'Ya existe un registro con ese nombre en esta entidad.' : 'No se pudo agregar el registro. Revise el nombre y vuelva a intentarlo.';
    } finally {
      guardarAlta.disabled = cancelarAlta.disabled = nombreAlta.disabled = false;
    }
  };

  let datos, registro, editando = false, esperando = false;
  const aviso = $('ap-aviso'), confirmar = $('ap-confirmar');
  const listas = ['segmentacion','pagos','dependencia','nomenclatura'];
  function controles() {
    editables.disabled = !editando || esperando;
    $('ap-nuevo').textContent = editando ? 'Cancelar' : 'Nuevo';
    $('ap-nuevo').disabled = esperando || !datos || (!editando && datos.existe);
    $('ap-editar').disabled = esperando || editando || !datos?.existe;
    $('ap-guardar').disabled = esperando || !editando;
    $('ap-imprimir').disabled = esperando || editando || !datos?.existe;
    $('ap-cerrar').disabled = esperando;
    $('ap-modo').textContent = esperando ? 'Procesando…' : editando ? 'Edición' : 'Solo lectura';
  }
  function restaurar() {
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
    for (const campo of [campos.numero,campos.designacion]) campo.value = campo.value.trim();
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
  $('ap-imprimir').onclick = () => window.print();
})();