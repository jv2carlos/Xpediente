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

  let apertura = 0;
  async function cargarCatalogos() {
    const consulta = ++apertura;
    for (const boton of botonesAlta) boton.disabled = true;
    const listas = [campos.segmentacion, campos.pagos, campos.dependencia, campos.nomenclatura];
    for (const lista of listas) {
      lista.disabled = true;
      lista.replaceChildren(new Option('Cargando…', ''));
    }
    try {
      const {data,error} = await db.rpc('catalogos_aprobacion', {token});
      if (consulta !== apertura) return;
      if (error) throw error;
      for (const lista of listas) {
        llenarLista(lista, data[lista.name]);
        lista.disabled = false;
      }
      for (const boton of botonesAlta) boton.disabled = false;
    } catch {
      if (consulta !== apertura) return;
      for (const lista of listas) lista.replaceChildren(new Option('No se pudo cargar. Vuelva a abrir el formulario.', ''));
    }
  }
  $('abrir-aprobacion').onclick = () => {
    if (!actual || modo !== 'consulta' || ocupado) return;
    form.reset();
    editables.disabled = true;
    $('ap-nuevo').disabled = false;
    $('ap-modo').textContent = 'Solo lectura';
    $('ap-codigo').textContent = codigoExpediente(actual);
    for (const nombre of ['denominacion','plazo_entrega','objeto_contractual']) {
      campos[nombre].value = actual[nombre] ?? '';
    }
    campos.cuantia.value = actual.cuantia == null ? '' : moneda.format(actual.cuantia);
    dialogo.showModal();
    cargarCatalogos();
  };
  $('ap-nuevo').onclick = () => {
    editables.disabled = false;
    $('ap-nuevo').disabled = true;
    $('ap-modo').textContent = 'Borrador';
    campos.numero.focus();
  };
  function cerrar() {
    if (editables.disabled || confirm('¿Cerrar y descartar este borrador?')) dialogo.close();
  }
  $('ap-cerrar').onclick = cerrar;
  dialogo.oncancel = evento => { evento.preventDefault(); cerrar(); };
  form.onsubmit = evento => evento.preventDefault();
})();
