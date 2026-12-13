(() => {
  const dialogo = $('dd-form'), derivar = $('dd-derivar'), cerrar = $('dd-cerrar');
  const avisoInforme = 'Realice el Informe de Analisis de Desierto';
  function mostrarAdvertencia(mensaje) {
    $('der-mensaje').textContent = mensaje;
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
    if (origen.DerivadoA?.trim()) {
      mostrarAdvertencia('Este proceso ya se derivó. Revise el expediente ' + origen.DerivadoA + '.');
      return;
    }
    if (String(origen.etapa_seleccion ?? '').trim().toUpperCase() !== 'DESIERTO') {
      mostrarAdvertencia(avisoInforme);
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
      if (error.code === 'XD001' || error.message === avisoInforme) mostrarAdvertencia(error.message);
      else $('dd-aviso').textContent = error.code === 'P0001' ? error.message : id ? 'Expediente derivado. Actualice la página para consultar el destino.' : 'No se pudo confirmar la derivación. Vuelva a intentarlo.';
      derivar.disabled = Boolean(id);
    } finally { guardando = cerrar.disabled = false; }
  };
  cerrar.onclick = () => dialogo.close();
  dialogo.oncancel = e => { if (guardando) e.preventDefault(); };
})();