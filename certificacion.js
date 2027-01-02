(() => {
  const ventana = $('cert');
  const formulario = $('cert-form');
  const campos = formulario.elements;
  function entradaMayuscula(evento) {
    const campo = evento.target;
    if (!campo.matches('input:not([type]),input[type="text"],textarea') || campo.readOnly) return;
    const valor = campo.value, mayuscula = valor.toLocaleUpperCase('es-PE');
    if (valor === mayuscula) return;
    const inicio = campo.selectionStart, fin = campo.selectionEnd;
    campo.value = mayuscula;
    if (inicio !== null && fin !== null) {
      campo.setSelectionRange(valor.slice(0,inicio).toLocaleUpperCase('es-PE').length,valor.slice(0,fin).toLocaleUpperCase('es-PE').length);
    }
  }
  formulario.addEventListener('input',entradaMayuscula);
  $('cert-alta').addEventListener('input',entradaMayuscula);
  const selector = $('cert-opciones');
  let registro, datos, editando, esperando;

  let oficial = false;
  const tituloOficial = 'SOLICITUD Y PROPUESTA PARA DESIGNAR OFICIAL DE COMPRAS';
  const combos = [...formulario.querySelectorAll('select')];
  function opcionesCert() {
    for (const combo of combos) {
      const anterior = combo.value;
      const opciones = combo.name === 'nomenclatura' ? datos.nomenclaturas : datos.dependencias;
      combo.replaceChildren(new Option('Seleccione…',''), ...opciones.map(nombre => new Option(nombre, nombre)));
      combo.value = anterior;
    }
  }
  function controlesCert() {
    for (const campo of formulario.querySelectorAll('input,textarea')) campo.readOnly = campo.name === 'informe' || !editando || esperando;
    for (const combo of combos) combo.disabled = !editando || esperando;
    for (const boton of formulario.querySelectorAll('[data-lista]')) boton.disabled = esperando || !datos;
    $('cert-modo').textContent = esperando ? 'Procesando…' : editando ? 'Edición' : 'Solo lectura';
    $('cert-nuevo').textContent = editando ? 'Cancelar' : 'Nuevo';
    $('cert-nuevo').disabled = esperando || !datos || (!editando && !!datos.solicitud);
    $('cert-editar').textContent = 'Editar';
    $('cert-editar').disabled = esperando || editando || !datos?.solicitud;
    $('cert-guardar').disabled = esperando || !editando;
    $('cert-imprimir').disabled = esperando || editando || !datos?.solicitud;
    $('oc-designacion').hidden = !oficial;
    $('oc-anexo').hidden = !oficial;
    $('oc-anexo').disabled = esperando || !datos;
    $('oc-designacion').disabled = !oficial || $('cert-imprimir').disabled;
    for (const boton of ventana.querySelectorAll('[data-cerrar]')) boton.disabled = esperando;
  }
  function llenar(solicitud) {
    for (const campo of formulario.querySelectorAll('input,textarea,select')) {
      const valor = solicitud?.[campo.name] ?? '';
      if (oficial && campo.name === 'nomenclatura' && valor && !datos.nomenclaturas.includes(valor)) {
        const historica = new Option(valor, valor);
        historica.disabled = true;
        campo.add(historica);
      }
      campo.value = campo.tagName === 'SELECT' && valor ? [...campo.options].find(o => o.value.toUpperCase() === valor.toUpperCase())?.value ?? '' : valor;
    }
  }
  async function consultar(ficha = null) {
    const respuesta = await db.rpc(oficial ? 'solicitud_oficial_expediente' : 'certificacion_expediente', {token, registro, ficha, revision:datos?.solicitud?.version ?? null});
    if (respuesta.error) throw respuesta.error;
    return respuesta.data;
  }
  $('abrir-cert').onclick = () => abrirSolicitud(false);
  ventana.addEventListener('abrir-oficial', () => abrirSolicitud(true));
  async function abrirSolicitud(esOficial) {
    if (!actual || modo !== 'consulta') return;
    oficial = esOficial;
    ventana.classList.toggle('solicitud-oficial', oficial);
    $('propuesta-oficial').hidden = !oficial;
    $('propuesta-oficial').disabled = !oficial;
    $('cert-titulo').textContent = oficial ? tituloOficial : 'Solicitud de Certificación';
    $('cert-rotulo-numero').textContent = oficial ? 'Documento N°' : 'Número de informe';
    $('cert-rotulo-destino').textContent = oficial ? 'Dependencia encargada de las contrataciones' : 'Dependencia a la que se dirige la solicitud';
    $('previa-titulo').textContent = 'Vista previa · ' + $('cert-titulo').textContent;
    formulario.querySelector('.cert-prevision').style.display = oficial ? 'none' : '';
    campos.informe.pattern = oficial ? '[0-9]{1,100}' : '.*';
    campos.informe.inputMode = oficial ? 'numeric' : 'text';
    registro = actual.id;
    datos = null;
    editando = false;
    esperando = true;
    llenar(null);
    $('cert-codigo').textContent = $('codigo').textContent;
    $('cert-den').value = actual.denominacion ?? '';
    $('cert-cuantia').value = actual.cuantia == null ? '' : moneda.format(actual.cuantia);
    $('cert-plazo').value = actual.plazo_entrega ?? '';
    $('cert-objeto').value = actual.objeto_contractual ?? '';
    $('cert-aviso').textContent = '';
    controlesCert();
    ventana.showModal();
    try {
      datos = await consultar();
      opcionesCert();
      llenar(datos.solicitud);
    } catch { $('cert-aviso').textContent = 'No se pudo cargar la solicitud. Cierre y vuelva a abrirla.'; }
    finally { esperando = false; controlesCert(); }
  };
  function cerrar() {
    if (!esperando && (!editando || confirm('¿Descartar los cambios de la solicitud?'))) ventana.close();
  }
  ventana.oncancel = evento => { evento.preventDefault(); cerrar(); };
  ventana.querySelectorAll('[data-cerrar]').forEach(boton => boton.onclick = cerrar);
  $('cert-nuevo').onclick = async () => {
    if (esperando || !datos) return;
    if (editando) {
      editando = false;
      if (oficial) opcionesCert();
      llenar(datos.solicitud || null);
      $('cert-aviso').textContent = '';
      controlesCert();
      $(datos.solicitud ? 'cert-editar' : 'cert-nuevo').focus();
      return;
    }
    if (oficial) {
      esperando = true; controlesCert();
      try {
        datos = await consultar();
        opcionesCert();
        if (datos.solicitud) {
          llenar(datos.solicitud);
          $('cert-aviso').textContent = 'La solicitud ya existe. Use Editar.';
          return;
        }
      } catch {
        $('cert-aviso').textContent = 'No se pudo cargar la nomenclatura. Vuelva a intentar.';
        return;
      } finally { esperando = false; controlesCert(); }
    }
    llenar({informe:'', fecha:datos.fecha_previa ?? datos.hoy});
    editando = true; controlesCert();
    campos.nomenclatura.focus();
  };
  $('cert-editar').onclick = () => {
    if (esperando || !datos?.solicitud) return;
    editando = true;
    if (oficial) opcionesCert();
    controlesCert();
    campos.nomenclatura.focus();
  };
  function formatoOficial(sol, designacion, numeros = {}) {
    const e = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const fecha = fechaCorta;
    const nro = String(actual.nro_procedimiento).padStart(3,'0');
    const anio = actual.anio_expediente;
    const sigla = panel.entidad;
    const tipo = e(actual.tipo_procedimiento);
    const titulo = designacion ? 'DESIGNACIÓN DE OFICIAL DE COMPRAS' : tituloOficial;
    const convocatoria = $('codigo').textContent.split('-').pop();
    const proceso = tipo+' N° '+e([nro,anio,'OC',sigla,convocatoria].join('-'));
    const numeroDesignacion = numeroDocumento(numeros,'Desig_OC',nro);
    const rotulo = designacion ? rotuloDocumento(numeros,'Desig_OC','INFORME') : 'DOCUMENTO N°';
    const informe = designacion ? [numeroDesignacion,anio,actual.tipo_procedimiento_abr,'OC',sigla].join('-') :
      [String(sol.informe).padStart(3,'0'),fechaCorta(sol.fecha).slice(-4),sol.nomenclatura.replace(/^\d{4}-/,'')].join('-');
    const monto = e($('cert-cuantia').value);
    const seccion = (n,cuerpo) => '<section><aside>'+n+'</aside><div>'+cuerpo+'</div></section>';
    const banda = texto => '<h3>'+texto+'</h3>';
    const fila = (titulo,valor,clase='') => '<div class="fila '+clase+'"><b>'+titulo+'</b><span>'+valor+'</span></div>';
    const persona = '<div class="persona"><b>OFICIAL DE '+(designacion?'COMPRAS':'COMPRA')+'</b><span>'+e([sol.oficial_nombre,sol.oficial_dni].filter(Boolean).join(' - '))+'</span><span>DEC</span></div>';
    const legal = 'Artículo 56. Evaluadores 56.1. Los procedimientos de selección competitivos se encuentran a cargo de evaluadores, conforme a los siguientes tipos: a) Oficial de compra: comprador público de la DEC. b) Comité: conformado por tres integrantes de los cuales al menos uno es comprador público de la DEC y uno es experto o profesional que cuente con conocimiento técnico y/o experiencia en el objeto de contratación. c) Jurado: conformado por tres o cinco expertos en el objeto de contratación.';
    const ficha = (rotulo,filas) => '<div class="ficha"><b>'+rotulo+'</b><div>'+filas+'</div></div>';
    const firma = cargo => '<div class="firma"></div><h3 class="pie">'+cargo+'</h3>';
    const documento = seccion(1,ficha('DATOS DEL DOCUMENTO',fila(rotulo,e(informe))+
      (designacion?'':fila('REFERENCIA:',e(actual.nro_rq)))+
      fila('Fecha',designacion ? fechaCortaHoy() : fecha(sol.fecha))));
    const base = n => seccion(n,banda('BASE LEGAL')+'<p class="legal">'+legal+'</p>');
    const obs = n => seccion(n,banda('OBSERVACIONES')+'<div class="observaciones"></div>');
    const cuerpo = designacion ? documento+
      seccion(2,banda('DATOS DEL PROCEDIMIENTO DE SELECCIÓN:')+'<h2>'+tipo+'</h2>'+
        fila('2.1　 OBJETO DEL CONTRACTUAL',e(actual.objeto_contractual))+
        fila('2.2　 DENOMINACIÓN DE LA CONVOCATORIA',e(actual.denominacion),'den')+
        fila('2.3　 CUANTÍA DE LA CONTRATACIÓN',monto)+fila('2.4　 NÚMERO DE REFERENCIA DEL PAC',e(actual.nro_ref_pac)))+
      seccion(3,ficha('DATOS DEL REQUERIMIENTO',fila('Número',e(actual.nro_rq))+fila('Fecha de recepción',fecha(actual.fecha_recepcion))))+
      seccion(4,banda('DATOS DEL OFICIAL DE COMPRA')+'<div class="persona columnas"><b>CARGO</b><b>NOMBRES Y APELLIDOS</b><b>DEPENDENCIA</b></div>'+persona)+base(5)+obs(6)+
      seccion(7,banda('DECISIÓN QUE SE ADOPTA')+'<p>Procédase a designar como <strong>OFICIAL DE COMPRA</strong> para el procedimiento de selección: <strong>'+proceso+'</strong>, de acuerdo con el detalle de los numerales 2 y 4 del presente documento.</p>')+
      seccion(8,firma('NOMBRE, DENOMINACIÓN DEL CARGO Y FIRMA DEL FUNCIONARIO COMPETENTE')) :
      '<h4>SOLICITUD DE DESIGNACIÓN DE OFICIAL DE COMPRA</h4><small>(PARA SER LLENADO POR LA DEPENDENCIA ENCARGADA DE LAS CONTRATACIONES DE LA ENTIDAD)</small>'+documento+
      seccion(2,fila('DEPENDENCIA ENCARGADA DE LAS CONTRATACIONES',e(sol.destino),'dependencia'))+
      seccion(3,fila('DEPENDENCIA QUE SOLICITA LA PROPUESTA',e(sol.solicitante),'dependencia'))+
      seccion(4,banda('DATOS DEL PROCEDIMIENTO DE SELECCIÓN')+fila('4.1　 DENOMINACIÓN DE LA CONVOCATORIA',e(actual.denominacion),'den')+
        banda('4.2　 TIPO DE PROCEDIMIENTO DE SELECCIÓN')+'<h2>'+tipo+'</h2>'+fila('4.3　 NOMENCLATURA DEL PROCEDIMIENTO',proceso)+fila('4.4　 CUANTÍA DE LA CONTRATACIÓN',monto))+
      seccion(5,banda('PROPUESTA DE LA DEPENDENCIA ENCARGADA DE LAS CONTRATACIONES DE LA ENTIDAD')+persona)+
      seccion(6,banda('SOLICITUD DE PROPUESTA')+'<p>Por medio de la presente, se solicita proponer al OFICIAL DE COMPRA, de los cuales es comprador público de la DEC.</p>')+base(7)+obs(8)+
      seccion(9,firma('NOMBRE, DENOMINACIÓN DEL CARGO Y FIRMA DEL JEFE DE LA DEPENDENCIA ENCARGADA DE LAS CONTRATACIONES'));
    const css = '@page{size:letter portrait;margin:0}*{box-sizing:border-box}body{margin:0;background:#ddd;font:8.5pt Arial;color:#111}.papel{background:white;width:215.9mm;min-height:279.4mm;margin:auto;padding:19mm 25mm 12mm 22mm}.marco{border:1.5pt solid black}header{background:#ffda68;text-align:center;position:relative;padding:2mm 7mm}header i{position:absolute;right:2px;top:3mm;font:bold 6pt Arial}h1,h2,h3,h4,p{margin:0}h1,h2{font-size:12pt;text-align:center;padding:2mm}header h2{font-size:10.5pt;margin-top:2mm;padding-inline:0}h3,b,aside{background:#fff2cc}h3,h4,small{display:block;padding:1mm;font-size:8.5pt}h4,small{background:#eee}small{font-size:7pt}section{display:grid;grid-template-columns:5% 1fr;border-top:1.2pt solid black}section>div{min-width:0}aside{text-align:center;font-weight:bold;border-right:1px solid;padding-top:1mm}.fila,.persona,.ficha{display:grid;border-top:1px solid}.fila{grid-template-columns:37% 1fr}.ficha{grid-template-columns:37% 1fr}.ficha .fila{grid-template-columns:33% 1fr}.fila>*,.persona>*,.ficha>b{padding:1mm;overflow-wrap:anywhere}.fila>b,.persona>*+*,.ficha>b{border-right:1px solid}.persona{grid-template-columns:23% 53% 24%;align-items:stretch;text-align:center;font-weight:bold;min-height:8mm}.persona>*{align-content:center;border-right:1px solid}.persona>:last-child{border:0}.den{min-height:calc(13mm + 1.2em)}.den>*{padding-bottom:calc(1mm + 1.2em)}.dependencia span{color:#111;text-align:center;display:flex;align-items:center;justify-content:center}p{padding:1.3mm;text-align:justify}.legal{color:#1744a5;min-height:16mm}.observaciones{height:4mm}.firma{height:30mm}.pie{text-align:center;border-top:1px solid}.columnas{min-height:6mm}@media print{body{background:white}}';
    return {informe,rotulo,html:'<!doctype html><html lang="es"><meta charset="utf-8"><title>'+titulo+'</title><style>'+css+'</style><main class="papel"><div class="marco"><header><h1>'+titulo+'</h1><i>'+e(panel.iniciales)+'</i><h2>'+proceso+'</h2></header>'+cuerpo+'</div></main></html>'};
  }
  const previa = $('cert-previa');
  const hoja = $('previa-hoja');
  let urlFormato;
  $('cert-imprimir').onclick = () => mostrarImpresion(false);
  $('oc-anexo').onclick = () => {
    const oficial_nombre = campos.oficial_nombre.value.trim();
    const oficial_dni = campos.oficial_dni.value.trim();
    if (!oficial_nombre || !/^\d{8}$/.test(oficial_dni)) {
      $('cert-aviso').textContent = 'Para ver el Anexo 3, completa los nombres y apellidos del oficial y su DNI de ocho dígitos.';
      return;
    }
    vistaComite('anexo-oficial', actual, {oficial_nombre, oficial_dni}, codigoExpediente(actual), panel.iniciales);
  };
  $('oc-designacion').onclick = () => mostrarImpresion(true);
  async function mostrarImpresion(designacion) {
    if (!datos?.solicitud || editando || esperando || actual?.id !== registro) return;
    let numeros;
    try { numeros = await consultarNumeracionDocumento(registro); }
    catch { $('cert-aviso').textContent = 'No se pudo consultar la numeración. Vuelva a intentar.'; return; }
    const formato = oficial ? formatoOficial(datos.solicitud, designacion, numeros) : formatoCertificacion(actual, datos.solicitud, panel, numeros);
    abrirPrevia(designacion ? 'Designación de Oficial de Compras' : $('cert-titulo').textContent, formato, oficial ? 'Carta' : 'A4', !oficial);
  }
  previa.addEventListener('acta-bases', evento => abrirPrevia(evento.detail.titulo, evento.detail, 'A4'));
  function abrirPrevia(titulo, formato, papel, certificacion = false) {
    previa.classList.toggle('solo-botones', certificacion);
    $('previa-titulo').textContent = 'Vista previa · ' + titulo;
    $('previa-informe').nextElementSibling.textContent = 'Revisa el formato y presiona Imprimir / Guardar PDF. Usa papel ' + papel + ' en orientación vertical.';
    hoja.title = titulo;
    urlFormato = URL.createObjectURL(new Blob([formato.html], {type:'text/html;charset=utf-8'}));
    $('previa-informe').textContent = (formato.rotulo || 'Documento N°') + ' ' + formato.informe;
    $('previa-abrir').href = urlFormato;
    $('previa-imprimir').disabled = true;
    hoja.onload = () => { if (urlFormato && hoja.contentDocument?.querySelector('.papel')) $('previa-imprimir').disabled = false; };
    hoja.src = urlFormato;
    previa.showModal();
  };
  $('previa-imprimir').onclick = () => {
    if (!validarFechasImpresion(hoja.contentDocument)) return;
    hoja.contentWindow.focus();
    hoja.contentWindow.print();
  };
  $('previa-x').onclick = $('previa-volver').onclick = () => previa.close();
  previa.onclose = () => {
    hoja.onload = null;
    hoja.removeAttribute('src');
    $('previa-abrir').removeAttribute('href');
    if (urlFormato) URL.revokeObjectURL(urlFormato);
    urlFormato = null;
  };
  const entidadAlta = $('cert-alta-entidad');
  const nombreAlta = $('cert-alta-nombre');
  const avisoAlta = $('cert-alta-aviso');
  let campoAlta, tipoAlta, elegido, filasAlta = [], modoAlta = 'consulta', ocupadoAlta = false;
  let aprobacion = null;
  function controlesAlta() {
    const lectura = modoAlta === 'consulta';
    entidadAlta.disabled = ocupadoAlta;
    nombreAlta.disabled = ocupadoAlta || lectura;
    $('catalogo-nuevo').disabled = ocupadoAlta;
    $('cert-alta-guardar').disabled = ocupadoAlta || lectura;
    $('cert-alta-guardar').textContent = modoAlta === 'editar' ? 'Actualizar' : 'Guardar';
    $('catalogo-editar').disabled = $('catalogo-eliminar').disabled = ocupadoAlta || !elegido || !lectura;
    $('cert-volver').disabled = ocupadoAlta;
  }
  function seleccionarAlta(item) {
    elegido = item;
    modoAlta = 'consulta';
    nombreAlta.value = item?.nombre ?? '';
    for (const fila of $('catalogo-filas').rows) fila.setAttribute('aria-selected', String(fila.dataset.id === String(item?.id)));
    controlesAlta();
  }
  function mostrarGridAlta(id) {
    const cuerpo = $('catalogo-filas');
    cuerpo.replaceChildren();
    for (const item of filasAlta) {
      const fila = cuerpo.insertRow();
      fila.dataset.id = item.id;
      const boton = document.createElement('button');
      boton.type = 'button'; boton.textContent = item.nombre;
      boton.onclick = () => { if (!ocupadoAlta) { avisoAlta.textContent = ''; seleccionarAlta(item); } };
      fila.insertCell().append(boton);
    }
    if (aprobacion) {
      for (let i = filasAlta.length; i < 4; i++) {
        const fila = cuerpo.insertRow();
        fila.setAttribute('aria-hidden', 'true');
        fila.insertCell();
      }
    }
    seleccionarAlta(filasAlta.find(item=>item.id === id) ?? null);
  }
  async function gestionarAlta(accion) {
    if (ocupadoAlta) return;
    const previo = elegido;
    const valor = nombreAlta.value.trim();
    if ((accion === 'crear' || accion === 'editar') && !valor) { avisoAlta.textContent = 'Ingrese un nombre.'; return; }
    const entidad = entidadAlta.value;
    ocupadoAlta = true; controlesAlta();
    avisoAlta.textContent = '';
    try {
      const parametros = {token,entidad,accion,registro:previo?.id ?? null,anterior:previo?.nombre ?? null,valor};
      const {data,error} = aprobacion && tipoAlta === 'nomenclatura'
        ? await db.rpc('gestionar_nomenclatura_conformacion', parametros)
        : !aprobacion && oficial && tipoAlta === 'nomenclatura'
        ? await db.rpc('gestionar_nomenclatura_dec', parametros)
        : await db.rpc('gestionar_catalogo_certificacion', {...parametros,tipo:tipoAlta});
      if (error) throw error;
      filasAlta = data.filas;
      if (aprobacion) {
        if (data.entidades?.length) {
          entidadAlta.replaceChildren(...data.entidades.map(e => new Option(e.nombre + ' · ' + e.ruc, e.ruc)));
          entidadAlta.value = entidad;
        }
        if (entidad === panel.ruc) aprobacion.actualizar(filasAlta, accion === 'crear' ? data.id : null);
      } else if (entidad === datos.ruc) {
        const nombres = filasAlta.map(i=>i.nombre);
        const clave = tipoAlta === 'nomenclatura' ? 'nomenclaturas' : 'dependencias';
        const camposTipo = tipoAlta === 'nomenclatura' ? ['nomenclatura'] : ['destino','solicitante'];
        const seleccion = camposTipo.map(c=>campos[c].value);
        const nuevo = filasAlta.find(i=>i.id === data.id)?.nombre;
        datos[clave] = nombres;
        if (accion === 'editar' && datos.solicitud && nuevo !== previo.nombre) {
          const usados = camposTipo.filter(c=>datos.solicitud[c]?.toUpperCase() === previo.nombre.toUpperCase());
          if (oficial && tipoAlta === 'dependencia' && datos.solicitud.oficial_dependencia === previo.nombre) datos.solicitud.oficial_dependencia = nuevo;
          if (usados.length && !oficial) datos.solicitud.version++;
          for (const c of usados) datos.solicitud[c] = nuevo;
        }
        opcionesCert();
        camposTipo.forEach((c,i)=>{
          if (accion === 'editar' && seleccion[i] === previo.nombre) campos[c].value = nuevo;
        });
        if (editando && accion === 'crear') campos[campoAlta].value = nuevo;
      }
      mostrarGridAlta(accion === 'eliminar' ? null : data.id);
      avisoAlta.textContent = {crear:'Registro guardado.',editar:'Registro actualizado.',eliminar:'Registro eliminado.',listar:filasAlta.length ? '' : 'Esta entidad aún no tiene registros.'}[accion];
    } catch (error) {
      avisoAlta.textContent = error.code === '23503' && accion === 'eliminar' ? 'Este registro ya se usa en una solicitud.' :
        error.code === '23505' ? 'Ya existe ese nombre en esta entidad.' :
        error.code === '40001' ? 'El registro cambió. Vuelva a abrir el catálogo.' : 'No se pudo completar la operación.';
    } finally { ocupadoAlta = false; controlesAlta(); }
  }
  async function cargarAlta() {
    filasAlta = []; mostrarGridAlta(null);
    await gestionarAlta('listar');
  }
  function abrirCatalogo(campo, entidades, ruc, origen = null) {
    aprobacion = origen;
    selector.classList.toggle('cuatro-filas', !!origen);
    campoAlta = campo;
    tipoAlta = campo === 'nomenclatura' ? 'nomenclatura' : 'dependencia';
    const nomen = tipoAlta === 'nomenclatura';
    $('cert-lista-titulo').textContent = nomen ? 'Nomenclaturas por entidad' : 'Dependencias por entidad';
    $('catalogo-columna').textContent = $('cert-alta-etiqueta').textContent = nomen ? 'Nomenclatura' : 'Nombre de la dependencia';
    nombreAlta.maxLength = origen && nomen ? 150 : 500;
    entidadAlta.replaceChildren(...entidades.map(e => new Option(e.nombre + ' · ' + e.ruc, e.ruc)));
    entidadAlta.value = ruc;
    selector.showModal();
    cargarAlta();
  }
  selector.addEventListener('catalogo-aprobacion', ({detail}) => {
    abrirCatalogo(detail.campo, [{nombre:panel.entidad, ruc:panel.ruc}], panel.ruc, detail);
  });
  for (const boton of formulario.querySelectorAll('[data-lista]')) {
    boton.onclick = () => abrirCatalogo(boton.dataset.lista, datos.entidades_catalogo, datos.ruc);
  }
  entidadAlta.onchange = cargarAlta;
  $('catalogo-nuevo').onclick = () => { seleccionarAlta(null); modoAlta = 'crear'; avisoAlta.textContent = ''; controlesAlta(); nombreAlta.focus(); };
  $('catalogo-editar').onclick = () => { modoAlta = 'editar'; avisoAlta.textContent = ''; controlesAlta(); nombreAlta.focus(); };
  $('cert-alta').onsubmit = e => { e.preventDefault(); if (modoAlta !== 'consulta') gestionarAlta(modoAlta); };
  $('catalogo-eliminar').onclick = async () => {
    const registro = elegido;
    if (registro && await confirmarEliminacion(registro.nombre) && elegido === registro) gestionarAlta('eliminar');
  };
  selector.oncancel = e => { if (ocupadoAlta) e.preventDefault(); };
  $('cert-volver').onclick = () => selector.close();
  formulario.onsubmit = async evento => {
    evento.preventDefault();
    if (!editando || esperando || !formulario.reportValidity()) return;
    const ficha = Object.fromEntries(new FormData(formulario));
    if (oficial) {
      delete ficha.informe;
      ficha.oficial_dependencia = datos.solicitud?.oficial_dependencia || ficha.solicitante;
    } else ficha.informe = datos.solicitud?.informe || '0';
    esperando = true; controlesCert();
    try {
      datos = await consultar(ficha);
      if (actual?.id === registro) {
        if (oficial) actual.tipo_evaluadores = datos.tipo_evaluadores;
        actual.etapa_seleccion = datos.etapa_seleccion;
        actual.fecha_estado = datos.fecha_estado;
        if (actual.version_ficha + 1 === datos.version_ficha) actual.version_ficha = datos.version_ficha;
        mostrar(actual);
        $('cert-codigo').textContent = codigoExpediente(actual);
      }
      opcionesCert();
      llenar(datos.solicitud);
      editando = false;
      $('cert-aviso').textContent = 'Solicitud guardada.';
    } catch (error) {
      $('cert-aviso').textContent = error.code === '40001' ? 'La solicitud cambió en otra sesión. Cierre y vuelva a abrirla.' :
        oficial && error.code === 'P0002' ? 'Seleccione una nomenclatura y dependencias vigentes de la entidad.' :
        oficial && error.code === '22023' ? 'Revise los datos y la configuración del tipo de documento.' : 'No se pudo guardar. Revise los campos y vuelva a intentarlo.';
    } finally { esperando = false; controlesCert(); }
  };
})();