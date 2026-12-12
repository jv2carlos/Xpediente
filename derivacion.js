(() => {
  const dialogo = $('derivacion');
  const formulario = $('der-form');
  const filas = $('der-items');
  const aviso = $('der-aviso');
  const campos = formulario.elements;
  let items, editando, registro;
  let guardando = false;
  let consulta = 0;

  const eliminar = $('der-eliminar');
  const grid = filas.closest('.der-grid');
  const total = $('der-total');
  function alinearTotal() {
    const columna = grid.querySelector('th:nth-child(4)').getBoundingClientRect();
    total.style.left = (columna.left - grid.getBoundingClientRect().left) + 'px';
    total.style.width = columna.width + 'px';
  }
  grid.addEventListener('scroll', alinearTotal);
  new ResizeObserver(alinearTotal).observe(grid);

  function importeAgrupado(texto) {
    const limpio = texto.replace(/[^0-9.]/g, '');
    if (!limpio) return '';
    const [entero, ...decimal] = limpio.split('.');
    const miles = (entero || '0').replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return decimal.length ? miles + '.' + decimal.join('').slice(0,2) : miles;
  }

  let calculo = 0;
  async function actualizarFecha() {
    const solicitud = ++calculo;
    const consentido = campos.consentido.value;
    campos.formalizacion.value = '';
    if (!consentido) return;
    try {
      const {data,error} = await db.rpc('formalizacion_consentido',{consentido});
      if (solicitud !== calculo) return;
      if (error) throw error;
      campos.formalizacion.value = data;
    } catch {
      if (solicitud === calculo) aviso.textContent = 'No se pudo consultar la fecha probable. Se calculará al guardar.';
    }
  }

  function cargarItem(indice) {
    ++calculo;
    editando = indice;
    formulario.reset();
    campos.monto.setCustomValidity('');
    campos.numeroItem.setCustomValidity('');
    let numero = indice + 1;
    const nombres = new Set(items.map(item => item.numeroItem));
    do {
      campos.numeroItem.value = `Ítem ${String(numero++).padStart(2, '0')}`;
    } while (nombres.has(campos.numeroItem.value));
    for (const [nombre, valor] of Object.entries(items[indice] ?? {})) {
      if (campos[nombre]) campos[nombre].value = valor;
    }
    campos.razon.value = campos.razon.value.toLocaleUpperCase('es-PE');
    eliminar.disabled = !items[indice];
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
    const centimos = items.reduce((suma, item) => suma + BigInt(item.monto.replace(/[,.]/g,'') || '0'), 0n);
    const unidades = centimos / 100n;
    total.defaultValue = unidades.toLocaleString('en-US') + '.' + String(centimos % 100n).padStart(2,'0');
    alinearTotal();
    cargarItem(items.length);
  }

  async function consultar(parametros) {
    const {data, error} = await db.rpc('consentidos_bp', {token, registro, ...parametros});
    if (error) throw error;
    return data.map(item => ({
      ...item, monto: item.monto == null ? '' : importeAgrupado(item.monto.split('.')[0] + '.' + (item.monto.split('.')[1] || '').padEnd(2,'0'))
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

  campos.consentido.oninput = actualizarFecha;
  campos.ruc.oninput = () => {
    campos.ruc.value = campos.ruc.value.replace(/\D/g,'').slice(0,11);
    if (campos.ruc.value.length === 11) campos.razon.focus();
  };
  for (const [origen, destino] of [[campos.ruc, campos.razon], [campos.razon, campos.monto]]) {
    origen.onkeydown = evento => {
      if (evento.key !== 'Enter' || evento.isComposing) return;
      evento.preventDefault();
      if (origen.reportValidity()) destino.focus();
    };
  }
  campos.razon.oninput = () => {
    const campo = campos.razon, posicion = campo.selectionStart;
    campo.value = campo.value.toLocaleUpperCase('es-PE');
    campo.setSelectionRange(posicion,posicion);
  };
  campos.monto.oninput = () => {
    const campo = campos.monto;
    const antes = campo.value.slice(0,campo.selectionStart).replace(/[^\d.]/g,'').length;
    campo.value = importeAgrupado(campo.value);
    let posicion = 0, contados = 0;
    while (posicion < campo.value.length && contados < antes) {
      if (campo.value[posicion++] !== ',') contados++;
    }
    campo.setSelectionRange(posicion,posicion);
    campo.setCustomValidity('');
  };
  campos.monto.onblur = () => { campos.monto.value = campos.monto.value.replace(/\.$/,''); };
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
    if (!await preguntarRegistro('¿Guardar los datos de ' + item.numeroItem + '?')) return;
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
  const previa = $('der-previa');
  const hoja = $('der-hoja');
  function advertir(mensaje) {
    $('der-mensaje').textContent = mensaje;
    $('der-alerta').showModal();
  }
  $('der-preparar').onclick = async () => {
    if (guardando) return;
    if (!items.length) return advertir('Ingrese postores Adjudicados');
    if (!await preguntarRegistro('¿Está seguro de derivar el expediente? En la primera derivación se registrará el estado CONSENTIDO con la fecha de consentimiento más antigua.')) return;
    guardando = formulario.inert = true;
    $('der-cerrar').disabled = $('der-preparar').disabled = true;
    try {
      const {data,error} = await db.rpc('derivar_consentido',{token,registro});
      if (error) throw error;
      actual.etapa_seleccion = data.estado;
      actual.fecha_estado = data.fecha_estado;
      actual.version_ficha = data.version;
      mostrar(actual);
      $('der-imprimir').disabled = true;
      hoja.onload = () => { $('der-imprimir').disabled = !hoja.contentDocument?.querySelector('main'); };
      hoja.srcdoc = formatoDerivacion(actual, data, panel.iniciales);
      previa.showModal();
    } catch (error) {
      advertir(['P0001','22023'].includes(error.code) ? error.message : 'No se pudo confirmar la derivación. Vuelva a intentarlo.');
    } finally {
      guardando = formulario.inert = false;
      $('der-cerrar').disabled = $('der-preparar').disabled = false;
    }
  };
  $('der-imprimir').onclick = () => { hoja.contentWindow.focus(); hoja.contentWindow.print(); };
  $('der-volver').onclick = () => previa.close();
  previa.onclose = () => { hoja.onload = null; hoja.removeAttribute('srcdoc'); };
  $('der-cerrar').onclick = () => dialogo.close();
  dialogo.oncancel = evento => { if (guardando) evento.preventDefault(); };
  eliminar.onclick = async () => {
    const previo = items[editando];
    if (!previo || guardando || !await confirmarEliminacion(previo.numeroItem)) return;
    guardando = formulario.inert = true;
    $('der-cerrar').disabled = $('der-preparar').disabled = true;
    try {
      items = await consultar({ficha:{accion:'eliminar'},item_anterior:previo.numeroItem,revision:previo.revision});
      mostrarItems();
      aviso.textContent = 'Ítem eliminado.';
    } catch (error) {
      aviso.textContent = error.code === '40001' ? 'El ítem cambió. Cierre y vuelva a abrir el formulario.' : 'No se pudo confirmar la eliminación. Vuelva a abrir el formulario.';
    } finally {
      guardando = formulario.inert = false;
      $('der-cerrar').disabled = $('der-preparar').disabled = false;
    }
  };
})();
