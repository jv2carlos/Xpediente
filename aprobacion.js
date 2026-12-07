(() => {
  const dialogo = $('aprobacion');
  const form = $('ap-form');
  const campos = form.elements;
  const editables = $('ap-campos');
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
