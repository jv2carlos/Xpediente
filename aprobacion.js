(() => {
  const dialogo = $('aprobacion');
  const form = $('ap-form');
  const campos = form.elements;
  const editables = $('ap-campos');
  let apertura = 0;
  async function cargarCatalogos() {
    const consulta = ++apertura;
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
        lista.replaceChildren(new Option('Seleccione…', ''), ...data[lista.name].map(item => new Option(item.nombre, item.id)));
        lista.disabled = false;
      }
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
