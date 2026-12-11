(() => {
  const dialogo = $('bases'), fecha = $('bases-fecha'), anexo = $('bases-anexo'), aviso = $('bases-aviso');
  let registro, datos, editando, esperando;

  function controles() {
    fecha.disabled = anexo.disabled = esperando || !editando;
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
    if (!editando || esperando) return;
    esperando = true;
    controles();
    try {
      datos = await consultar({conformidad:fecha.value, anexo:anexo.value});
      if (actual?.id === registro) {
        Object.assign(actual,{version_ficha:datos.version,etapa_seleccion:datos.estado,fecha_estado:datos.fecha_estado});
        mostrar(actual);
      }
      restaurar();
      editando = false;
      aviso.textContent = 'Fechas guardadas.';
    } catch (error) {
      aviso.textContent = error.code === '40001' ? 'El expediente cambió. Cierre y vuelva a abrir para editar la versión actual.' : 'No se pudieron guardar las fechas.';
    } finally { esperando = false; controles(); }
  };
  function avisarPliego(mensaje) {
    $('pliego-mensaje').textContent = mensaje;
    $('pliego-aviso').showModal();
  }
  let cargandoPliego = false;
  $('abrir-pliego').onclick = () => abrirVista(false);
  $('abrir-no-objecion').onclick = () => abrirVista(true);
  async function abrirVista(noObjecion) {
    if (!actual || modo !== 'consulta' || ocupado || cargandoPliego) return;
    const expediente = actual;
    const titulo = noObjecion ? 'No objeción' : 'Pliego absolutorio';
    const actividad = noObjecion ? 'la solicitud de no objeción' : 'el pliego absolutorio';
    const cargando = 'Cargando ' + actividad + '…';
    $('pliego-aviso-titulo').textContent = titulo;
    const nombre = String(expediente.tipo_procedimiento || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase();
    const sigla = String(expediente.tipo_procedimiento_abr || '').trim().toUpperCase();
    if (['SIE','COMPRE'].includes(sigla) || /^(SUBASTA\b|COMPARACION\s+DE\s+PRECIOS\b)/.test(nombre)) {
      avisarPliego('Procedimiento de selección no contempla esta actividad');
      return;
    }
    cargandoPliego = true;
    $('abrir-no-objecion').disabled = $('abrir-pliego').disabled = true;
    $('estado').textContent = cargando;
    try {
      const lectura = await db.rpc('conformidad_bases',{token,registro:expediente.id});
      let data = lectura.data;
      if (lectura.error) throw lectura.error;
      if (actual !== expediente || modo !== 'consulta') return;
      const tipo = String(data.acta.tipo || '').trim().toLocaleUpperCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
      if (!['COMITE','OFICIAL DE COMPRAS'].includes(tipo)) {
        avisarPliego('Asigne un Comité u Oficial de Compras para abrir '+actividad+'.');
        return;
      }
      if (noObjecion) {
        if (!await preguntarRegistro('Realizar la No objecion al area Usuaria')) return;
        if (actual !== expediente || modo !== 'consulta') return;
        const solicitud = await db.rpc('solicitar_no_objecion',{token,registro:expediente.id});
        if (solicitud.error) throw solicitud.error;
        data = solicitud.data;
        Object.assign(expediente,{etapa_seleccion:data.estado,fecha_estado:data.fecha_estado,version_ficha:data.version});
        if (actual !== expediente || modo !== 'consulta') return;
        mostrar(expediente);
      }
      const esComite = ['COMITE','COMITÉ'].includes(String(data.acta.tipo).trim().toUpperCase());
      const formato = formatoActaEvaluadores(expediente,data,esComite,noObjecion ? 'no-objecion' : 'pliego');
      $('cert-previa').dispatchEvent(new CustomEvent('acta-bases',{detail:formato}));
      $('estado').textContent = '';
    } catch { $('estado').textContent = 'No se pudo abrir '+actividad+'. Vuelva a intentarlo.'; }
    finally {
      cargandoPliego = false;
      $('abrir-no-objecion').disabled = $('abrir-pliego').disabled = !actual || modo !== 'consulta' || ocupado;
      if ($('estado').textContent === cargando) $('estado').textContent = '';
    }
  };
  $('bases-imprimir').onclick = () => {
    if (!datos?.acta || editando || esperando || actual?.id !== registro) return;
    const tipo = String(datos.acta.tipo || '').trim().toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    if (!['COMITE','OFICIAL DE COMPRAS'].includes(tipo)) {
      aviso.textContent = 'El expediente requiere un Comité u Oficial de Compras para imprimir el acta.';
      return;
    }
    const formato = formatoConformidadBases(actual, datos, tipo === 'COMITE');
    $('cert-previa').dispatchEvent(new CustomEvent('acta-bases',{detail:formato}));
  };
  function cerrar() {
    if (!esperando && (!editando || confirm('¿Cerrar y descartar los cambios?'))) dialogo.close();
  }
  $('bases-cerrar').onclick = cerrar;
  dialogo.oncancel = evento => { evento.preventDefault(); cerrar(); };
})();
