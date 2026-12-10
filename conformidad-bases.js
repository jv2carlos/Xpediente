(() => {
  const dialogo = $('bases'), fecha = $('bases-fecha'), anexo = $('bases-anexo'), aviso = $('bases-aviso');
  let registro, datos, editando, esperando;

  function controles() {
    fecha.readOnly = anexo.readOnly = esperando || !editando;
    $('bases-cerrar').disabled = esperando;
    $('bases-nuevo').disabled = esperando || !datos || (!editando && !!datos.conformidad);
    $('bases-nuevo').textContent = editando ? 'Cancelar' : 'Nuevo';
    $('bases-guardar').disabled = esperando || !editando;
    $('bases-editar').disabled = $('bases-imprimir').disabled = esperando || editando || !datos?.conformidad;
  }
  function restaurar() {
    fecha.value = datos?.conformidad || '';
    anexo.value = datos?.anexo || '';
  }
  async function consultar(ficha = null) {
    const {data,error} = await db.rpc('conformidad_bases',{token,registro,ficha,revision:datos?.version ?? null});
    if (error) throw error;
    return data;
  }
  $('abrir-bases').onclick = async () => {
    if (!actual || modo !== 'consulta' || ocupado || esperando) return;
    registro = actual.id;
    datos = null;
    editando = false;
    esperando = true;
    restaurar();
    controles();
    aviso.textContent = 'Cargando…';
    $('bases-codigo').textContent = codigoExpediente(actual);
    $('bases-den').textContent = actual.denominacion;
    $('bases-cuantia').textContent = actual.cuantia == null ? '' : moneda.format(actual.cuantia);
    $('bases-plazo').textContent = actual.plazo_entrega ?? '';
    $('bases-objeto').textContent = actual.objeto_contractual;
    dialogo.showModal();
    try {
      datos = await consultar();
      restaurar();
      aviso.textContent = '';
    } catch { aviso.textContent = 'No se pudo cargar el registro. Cierre y vuelva a abrir.'; }
    finally { esperando = false; controles(); }
  };
  $('bases-nuevo').onclick = $('bases-editar').onclick = () => {
    restaurar();
    editando = !editando;
    aviso.textContent = '';
    controles();
    if (editando) fecha.focus();
  };
  $('bases-form').onsubmit = async evento => {
    evento.preventDefault();
    if (!editando || esperando || !confirm('¿Desea guardar las fechas de este expediente?')) return;
    esperando = true;
    controles();
    try {
      datos = await consultar({conformidad:fecha.value, anexo:anexo.value});
      if (actual?.id === registro) actual.version_ficha = datos.version;
      restaurar();
      editando = false;
      aviso.textContent = 'Fechas guardadas.';
    } catch (error) {
      aviso.textContent = error.code === '40001' ? 'El expediente cambió. Cierre y vuelva a abrir para editar la versión actual.' : 'No se pudieron guardar las fechas.';
    } finally { esperando = false; controles(); }
  };
  $('bases-imprimir').onclick = () => window.print();
  function cerrar() {
    if (!esperando && (!editando || confirm('¿Cerrar y descartar los cambios?'))) dialogo.close();
  }
  $('bases-cerrar').onclick = cerrar;
  dialogo.oncancel = evento => { evento.preventDefault(); cerrar(); };
})();
