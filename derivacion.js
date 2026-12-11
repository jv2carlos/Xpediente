(() => {
  const dialogo = $('derivacion');
  const formulario = $('der-form');
  const filas = $('der-items');
  const aviso = $('der-aviso');
  const campos = formulario.elements;
  let items, editando, registro;
  let guardando = false;
  let consulta = 0;

  function cargarItem(indice) {
    editando = indice;
    formulario.reset();
    campos.monto.setCustomValidity('');
    campos.numeroItem.setCustomValidity('');
    let numero = indice + 1;
    const nombres = new Set(items.map(item => item.numeroItem));
    do {
      campos.numeroItem.value = `Ítem ${String(numero++).padStart(2, '0')}`;
    } while (nombres.has(campos.numeroItem));
    for (const [nombre, valor] of Object.entries(items[indice] ?? {})) {
      if (campos[nombre]) campos[nombre].value = valor;
    }
    for (const fila of filas.rows) fila.setAttribute('aria-selected', fila.sectionRowIndex === indice);
    aviso.textContent = '';
  }

  function mostrarItems() {
    filas.replaceChildren();
    items.forEach((item, indice) => {
      const fila = filas.insertRow();
      fila.tabIndex = 0;
      const fechas = [item.adjudicado, item.consentido, item.formalizacion]
        .map(fecha => fecha.split('-').reverse().join('/'));
      for (const valor of [item.numeroItem, item.ruc, item.razon, item.monto, ...fechas]) {
        const celda = fila.insertCell();
        celda.textContent = celda.title = valor;
      }
      fila.onclick = () => cargarItem(indice);
      fila.onkeydown = evento => {
        if (['Enter', ' '].includes(evento.key)) {
          evento.preventDefault();
          cargarItem(indice);
        }
      };
    });
    cargarItem(items.length);
  }

  async function consultar(parametros) {
    const {data, error} = await db.rpc('consentidos_bp', {token, registro, ...parametros});
    if (error) throw error;
    return data.map(item => ({
      ...item, monto: item.monto == null ? '' : moneda.format(item.monto)
    }));
  }

  $('abrir-derivacion').onclick = async () => {
    if (!actual || modo !== 'consulta' || ocupado) return;
    $('der-codigo').textContent = codigoExpediente(actual);
    $('der-denominacion').value = actual.denominacion ?? '';
    $('der-cuantia').value = actual.cuantia == null ? '' : moneda.format(actual.cuantia);
    $('der-objeto').value = actual.objeto_contractual ?? '';
    $('der-convocatoria').value = numeroConvocatoria(actual) ?? '';
    registro = actual.id;
    const solicitud = ++consulta;
    items = [];
    mostrarItems();
    formulario.inert = true;
    $('der-preparar').disabled = true;
    aviso.textContent = 'Cargando ítems…';
    dialogo.showModal();
    try {
      const datos = await consultar();
      if (solicitud !== consulta) return;
      items = datos;
      mostrarItems();
      formulario.inert = false;
      $('der-preparar').disabled = false;
    } catch {
      if (solicitud === consulta) aviso.textContent = 'No se pudieron cargar los ítems. Cierre y vuelva a abrir el formulario.';
    }
  };

  campos.monto.oninput = () => campos.monto.setCustomValidity('');
  campos.numeroItem.oninput = () => campos.numeroItem.setCustomValidity('');
  formulario.onsubmit = async evento => {
    evento.preventDefault();
    if (formulario.inert || guardando) return;
    const item = Object.fromEntries(new FormData(formulario));
    item.numeroItem = item.numeroItem.trim();
    if (!item.numeroItem || items.some((otro, i) => i !== editando && otro.numeroItem === item.numeroItem)) {
      campos.numeroItem.setCustomValidity('Ingrese un ítem que aún no figure en la lista.');
      campos.numeroItem.reportValidity();
      return;
    }
    if (item.monto && numeroCuantia(item.monto) === null) {
      campos.monto.setCustomValidity('Ingrese un monto válido, por ejemplo 12,500.00.');
      campos.monto.reportValidity();
      return;
    }
    if (!await preguntarRegistro('¿Está seguro de guardar el expediente?')) return;
    const anterior = items[editando];
    item.monto = item.monto.replaceAll(',', '').trim();
    guardando = true;
    formulario.inert = true;
    $('der-cerrar').disabled = $('der-preparar').disabled = true;
    aviso.textContent = 'Guardando…';
    try {
      items = await consultar({
        ficha: item, item_anterior: anterior?.numeroItem ?? null, revision: anterior?.revision ?? null
      });
      mostrarItems();
      aviso.textContent = anterior ? 'Ítem actualizado.' : 'Ítem guardado.';
    } catch (error) {
      const mensajes = {
        '23505': 'El ítem ya está registrado. Vuelva a abrir el formulario para consultar la lista.',
        '40001': 'El registro cambió. Vuelva a abrir el formulario antes de editarlo.',
        '22003': 'El monto excede el tamaño permitido.'
      };
      aviso.textContent = mensajes[error.code] ?? 'No se pudo confirmar el guardado. Vuelva a abrir el formulario para verificarlo.';
    } finally {
      guardando = false;
      formulario.inert = false;
      $('der-cerrar').disabled = $('der-preparar').disabled = false;
    }
  };
  $('der-preparar').onclick = () => {
    aviso.textContent = items.length
      ? `Ítems registrados: ${items.length}. Envío pendiente de implementación.`
      : 'Agregue un ítem con el botón verde.';
  };
  $('der-cerrar').onclick = () => dialogo.close();
  dialogo.oncancel = evento => { if (guardando) evento.preventDefault(); };
  $('der-cancelar').onclick = () => cargarItem(items.length);
})();
