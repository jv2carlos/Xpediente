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
  const aviso = $('ap-aviso');
  const listas = ['segmentacion','pagos','dependencia','nomenclatura'];
  let claseAutomatica = false;
  function sincronizarClase() {
    const nombre = campos.segmentacion.selectedOptions[0]?.textContent ?? '';
    const basica = /basica/i.test(nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
    if (basica) {
      for (const radio of campos.clase) radio.checked = radio.value === 'si';
      claseAutomatica = true;
    } else if (claseAutomatica) {
      for (const radio of campos.clase) radio.checked = false;
      claseAutomatica = false;
    }
  }
  campos.segmentacion.addEventListener('change', sincronizarClase);
  for (const radio of campos.clase) radio.addEventListener('change', () => { claseAutomatica = false; });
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
  const cuerpo = $('ap-certificaciones');
  const columnas = ['ccp','monto','fecha','f_financiamiento','meta','clasificador'];
  function agregarFila(valores = {}) {
    const fila = cuerpo.insertRow();
    for (const [i,nombre] of columnas.entries()) {
      const fuente = nombre === 'f_financiamiento';
      const input = document.createElement(fuente ? 'select' : 'input');
      input.dataset.campo = nombre;
      input.setAttribute('aria-label', cuerpo.closest('table').tHead.rows[0].cells[i].textContent + ', fila ' + fila.rowIndex);
      if (fuente) {
        input.add(new Option('', ''));
        for (const {codigo,rubro} of datos.fuentes_financiamiento) {
          input.add(new Option(codigo + ' · ' + rubro, codigo));
        }
      } else input.type = nombre === 'fecha' ? 'date' : 'text';
      if (nombre === 'monto') {
        input.inputMode = 'decimal';
        input.pattern = '[0-9]+(,[0-9]{3})*([.][0-9]{1,2})?';
        input.onfocus = () => {input.value = input.value.replaceAll(',',''); input.select();};
        input.onblur = () => {
          if (input.value && input.validity.valid) input.value = moneda.format(Number(input.value.replaceAll(',','')));
        };
      }
      input.value = valores[nombre] == null ? '' : nombre === 'monto' ? moneda.format(valores[nombre]) : valores[nombre];
      fila.insertCell().append(input);
    }
  }
  function leerFilas() {
    const filas = [];
    for (const fila of cuerpo.rows) {
      const inputs = [...fila.querySelectorAll('[data-campo]')];
      const usada = inputs.some(input=>input.value.trim());
      for (const input of inputs) input.required = usada;
      if (usada) {
        const valores = Object.fromEntries(inputs.map(input=>[input.dataset.campo,input.value.trim()]));
        valores.monto = valores.monto.replaceAll(',','');
        filas.push(valores);
      }
    }
    if (!filas.length) cuerpo.rows[0].querySelector('input').required = true;
    return filas;
  }
  cuerpo.addEventListener('input', evento => {
    if (evento.target.closest('tr') === cuerpo.lastElementChild) agregarFila();
    leerFilas();
  });
  function restaurar() {
    campos.designacion.readOnly = datos.designacion_automatica === true;

    for (const [nombre,valor] of Object.entries(datos.valores)) {
      const campo = campos[nombre];
      if (!campo) continue;
      if (nombre === 'clase') {
        for (const radio of campo) radio.checked = radio.value === valor;
      } else if (valor != null) campo.value = String(valor);
      else if (['poi','referencia','no_objecion','competitivo'].includes(nombre)) campo.selectedIndex = datos.existe ? -1 : 0;
      else campo.value = '';
    }
    claseAutomatica = false;
    sincronizarClase();
    cuerpo.replaceChildren();
    const filas = datos.certificaciones?.length ? datos.certificaciones : [{
      ccp:datos.valores.ccp,monto:actual.cuantia,fecha:datos.valores.fecha_ccp,f_financiamiento:'09',meta:actual.meta,clasificador:datos.clasificador_gasto
    }];
    filas.forEach(agregarFila);
    while (cuerpo.rows.length < Math.max(3,filas.length+1)) agregarFila();
  }
  async function consultar(ficha = null) {
    const {data,error} = await db.rpc('solicitud_aprobacion_expediente',{token,registro,ficha,revision:datos?.version ?? null});
    if (error) throw error;
    return data;
  }
  $('abrir-aprobacion').onclick = async () => {
    if (!actual || modo !== 'consulta' || ocupado || esperando) return;
    registro = actual.id; datos = null; editando = false; esperando = true;
    form.reset(); cuerpo.replaceChildren(); aviso.textContent = ''; controles();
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
    if (editando) cuerpo.rows[0].querySelector('input').focus();
  };
  $('ap-editar').onclick = () => { editando = true; controles(); campos.numero.focus(); };
  function cerrar() {
    if (!esperando && (!editando || confirm('¿Cerrar y descartar los cambios?'))) dialogo.close();
  }
  $('ap-cerrar').onclick = cerrar;
  dialogo.oncancel = evento => { evento.preventDefault(); cerrar(); };
  function validarCertificaciones() {
    const registros = leerFilas();
    const incompleta = [...cuerpo.rows].find(fila => [...fila.querySelectorAll('[data-campo]')].some(input => !input.validity.valid));
    if (!registros.length || incompleta) {
      aviso.textContent = registros.length
        ? 'Complete todos los datos de cada certificación o previsión ingresada.'
        : 'Ingrese al menos una certificación o previsión para guardar.';
      (incompleta || cuerpo.rows[0]).querySelector(':invalid')?.focus();
      return null;
    }
    aviso.textContent = '';
    return registros;
  }
  $('ap-guardar').addEventListener('click', evento => {
    if (!validarCertificaciones()) evento.preventDefault();
  });
  form.onsubmit = async evento => {
    evento.preventDefault();
    if (!editando || esperando) return;
    for (const campo of [campos.numero,campos.designacion]) campo.value = campo.value.trim();
    const certificaciones = validarCertificaciones();
    if (!certificaciones || !form.reportValidity()) return;
    const ficha = Object.fromEntries(new FormData(form));
    ficha.numero = datos.valores.numero || '0';
    const primera = certificaciones[0];
    Object.assign(ficha,{certificaciones,ccp:primera.ccp,fecha_ccp:primera.fecha,clasificador_gasto:primera.clasificador});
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
  async function abrirImpresion(modelo) {
    if (!datos?.existe || esperando || editando) return;
    let numeros;
    try { numeros = await consultarNumeracionDocumento(registro); }
    catch { aviso.textContent = 'No se pudo consultar la numeración. Vuelva a intentar.'; return; }
    mostrarFormatoAprobacion(modelo, actual, datos.valores, datos.catalogos, panel.iniciales, datos.clasificador_gasto, datos.certificaciones, numeros);
  }
  $('ap-imprimir').onclick = () => abrirImpresion('sol');
  $('ap-anexo').onclick = () => abrirImpresion('anx');
  $('ap-imprimir-pdf').onclick = () => window.print();
  $('ap-previa-cerrar').onclick = () => $('ap-previa').close();
})();