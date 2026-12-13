(() => {
  const dialogo = $('dd-form'), derivar = $('dd-derivar'), cerrar = $('dd-cerrar');
  const avisoInforme = 'Realice el Informe de Analisis de Desierto';
  function solicitarInforme() {
    $('der-mensaje').textContent = avisoInforme;
    $('der-alerta').showModal();
  }
  let origen, guardando = false;
  $('abrir-derivar-desierto').onclick = () => {
    if (!actual || modo !== 'consulta' || ocupado) return;
    origen = actual;
    $('dd-codigo').textContent = codigoExpediente(origen);
    $('dd-den').value = origen.denominacion ?? '';
    $('dd-cuantia').value = origen.cuantia == null ? '' : moneda.format(origen.cuantia);
    $('dd-objeto').value = origen.objeto_contractual ?? '';
    $('dd-conv').value = numeroConvocatoria(origen) ?? '';
    $('dd-estado').value = origen.etapa_seleccion ?? '';
    $('dd-resultado').textContent = $('dd-aviso').textContent = '';
    derivar.disabled = false;
    dialogo.showModal();
  };
  derivar.onclick = async () => {
    if (guardando) return;
    if (String(origen.etapa_seleccion ?? '').trim().toUpperCase() !== 'DESIERTO') {
      solicitarInforme();
      return;
    }
    guardando = derivar.disabled = cerrar.disabled = true;
    $('dd-aviso').textContent = '';
    let id;
    try {
      if (!await preguntarRegistro('¿Está seguro de derivar el expediente desierto?')) {
        derivar.disabled = false;
        return;
      }
      const {data,error} = await db.rpc('derivar_proceso_desierto',{token,registro:origen.id});
      if (error) throw error;
      id = data;
      await cargar(origen.id);
      const nuevo = panel.registros.find(fila => fila.id === id);
      if (!nuevo) throw new Error();
      $('dd-resultado').textContent = codigoExpediente(nuevo);
    } catch (error) {
      if (error.message === avisoInforme) solicitarInforme();
      else $('dd-aviso').textContent = error.code === 'P0001' ? error.message : id ? 'Expediente derivado. Pulse Derivar para volver a cargar el resultado.' : 'No se pudo confirmar la derivación. Vuelva a intentarlo.';
      derivar.disabled = false;
    } finally { guardando = cerrar.disabled = false; }
  };
  cerrar.onclick = () => dialogo.close();
  dialogo.oncancel = e => { if (guardando) e.preventDefault(); };
})();