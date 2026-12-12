(() => {
  const dialogo = $('cp'), form = $('cp-form'), campos = form.elements;
  const cuerpo = $('cp-filas'), aviso = $('cp-aviso');
  let registro, items = [], seleccionado = null, trabajando = false;
  const importe = valor => valor == null ? '' : moneda.format(valor);

  const grid = cuerpo.closest('.cp-grid');
  const cabecera = cuerpo.closest('table').tHead;
  const ajustarAltura = new ResizeObserver(() => {
    if (!dialogo.open) return;
    const filas = Array.from(cuerpo.rows).slice(0, 3);
    const alto = [cabecera, ...filas].reduce((suma, fila) => suma + fila.getBoundingClientRect().height, 0);
    const bordesYBarra = grid.offsetHeight - grid.clientHeight;
    grid.style.setProperty('--alto-tres-filas', Math.ceil(alto + bordesYBarra + 1) + 'px');
  });

  function controles() {
    for (const campo of [campos.documento, campos.fecha, campos.plazo, $('cp-guardar')]) campo.disabled = !seleccionado || trabajando;
    $('cp-derivar').disabled = $('cp-cerrar').disabled = trabajando;
  }
  function seleccionar(item) {
    seleccionado = item;
    for (const campo of form.querySelectorAll('input')) campo.value = item?.[campo.name] ?? '';
    campos.monto.value = importe(item?.monto);
    for (const fila of cuerpo.rows) fila.setAttribute('aria-selected', String(fila.dataset.item === item?.item));
    controles();
  }
  function pintar(numero) {
    cuerpo.replaceChildren();
    for (const item of items) {
      const fila = cuerpo.insertRow();
      fila.tabIndex = 0;
      fila.dataset.item = item.item;
      for (const valor of [item.item,item.ruc,item.razon,importe(item.monto),item.documento,item.fecha?.split('-').reverse().join('/'),item.plazo]) {
        fila.insertCell().textContent = valor ?? '';
      }
      fila.onclick = () => { if (!trabajando) { seleccionar(item); aviso.textContent = ''; } };
      fila.onkeydown = e => { if (['Enter',' '].includes(e.key)) { e.preventDefault(); fila.click(); } };
    }
    ajustarAltura.disconnect();
    ajustarAltura.observe(cabecera);
    for (const fila of Array.from(cuerpo.rows).slice(0, 3)) ajustarAltura.observe(fila);
    seleccionar(items.find(i=>i.item === numero) ?? items[0] ?? null);
  }
  async function consultar(parametros = {}) {
    const {data,error} = await db.rpc('contratos_publicados',{token,registro,...parametros});
    if (error) throw error;
    return data;
  }
  $('abrir-contrato-publicado').onclick = async () => {
    if (!actual || modo !== 'consulta' || ocupado || trabajando) return;
    registro = actual.id;
    $('cp-codigo').textContent = codigoExpediente(actual);
    $('cp-den').value = actual.denominacion ?? '';
    $('cp-cuantia').value = importe(actual.cuantia);
    $('cp-objeto').value = actual.objeto_contractual ?? '';
    $('cp-conv').value = numeroConvocatoria(actual) ?? '';
    trabajando = true;
    items = [];
    pintar();
    aviso.textContent = 'Cargando ítems…';
    dialogo.showModal();
    try {
      items = await consultar();
      pintar();
      aviso.textContent = items.length ? '' : 'Ingrese postores adjudicados en Derivar expediente consentido.';
    } catch { aviso.textContent = 'No se pudieron cargar los contratos. Cierre y vuelva a abrir.'; }
    finally { trabajando = false; controles(); }
  };
  form.onsubmit = async e => {
    e.preventDefault();
    if (!seleccionado || trabajando) return;
    campos.documento.value = campos.documento.value.trim();
    if (!form.reportValidity() || !await preguntarRegistro('¿Guardar los datos del contrato de ' + seleccionado.item + '?')) return;
    trabajando = true;
    controles();
    try {
      const ficha = {documento:campos.documento.value,fecha:campos.fecha.value,plazo:String(campos.plazo.valueAsNumber)};
      items = await consultar({numero_item:seleccionado.item,revision:seleccionado.revision,ficha});
      pintar(seleccionado.item);
      aviso.textContent = 'Contrato guardado.';
    } catch (error) {
      aviso.textContent = error.code === '40001' ? 'El ítem cambió. Cierre y vuelva a abrir antes de actualizarlo.' : 'No se pudo guardar el contrato.';
    } finally { trabajando = false; controles(); }
  };
  $('cp-derivar').onclick = async () => {
    if (trabajando) return;
    if (seleccionado && ['documento','fecha','plazo'].some(k=>campos[k].value !== String(seleccionado[k] ?? ''))) {
      aviso.textContent = 'Guarde los cambios del ítem antes de derivar.';
      return;
    }
    if (!items.some(i=>i.fecha && i.documento && i.plazo != null)) {
      aviso.textContent = 'Guarde al menos un contrato del grid antes de derivar.';
      return;
    }
    if (!await preguntarRegistro('¿Está seguro de derivar el expediente contratado?')) return;
    trabajando = true;
    controles();
    try {
      const {data,error} = await db.rpc('derivar_contrato_publicado',{token,registro});
      if (error) throw error;
      actual.etapa_seleccion = data.estado;
      actual.fecha_estado = data.fecha_estado;
      actual.version_ficha = data.version;
      mostrar(actual);
      const hoja = $('siaf-hoja');
      $('siaf-imprimir').disabled = true;
      hoja.onload = () => { $('siaf-imprimir').disabled = !hoja.contentDocument?.querySelector('main'); };
      hoja.srcdoc = formatoSiaf(actual, data.fecha_documento, panel);
      $('siaf-previa').showModal();
      aviso.textContent = 'Expediente contratado derivado.';
    } catch (error) { aviso.textContent = error.code === 'P0001' ? error.message : 'No se pudo confirmar la derivación. Vuelva a intentarlo.'; }
    finally { trabajando = false; controles(); }
  };
  $('siaf-imprimir').onclick = () => { const ventana = $('siaf-hoja').contentWindow; ventana.focus(); ventana.print(); };
  $('siaf-cerrar').onclick = () => $('siaf-previa').close();
  $('siaf-previa').onclose = () => { $('siaf-hoja').onload = null; $('siaf-hoja').removeAttribute('srcdoc'); };
  $('cp-cerrar').onclick = () => dialogo.close();
  dialogo.oncancel = e => { if (trabajando) e.preventDefault(); };
})();