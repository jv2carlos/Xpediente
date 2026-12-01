(() => {
  const dialog = $('evaluadores'), auxiliar = $('ev-aux'), aviso = $('ev-aviso');
  const formularios = {propuesta: $('ev-propuesta'), comite: $('ev-comite')};
  let id, guardados = {}, edicion = null, ocupado = false, listo = false;

  const referencias = {propuesta:{},comite:{}};
  const anioActual = () => new Intl.DateTimeFormat('es-PE',{year:'numeric',timeZone:'America/Lima'}).format(new Date());
  const combos = [formularios.propuesta.elements.destino, formularios.propuesta.elements.solicitante];
  let dependencias = [];
  const nomenclaturas = {propuesta:[], comite:[]};
  function opcionesNomen(clave, valor, historico) {
    const combo = formularios[clave].elements.nomenclatura;
    combo.replaceChildren(new Option('Seleccione una nomenclatura…',''),...nomenclaturas[clave].map(item =>
      new Option(nomenclaturaConAnio(item.nombre,clave),String(item.id))));
    combo.value = String(valor ?? '');
    if (!combo.value && historico) {
      combo.add(new Option(nomenclaturaConAnio(historico,clave),''));
      combo.selectedIndex = combo.options.length-1;
    }
  }
  const clavesNomen = {propuesta:'nomenclatura_dec', comite:'nomenclatura_comite'};
  function opcionesDependencias() {
    for (const combo of combos) {
      const anterior = combo.value;
      combo.replaceChildren(new Option('Seleccione una dependencia…',''),...dependencias.map(d=>new Option(d.nombre,String(d.id))));
      combo.value = anterior;
    }
  }
  for (const combo of combos) combo.onchange = () => {
    referencias.propuesta[combo.name] = combo.value;
  };
  function controles() {
    $('ev-modo').textContent = ocupado ? 'Procesando…' : edicion ? 'Edición' : 'Solo lectura';
    $('ev-cerrar').disabled = ocupado;
    for (const [clave,form] of Object.entries(formularios)) {
      const activo = edicion === clave, existe = !!guardados[clave];
      for (const campo of form.querySelectorAll('input')) campo.readOnly = campo.name === 'nomenclatura' || !activo || ocupado;
      for (const combo of form.querySelectorAll('select')) combo.disabled = !activo || ocupado;
      form.classList.toggle('ev-creando',activo && !existe);
      const permite = selector => form.querySelector(selector);
      permite('[data-new]').textContent = activo && !existe ? 'Guardar' : 'Nuevo';
      permite('[data-edit]').textContent = activo && existe ? 'Actualizar' : 'Editar';
      permite('[data-new]').disabled = !listo || ocupado || existe || (!!edicion && !activo);
      permite('[data-edit]').disabled = !listo || ocupado || !existe || (!!edicion && !activo);
      permite('[data-cancel]').disabled = !activo || ocupado;
      permite('[data-print]').disabled = !existe || !!edicion || ocupado;
      for (const boton of form.querySelectorAll('[data-catalogo]')) boton.disabled = !activo || ocupado;
    }
    dialog.querySelector('[data-members]').disabled = edicion !== 'propuesta' || ocupado;
    dialog.querySelector('[data-team]').disabled = !listo || ocupado || (!guardados.propuesta && edicion !== 'propuesta');
  }
  function nomenclaturaConAnio(nombre, clave) {
    if (!nombre) return '';
    const anio = guardados[clave]?.ficha.anio_nomenclatura || anioActual();
    return anio + '-' + nombre.replace(/^(?:[12]\d{3}\s*-\s*)+/,'');
  }
  function llenar(clave) {
    referencias[clave] = {...guardados[clave]?.ficha._catalogo};
    opcionesNomen(clave,referencias[clave][clavesNomen[clave]],guardados[clave]?.ficha.nomenclatura);
    if (clave === 'propuesta') {
      opcionesDependencias();
      for (const combo of combos) {
        const historico = guardados.propuesta?.ficha[combo.name];
        const item = dependencias.find(d=>String(d.id) === String(referencias.propuesta[combo.name])) ||
          dependencias.find(d=>d.nombre === historico);
        if (item) referencias.propuesta[combo.name] = item.id;
        else if (historico) combo.append(new Option(historico,''));
        combo.selectedIndex = item ? dependencias.indexOf(item)+1 : historico ? combo.options.length-1 : 0;
      }
    }
    for (const campo of formularios[clave].querySelectorAll('input')) {
      const valor = guardados[clave]?.ficha[campo.name] ?? '';
      campo.value = campo.name === 'nomenclatura' ? nomenclaturaConAnio(valor, clave) : valor;
    }
  }
  async function consultar(extra = {}) {
    const {data,error} = await db.rpc('evaluadores_expediente',{token,registro:id,...extra});
    if (error) throw error;
    return data;
  }
  $('abrir-evaluadores').onclick = async () => {
    if (!actual || modo !== 'consulta' || ocupado) return;
    id = actual.id; guardados = {}; edicion = null; listo = false; ocupado = true;
    $('ev-codigo').textContent = $('codigo').textContent;
    $('ev-den').value = actual.denominacion ?? '';
    $('ev-cuantia').value = actual.cuantia == null ? '' : moneda.format(actual.cuantia);
    $('ev-plazo').value = actual.plazo_entrega ?? '';
    $('ev-objeto').value = actual.objeto_contractual ?? '';
    aviso.textContent = ''; llenar('propuesta'); llenar('comite'); controles(); dialog.showModal();
    try {
      const [fichas,catalogoDependencias,catalogoComite,catalogoDec] = await Promise.all([consultar(),db.rpc('gestionar_catalogo_certificacion',{token,entidad:panel.ruc,tipo:'dependencia',accion:'listar'}),db.rpc('gestionar_nomenclatura_comite',{token,entidad:panel.ruc,accion:'listar',registro:null,anterior:null,valor:null}),db.rpc('gestionar_nomenclatura_dec',{token,entidad:panel.ruc,accion:'listar',registro:null,anterior:null,valor:null})]);
      if (catalogoComite.error) throw catalogoComite.error;
      nomenclaturas.comite = catalogoComite.data.filas;
      if (catalogoDec.error) throw catalogoDec.error;
      nomenclaturas.propuesta = catalogoDec.data.filas;
      if (catalogoDependencias.error) throw catalogoDependencias.error;
      dependencias = catalogoDependencias.data.filas;
      guardados = fichas; llenar('propuesta'); llenar('comite'); listo = true;
    }
    catch { aviso.textContent = 'No se pudo cargar Evaluadores. Cierre y vuelva a abrir el formulario.'; }
    finally { ocupado = false; controles(); }
  };
  function cerrar() {
    if (!ocupado && (!edicion || confirm('¿Descartar los cambios de esta sección?'))) dialog.close();
  }
  $('ev-cerrar').onclick = cerrar;
  dialog.oncancel = e => { e.preventDefault(); cerrar(); };
  function iniciar(clave) {
    edicion = clave; aviso.textContent = ''; controles(); formularios[clave].elements.oficio.focus();
  }
  $('ev-aux-volver').onclick = () => auxiliar.close();
  for (const [clave,form] of Object.entries(formularios)) {
    form.elements.nomenclatura.onchange = () => { referencias[clave][clavesNomen[clave]] = form.elements.nomenclatura.value; };
    form.onsubmit = async e => {
      e.preventDefault();
      if (ocupado || edicion !== clave || !form.reportValidity()) return;
      const ficha = Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim().toLocaleUpperCase("es-PE")]));
      if (clave === 'propuesta') {
        for (const combo of combos) {
          referencias.propuesta[combo.name] = combo.value;
          ficha[combo.name] = combo.selectedOptions[0].text;
        }
        for (const campo of form.querySelectorAll('input[required]')) {
          if (!campo.value.trim()) { aviso.textContent = 'Complete el campo '+(campo.getAttribute('aria-label') || campo.name)+'.'; campo.focus(); return; }
        }
      }
      if (clave === 'comite') {
        for (const campo of form.querySelectorAll('input[required]')) {
          if (!campo.value.trim()) { aviso.textContent = 'Complete el campo '+campo.name+'.'; campo.focus(); return; }
        }
      }
      delete referencias[clave].nomenclatura;
      referencias[clave][clavesNomen[clave]] = form.elements.nomenclatura.value;
      ficha._catalogo = referencias[clave];
      if (!/^[0-9]+$/.test(ficha.oficio)) { aviso.textContent = 'Ingrese el número de oficio.'; form.elements.oficio.focus(); return; }
      ocupado = true; controles();
      try {
        guardados = await consultar({bloque:clave,ficha,revision:guardados[clave]?.version ?? null});
        if (guardados.expediente && actual?.id === id) {
          const cambio = guardados.expediente;
          actual.etapa_seleccion = cambio.etapa_seleccion;
          actual.fecha_estado = cambio.fecha_estado;
          if (actual.version_ficha + 1 === cambio.version_ficha) actual.version_ficha = cambio.version_ficha;
          mostrar(actual);
        }
        edicion = null; llenar('propuesta'); llenar('comite'); aviso.textContent = 'Sección guardada.';
      } catch(error) {
        aviso.textContent = error.code === '40001' ? 'La sección cambió en otra sesión. Vuelva a abrir el formulario.' : 'No se pudo guardar. Revise los datos e intente nuevamente.';
      } finally { ocupado = false; controles(); }
    };
    for (const selector of ['[data-new]','[data-edit]']) form.querySelector(selector).onclick = () => {
      if (edicion === clave) form.requestSubmit(); else iniciar(clave);
    };
    form.querySelector('[data-cancel]').onclick = () => { edicion = null; llenar(clave); aviso.textContent = ''; controles(); };
    for (const boton of form.querySelectorAll('[data-catalogo]')) {
      boton.onclick = () => abrirCatalogo(clave,boton.dataset.catalogo);
    }
    for (const campo of form.querySelectorAll('input')) {
      campo.oninput = () => {
        if (campo.inputMode === 'numeric') campo.value = campo.value.replace(/\D/g,'');
        else if (campo.type !== 'date') {
          const pos = campo.selectionStart;
          const texto = campo.value.toLocaleUpperCase('es-PE');
          if (campo.value !== texto) { campo.value = texto; campo.setSelectionRange(pos,pos); }
        }
        delete referencias[clave][campo.name];
      };
    }
    form.querySelector('[data-print]').onclick = () => {
      if (clave === 'propuesta') { previsualizar(false); return; }
      document.body.classList.add('ev-print','ev-'+clave);
      for (const campo of dialog.querySelectorAll('input,textarea,select')) {
        const valor = document.createElement('span'); valor.className = 'ev-impreso'; valor.textContent = campo.tagName === 'SELECT' ? (campo.selectedOptions[0]?.text ?? '') : campo.value;
        campo.after(valor);
      }
      try { window.print(); }
      finally {
        dialog.querySelectorAll('.ev-impreso').forEach(n=>n.remove());
        document.body.classList.remove('ev-print','ev-'+clave);
      }
    };
  }
  const catalogo = $('ev-catalogo'), nombre = $('ev-cat-nombre'), mensaje = $('ev-cat-aviso');
  let claveCatalogo, campoCatalogo, tipo, elegido, accion, trabajando = false;
  function esOficioDec() {
    return claveCatalogo === 'propuesta' && campoCatalogo === 'nomenclatura';
  }
  function claveReferencia() {
    if (tipo !== 'nomenclatura') return campoCatalogo;
    return esOficioDec() ? 'nomenclatura_dec' : 'nomenclatura_comite';
  }
  function botonesCatalogo() {
    nombre.disabled = trabajando || accion === 'consulta';
    $('ev-cat-cerrar').disabled = trabajando;
    $('ev-cat-nuevo').disabled = trabajando;
    $('ev-cat-guardar').disabled = trabajando || accion === 'consulta';
    $('ev-cat-guardar').textContent = accion === 'editar' ? 'Actualizar' : 'Guardar';
    for (const id of ['ev-cat-editar','ev-cat-eliminar','ev-cat-elegir']) $(id).disabled = trabajando || !elegido || accion !== 'consulta';
  }
  function seleccionar(item) {
    elegido = item; accion = 'consulta'; nombre.value = item?.nombre ?? '';
    for (const fila of $('ev-cat-filas').rows) fila.setAttribute('aria-selected',String(fila.dataset.id === String(item?.id)));
    botonesCatalogo();
  }
  function usar(item) {
    const campo = formularios[claveCatalogo].elements[campoCatalogo];
    campo.value = campo.tagName === 'SELECT' ? String(item.id) : tipo === 'nomenclatura' ? nomenclaturaConAnio(item.nombre, claveCatalogo) : item.nombre;
    if (tipo === 'nomenclatura') delete referencias[claveCatalogo].nomenclatura;
    referencias[claveCatalogo][claveReferencia()] = item.id;
  }
  async function gestionar(operacion) {
    if (trabajando) return;
    trabajando = true; botonesCatalogo(); mensaje.textContent = '';
    try {
      const parametros = {token,entidad:panel.ruc,accion:operacion,registro:elegido?.id ?? null,anterior:elegido?.nombre ?? null,valor:nombre.value.trim().toLocaleUpperCase('es-PE')};
      let rpc = 'gestionar_catalogo_certificacion';
      if (tipo === 'nomenclatura') rpc = esOficioDec() ? 'gestionar_nomenclatura_dec' : 'gestionar_nomenclatura_comite';
      else parametros.tipo = tipo;
      const {data,error} = await db.rpc(rpc,parametros);
      if (error) throw error;
      if (tipo === 'nomenclatura') {
        nomenclaturas[claveCatalogo] = data.filas;
        opcionesNomen(claveCatalogo,formularios[claveCatalogo].elements.nomenclatura.value);
      }
      if (tipo === 'dependencia') {
        dependencias = data.filas;
        opcionesDependencias();
      }
      const filas = $('ev-cat-filas'); filas.replaceChildren();
      for (const item of data.filas) {
        const fila = filas.insertRow(); fila.dataset.id = item.id;
        const boton = document.createElement('button'); boton.type = 'button'; boton.textContent = item.nombre;
        boton.onclick = () => { if (!trabajando) seleccionar(item); };
        fila.insertCell().append(boton);
      }
      const id = data.id ?? referencias[claveCatalogo][claveReferencia()];
      seleccionar(data.filas.find(x=>String(x.id) === String(id)) ?? null);
      if (operacion === 'eliminar' && !data.filas.some(x=>x.id===referencias[claveCatalogo][claveReferencia()])) {
        if (referencias[claveCatalogo][claveReferencia()]) formularios[claveCatalogo].elements[campoCatalogo].value = '';
        delete referencias[claveCatalogo][claveReferencia()];
      }
      if (elegido && (operacion === 'crear' || operacion === 'editar')) usar(elegido);
      mensaje.textContent = operacion === 'listar' ? (data.filas.length ? '' : 'Todavía no hay registros en esta entidad.') : 'Cambio guardado.';
    } catch (error) {
      mensaje.textContent = error.code === '23503' ? 'Este registro ya se usa en una solicitud y no se puede eliminar.' : error.code === '23505' ? 'Este nombre ya existe en la entidad.' : 'No se pudo completar la operación. Vuelva a cargar el catálogo.';
    } finally { trabajando = false; botonesCatalogo(); }
  }
  function abrirCatalogo(clave,campo) {
    claveCatalogo = clave; campoCatalogo = campo; tipo = campo === 'nomenclatura' ? campo : 'dependencia';
    $('ev-cat-titulo').textContent = esOficioDec() ? 'Nomenclatura solicitud evaluadores DEC' : tipo === 'nomenclatura' ? 'Nomenclaturas de la solicitud para designar miembros del comité' : 'Dependencias por entidad';
    $('ev-cat-col').textContent = $('ev-cat-label').textContent = tipo === 'nomenclatura' ? 'Nomenclatura' : 'Dependencia';
    $('ev-cat-entidad').textContent = panel.entidad + ' · ' + panel.ruc;
    $('ev-cat-filas').replaceChildren(); seleccionar(null); catalogo.showModal(); gestionar('listar');
  }
  nombre.oninput = () => {nombre.value = nombre.value.toLocaleUpperCase('es-PE');};
  $('ev-cat-nuevo').onclick = () => { seleccionar(null); accion = 'crear'; botonesCatalogo(); nombre.focus(); };
  $('ev-cat-editar').onclick = () => { accion = 'editar'; botonesCatalogo(); nombre.focus(); };
  $('ev-cat-form').onsubmit = e => { e.preventDefault(); if (accion !== 'consulta' && nombre.value.trim()) gestionar(accion); };
  $('ev-cat-eliminar').onclick = () => { if (elegido && confirm('¿Eliminar «'+elegido.nombre+'» de esta entidad?')) gestionar('eliminar'); };
  $('ev-cat-elegir').onclick = () => { if (elegido) { usar(elegido); catalogo.close(); } };
  $('ev-cat-cerrar').onclick = () => catalogo.close();
  catalogo.oncancel = e => { if (trabajando) e.preventDefault(); };
  dialog.querySelector('[data-members]').onclick = () => formularios.propuesta.elements.integrante_0.focus();
  function previsualizar(conformacion) {
    const form = formularios.propuesta;
    const propuesta = Object.fromEntries([...form.elements].filter(c => c.name).map(c => [c.name,
      c.tagName === 'SELECT' ? (c.selectedOptions[0]?.text ?? '') : c.value]));
    if (!form.elements.nomenclatura.value && !guardados.propuesta?.ficha.nomenclatura) propuesta.nomenclatura = '';
    vistaComite(conformacion, actual, propuesta, $('ev-codigo').textContent, panel.iniciales, $('ev-cuantia').value);
  }
  dialog.querySelector('[data-team]').onclick = () => previsualizar(true);
})();

function vistaComite(conformacion, expediente, propuesta, codigo, iniciales, importe) {
  const previa = document.createElement('dialog');
  previa.setAttribute('aria-label', 'Vista previa · ' + codigo);
  previa.style.cssText = 'width:min(1000px,96vw);height:92vh;padding:0;border:2px solid #193f61;background:#dde5eb';
  const marco = document.createElement('iframe');
  marco.title = 'Vista previa de impresión · ' + codigo;
  marco.style.cssText = 'display:block;width:100%;height:100%;border:0';
  previa.append(marco);
  document.body.append(previa);
  previa.addEventListener('close', () => previa.remove(), {once:true});
  previa.showModal();
  const ventana = marco.contentWindow;
  const esc = valor => String(valor ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fecha = valor => /^\d{4}-\d{2}-\d{2}$/.test(valor) ? valor.split('-').reverse().join('/') : valor;
  const oficio = [propuesta.oficio, propuesta.nomenclatura].filter(Boolean).join('-');
  const tipo = expediente.tipo_procedimiento;
  const tramite = [tipo, 'N°', codigo.replace(/^[^-]+(?:-[A-Z]+)*-(?=\d)/,'').split('-').slice(0,-1).join('-')].join(' ');
  const titulo = conformacion ? 'CONFORMACIÓN DE COMITÉ' : 'SOLICITUD Y PROPUESTA DE MIEMBROS PARA CONFORMAR LOS EVALUADORES';
  const banda = (n, nombre) => `<tr><th class="num">${n}</th><th colspan="3">${nombre}</th></tr>`;
  const fila = (n, nombre, dato) => `<tr><th class="num">${n}</th><th>${nombre}</th><td colspan="2">${esc(dato)}</td></tr>`;
  const bloque = (n, nombre, cuerpo) => banda(n,nombre)+`<tr><th></th><td colspan="3">${cuerpo}</td></tr>`;
  const miembros = (indices, cargos) => `<tr><th></th><th>CARGO</th><th>NOMBRES Y APELLIDOS · DNI</th><th>DEPENDENCIA</th></tr>` + indices.map((i,j)=>`<tr><th></th><th>${cargos[j]}</th><td>${esc([propuesta['integrante_'+i],propuesta['dni_'+i]].filter(Boolean).join(' - '))}</td><td>${esc(propuesta['dependencia_'+i])}</td></tr>`).join('');
  const firma = (n, cargo) => `<tr><th class="num">${n}</th><td colspan="3" class="firma"></td></tr><tr><th></th><th colspan="3" class="centro">${cargo}</th></tr>`;
  const legal = 'Artículo 56. Evaluadores 56.1. Los procedimientos de selección competitivos se encuentran a cargo de evaluadores, conforme a los siguientes tipos: a) Oficial de compra: comprador público de la DEC. b) Comité: conformado por tres integrantes de los cuales al menos uno es comprador público de la DEC y uno es experto o profesional que cuente con conocimiento técnico y/o experiencia en el objeto de contratación. c) Jurado: conformado por tres o cinco expertos en el objeto de contratación.';
  const legal59 = 'Artículo 59. Comité 59.1. La autoridad de la gestión administrativa designa a los integrantes titulares y suplentes de los comités. Los suplentes solo actúan en ausencia de los titulares, tomando su lugar en adelante. En dicho caso, la autoridad de la gestión administrativa evalúa el motivo de la ausencia del titular a efectos de determinar su responsabilidad, si la hubiere.';
  const encabezado = `<header>${titulo}${conformacion?'':`<small>${esc(iniciales)}</small>`}</header><h2>${esc(tramite)}</h2>`;
  const tabla = cuerpo => `<table><colgroup><col style="width:6%"><col style="width:32%"><col style="width:36%"><col style="width:26%"></colgroup>${cuerpo}</table>`;
  let paginas;
  if (conformacion) {
    paginas=[encabezado+tabla(
      banda(1,'DATOS DEL DOCUMENTO')+fila('','N°',oficio)+fila('','Fecha',fecha(propuesta.fecha))+
      banda(2,'DATOS DEL PROCEDIMIENTO DE SELECCIÓN')+
      fila('2.1','TIPO DE PROCEDIMIENTO',tipo)+fila('2.2','OBJETO CONTRACTUAL',expediente.objeto_contractual)+
      fila('2.3','DENOMINACIÓN DE LA CONVOCATORIA',expediente.denominacion)+fila('2.4','CUANTÍA DE LA CONTRATACIÓN',importe)+fila('2.5','NÚMERO DE REFERENCIA DEL PAC',expediente.nro_ref_pac)+
      banda(4,'DATOS DEL REQUERIMIENTO')+fila('','Nro. requerimiento / expediente',expediente.nro_rq)+fila('','Fecha de recepción',fecha(expediente.fecha_recepcion))+
      banda(5,'DATOS DE LOS MIEMBROS TITULARES DEL COMITÉ DE SELECCIÓN')+miembros([0,2,4],['Presidente','Primer miembro','Segundo miembro'])+
      banda(6,'DATOS DE LOS MIEMBROS SUPLENTES DEL COMITÉ DE SELECCIÓN')+miembros([1,3,5],['Suplente del presidente','Suplente del primer miembro','Suplente del segundo miembro'])+
      bloque(8,'BASE LEGAL',`<div class="legal">${legal}<br>${legal59}</div>`)+bloque(9,'OBSERVACIONES','&nbsp;')+
      bloque(10,'DECISIÓN QUE SE ADOPTA','Procédase a designar a los miembros titulares y suplentes del procedimiento mencionado en el numeral 2, de acuerdo con el detalle de los numerales 6 y 7 del presente documento.')+
      firma(11,'NOMBRE, DENOMINACIÓN DEL CARGO Y FIRMA DEL FUNCIONARIO COMPETENTE'))];
  } else {
    paginas=[encabezado+'<h3>SOLICITUD DE MIEMBROS DEL COMITÉ</h3><aside>(PARA SER LLENADO POR EL ÓRGANO ENCARGADO DE LAS CONTRATACIONES DE LA ENTIDAD)</aside>'+tabla(
      banda(1,'DATOS DEL DOCUMENTO')+fila('','OFICIO N°',oficio)+fila('','REFERENCIA',propuesta.referencia)+fila('','Fecha',fecha(propuesta.fecha))+
      fila(2,'DEPENDENCIA A LA CUAL SE SOLICITA LA PROPUESTA',propuesta.destino)+fila(3,'DEPENDENCIA QUE SOLICITA LA PROPUESTA',propuesta.solicitante)+
      banda(4,'DATOS DEL PROCEDIMIENTO DE SELECCIÓN')+fila('4.1','DENOMINACIÓN DE LA CONVOCATORIA',expediente.denominacion)+fila('4.2','TIPO DE PROCEDIMIENTO DE SELECCIÓN',tipo)+fila('4.3','NOMENCLATURA DEL PROCEDIMIENTO',tramite)+fila('4.4','CUANTÍA DE LA CONTRATACIÓN',importe)+
      banda(6,'PROPUESTA DE LA DEPENDENCIA ENCARGADA DE LAS CONTRATACIONES DE LA ENTIDAD')+miembros([0,1],['Presidente público titular','Comprador público suplente'])+
      bloque(7,'SOLICITUD DE PROPUESTA','Por medio de la presente, se solicita proponer a los miembros que van a integrar el comité, de los cuales al menos uno es comprador público de la DEC y uno es experto o profesional que cuente con conocimiento técnico y/o experiencia en el objeto de contratación. Se debe proponer también a los miembros suplentes, precisando a qué titular reemplazará en caso de ausencia.')+
      bloque(8,'BASE LEGAL',`<div class="legal">${legal}</div>`)+bloque(9,'OBSERVACIONES','&nbsp;')+firma(10,'NOMBRE, DENOMINACIÓN DEL CARGO Y FIRMA DEL JEFE DE LA DEPENDENCIA ENCARGADA DE LAS CONTRATACIONES')),
      '<h3>PROPUESTA DE MIEMBROS DEL COMITÉ</h3><aside>(PARA SER LLENADO POR EL ÁREA USUARIA O ÁREA COMPETENTE)</aside>'+tabla(bloque(12,'PROPUESTA DE MIEMBRO(S) TITULAR(ES) Y SUPLENTE(S)','Sobre la base del pedido formulado por la dependencia encargada de las contrataciones, se propone lo siguiente:')+miembros([2,3,4,5],['Primer miembro','Suplente','Segundo miembro','Suplente'])+bloque(13,'OBSERVACIONES','&nbsp;')+firma(14,'NOMBRE, DENOMINACIÓN DEL CARGO Y FIRMA DEL FUNCIONARIO RESPONSABLE DEL ÁREA USUARIA O DEL ÁREA COMPETENTE'))];
  }
  const css=`@page{size:${conformacion?'A4':'letter'} portrait;margin:0}*{box-sizing:border-box}body{margin:0;background:#dde5eb;color:#111;font:10pt Arial,sans-serif}nav{position:sticky;top:0;background:#193f61;color:white;padding:12px;z-index:1}button{padding:7px 12px;margin:0 5px}article{background:white;width:${conformacion?'210mm':'215.9mm'};height:${conformacion?'297mm':'279.4mm'};padding:${conformacion?'8mm 11mm':'10mm 17mm'};margin:10px auto;display:flex;flex-direction:column;break-after:page}article:last-child{break-after:auto}main{flex:1;min-height:0}section{font-size:${conformacion?'9':'9.2'}pt}header,h2,h3,aside{border:1px solid black;margin:0;padding:4px}header,h2{text-align:center;background:#83daee;font-weight:bold;font-size:13pt}header{position:relative}small{position:absolute;right:3px;bottom:2px;font-size:6pt}h2{background:#c9ebf6;font-size:12pt}h3,aside{background:#eee}aside{font-size:7pt}table{width:100%;border-collapse:collapse;table-layout:fixed}td,th{border:1px solid #222;padding:2.5px 4px;overflow-wrap:anywhere;vertical-align:middle}th{background:#c9ebf6;text-align:left}th.num,.centro{text-align:center}.legal{color:#153dad;font-size:.9em}.firma{height:${conformacion?'19mm':'24mm'}}footer{text-align:center;font-size:8pt;margin-top:2mm}@media print{body{background:white}nav{display:none}article{margin:0}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}}`;
  const doc=ventana.document;
  doc.open();
  doc.write(`<!doctype html><html lang="es"><meta charset="utf-8"><title>${titulo} · ${esc(codigo)}</title><style>${css}</style><nav>Vista previa · ${esc(codigo)} <button id="imprimir">Imprimir / Guardar PDF</button><button id="cerrar">Cerrar</button></nav>${paginas.map((p,i)=>`<article><main><section>${p}</section></main><footer>${i+1} de ${paginas.length}</footer></article>`).join('')}</html>`);
  doc.close();
  function ajustar() {
    for(const main of doc.querySelectorAll('main')) {
      const section=main.firstElementChild;
      section.style.zoom='1';
      if(section.offsetHeight>main.clientHeight) section.style.zoom=String((main.clientHeight-2)/section.offsetHeight);
    }
  }
  ajustar();
  ventana.onbeforeprint=ajustar;
  doc.getElementById('imprimir').onclick=()=>{ajustar();ventana.focus();ventana.print();};
  doc.getElementById('cerrar').onclick=()=>previa.close();
  return true;
}