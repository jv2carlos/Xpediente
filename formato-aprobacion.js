// Las coordenadas de las casillas se expresan sobre una hoja de referencia de 580 × 820.
const casillasAprobacion = {"sol":[["inicial",528,20,552,38],
    ["procedimiento",36,41,552,70],
    ["rotuloDocumento",186,100,325,117],
    ["documento",327,101,552,117],
    ["ref",327,118,552,139],
    ["fecha",327,140,552,161],
    ["dependencia",59,177,552,196],
    ["den",223,259,552,319],
    ["rq",366,321,552,338],
    ["recepcion",366,341,552,356],
    ["poi",366,377,552,386],
    ["pac",366,388,552,397],
    ["fechaCcp",366,418,552,428],
    ["ccp",366,430,552,439],
    ["pagos",84,457,552,469],
    ["numeroVisacion",39,670,56,680],
    ["numeroFirma",39,713,56,723]],"anx":[["tituloAnexo",160,20,436,30.5],
    ["subtituloAnexo",50,30.5,546,40.5],
    ["inicial",493,20,545,39],
    ["procedimiento",50,41,546,65],
    ["den",159,83,545,118],
    ["prog",159,119,219,138],
    ["pac",309,119,337,138],
    ["objeto",460,119,545,138],
    ["poi",159,140,219,166],
    ["recepcion",437,140,545,152],
    ["fecha",437,154,545,166],
    ["competitivo",309,168,545,188],
    ["procedimiento2",159,191,545,211],
    ["segmentacion",159,222,545,248],
    ["alcance",136,271,545,312],
    ["rq",220,313,337,346],
    ["recepcion2",460,313,545,346],
    ["noObj",338,357,545,376],
    ["version",220,378,337,408],
    ["marcaSi",437,388,459,407],
    ["marcaNo",521,388,545,407],
    ["refCuantia",245,429,545,445],
    ["evaluador",245,551,337,577],
    ["designacion",338,560,545,577]]};

function habilitarCeldaAnexo(celda, etiqueta) {
  celda.contentEditable = 'plaintext-only';
  celda.title = 'Puedes Editar los campos de color celeste';
  celda.setAttribute('aria-label', etiqueta);
  celda.addEventListener('keydown', evento => {
    if (evento.key === 'Enter') {
      evento.preventDefault();
      celda.blur();
    }
  });
}

function tablaCertificacionAnexo(valores) {
  const tabla = document.createElement('table');
  tabla.className = 'ap-certificacion-anexo';
  const grupo = document.createElement('colgroup');
  for (const ancho of [24, 18, 14, 10, 10, 24]) {
    const columna = document.createElement('col');
    columna.style.width = ancho + '%';
    grupo.append(columna);
  }
  tabla.append(grupo);
  const cabecera = tabla.createTHead();
  const titulo = document.createElement('th');
  titulo.colSpan = 6;
  titulo.textContent = 'V. CERTIFICACIÓN DE CRÉDITO PRESUPUESTARIO Y/O PREVISIÓN PRESUPUESTAL';
  cabecera.insertRow().append(titulo);
  const columnas = cabecera.insertRow();
  for (const rotulo of ['N° de Certificación SIAF/Previsión', 'Monto de Certificación', 'Fecha', 'FuenteF', 'Meta', 'Clasificador de gasto']) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = rotulo;
    columnas.append(th);
  }
  const cuerpo = tabla.createTBody();
  const filas = valores.filasCcp.length ? valores.filasCcp : [[valores.ccp, valores.montoCcp, valores.fechaCcp, '', valores.meta, valores.clasificador]];
  for (let i = 0; i < Math.max(5,filas.length); i++) {
    const fila = cuerpo.insertRow();
    (filas[i] || Array(6).fill("")).forEach(dato => {
      const celda = fila.insertCell();
      celda.textContent = dato ?? '';
    });
  }
  return tabla;
}

function mostrarFormatoAprobacion(modelo, expediente, solicitud, catalogos, iniciales, clasificadorGasto, certificaciones = [], numeros = {}) {
  const vista = $('ap-previa');
  const hoja = $('ap-papel');
  const boton = $('ap-imprimir-pdf');
  const aviso = $('ap-previa-aviso');
  const fecha = fechaCorta;
  const nombre = campo => catalogos[campo]?.find(item => String(item.id) === String(solicitud[campo]))?.nombre ?? '';
  const codigo = codigoExpediente(expediente);
  const prefijo = expediente.tipo_procedimiento_abr + '-';
  const procedimiento = (expediente.tipo_procedimiento || '') + ' N° ' + (codigo.startsWith(prefijo) ? codigo.slice(prefijo.length) : codigo);
  const cuantia = expediente.cuantia == null ? '' : moneda.format(expediente.cuantia);
  const anio = fechaCorta(solicitud.fecha).slice(-4);
  const documento = [solicitud.numero, nomenclaturaCertificacion(nombre('nomenclatura'), anio)].filter(Boolean).join('-');
  const valores = {
    numeroVisacion:'9', numeroFirma:'10', rotuloDocumento:rotuloDocumento(numeros,'Sol_AprobExp','INFORME'),
    tituloAnexo:'ANEXO 02', subtituloAnexo:'FORMATO DE APROBACIÓN DE EXPEDIENTE DE CONTRATACIÓN', inicial:iniciales, procedimiento, procedimiento2:procedimiento, documento,
    ref:expediente.nro_rq, fecha:fecha(solicitud.fecha),
    dependencia:nombre('dependencia'), den:expediente.denominacion, alcance:expediente.denominacion,
    rq:expediente.nro_rq, recepcion:fecha(expediente.fecha_recepcion), recepcion2:fecha(expediente.fecha_recepcion),
    meta:expediente.meta, poi:solicitud.poi, pac:expediente.nro_ref_pac,
    cuantia, total:cuantia, ccp:solicitud.ccp, fechaCcp:fecha(solicitud.fecha_ccp), pagos:nombre('pagos'),
    prog:expediente.req_prog_pac, objeto:expediente.objeto_contractual, competitivo:solicitud.competitivo,
    segmentacion:nombre('segmentacion'), noObj:solicitud.no_objecion, refCuantia:solicitud.referencia,
    marcaSi:solicitud.no_objecion === 'Sí' ? 'X' : '', marcaNo:solicitud.no_objecion === 'No' ? 'X' : '',
    designacion:solicitud.designacion, evaluador:expediente.tipo_evaluadores,
    area:expediente.area_usuaria,
    clasificador:clasificadorGasto, montoCcp:cuantia,
    filasCcp:certificaciones.map(c=>[c.ccp,moneda.format(c.monto),fecha(c.fecha),c.f_financiamiento,c.meta,c.clasificador])
  };
  const titulo = modelo === 'sol' ? 'Solicitud de aprobación de expediente de contratación' : 'Anexo 02 · Aprobación del expediente de contratación';
  $('ap-previa-titulo').textContent = titulo + ' · ' + codigo;
  hoja.replaceChildren();
  const fondo = new Image();
  fondo.alt = titulo;
  hoja.append(fondo);
  if (modelo === 'sol') {
    const pie = document.createElement('footer');
    pie.className = 'ap-pie-solicitud';
    pie.textContent = '1 de 1';
    hoja.append(pie);
  }
  if (modelo === 'anx') {
    const tabla = document.createElement('table');
    tabla.className = 'ap-items-anexo';
    tabla.setAttribute('aria-label', 'Detalle de la cuantía por ítem');
    const cuerpo = tabla.createTBody();
    for (let numero = 1; numero <= 5; numero++) {
      const fila = cuerpo.insertRow();
      fila.insertCell().textContent = 'ÍTEM ' + String(numero).padStart(2, '0');
      fila.insertCell().textContent = numero === 1 ? cuantia : '';
      fila.insertCell();
      habilitarCeldaAnexo(fila.cells[0], 'Descripción del ítem ' + numero);
      habilitarCeldaAnexo(fila.cells[1], 'Soles del ítem ' + numero);
    }
    const total = tabla.createTFoot().insertRow();
    total.insertCell().textContent = 'Total cuantía:';
    total.insertCell().textContent = cuantia;
    total.insertCell();
    habilitarCeldaAnexo(total.cells[1], 'Total de la cuantía en soles');
    const firma = document.createElement('div');
    firma.className = 'ap-firma-anexo';
    const leyenda = document.createElement('span');
    leyenda.textContent = 'Firma de la autoridad de la gestión administrativa o de a quien se hubiera delegado';
    firma.append(leyenda);
    const rotuloFecha = document.createElement('div');
    rotuloFecha.className = 'ap-aprobacion-rotulo';
    rotuloFecha.textContent = 'FECHA DE LA APROBACIÓN:';
    hoja.append(tabla, tablaCertificacionAnexo(valores), rotuloFecha, firma);
  }
  for (const [clave,x,y,derecha,abajo] of casillasAprobacion[modelo]) {
    if (valores[clave] == null || valores[clave] === '') continue;
    const celda = document.createElement('div');
    celda.className = 'ap-dato';
    const texto = document.createElement('span');
    const valor = String(valores[clave]);
    texto.textContent = modelo === 'anx' && /^(sí|si|no)$/i.test(valor.trim()) ? (valor.trim().toUpperCase() === 'NO' ? 'NO' : 'SÍ') : valor;
    celda.append(texto);
    Object.assign(celda.style,{left:x/580*100+'%',top:y/820*100+'%',width:(derecha-x)/580*100+'%',height:(abajo-y)/820*100+'%'});
    if (['den','ref','documento','alcance','area'].includes(clave)) celda.classList.add('izquierda');
    if (modelo === 'anx' && ['den','alcance'].includes(clave)) celda.classList.add('ap-' + clave);
    if (clave === 'rotuloDocumento') {
      celda.classList.add('ap-rotulo-documento');
      celda.style.background = '#c9ecfa';
      celda.style.textAlign = 'right';
      celda.style.fontWeight = 'bold';
    }
    if (clave === 'numeroVisacion' || clave === 'numeroFirma') celda.classList.add('ap-numero-solicitud');
    if (clave === 'procedimiento') celda.classList.add('principal');
    if (clave === 'subtituloAnexo') celda.classList.add('subtitulo-anexo');
    if (clave === 'tituloAnexo') celda.classList.add('titulo-anexo');
    if (clave === 'inicial') celda.classList.add('inicial');
    hoja.append(celda);
  }
  if (modelo === 'anx') {
    const titulos = [
      ['I. DATOS GENERALES',211,244],
      ['II. DATOS DEL REQUERIMIENTO',782,832],
      ['III. CUANTÍA DE LA CONTRATACIÓN',1268,1314],
      ['IV. DESIGNACIÓN DE EVALUADORES',1644,1690],
      ['V. CERTIFICACIÓN DE CRÉDITO PRESUPUESTARIO Y/O PREVISIÓN PRESUPUESTAL',1790,1838],
      ['VI. OTRA DOCUMENTACIÓN',2066,2114]
    ];
    for (const [nombre,desde,hasta] of titulos) {
      const titulo = document.createElement('div');
      titulo.className = 'ap-titulo-seccion-anexo';
      titulo.textContent = nombre;
      titulo.style.top = desde / 2526 * 100 + '%';
      titulo.style.height = (hasta - desde) / 2526 * 100 + '%';
      hoja.append(titulo);
    }
  }
  hoja.dataset.modelo = modelo;
  boton.disabled = true;
  aviso.textContent = 'Cargando formato…';
  fondo.onload = () => {
    if (!fondo.isConnected || !vista.open) return;
    for (const celda of hoja.querySelectorAll('[data-modelo=sol] > .ap-dato')) {
      const texto = celda.firstChild;
      let tam = parseFloat(getComputedStyle(celda).fontSize);
      while (tam > 5 && (texto.offsetHeight > celda.clientHeight || texto.scrollWidth > celda.clientWidth)) {
        tam -= 0.5;
        texto.style.fontSize = tam+'px';
      }
    }
    for (const celda of hoja.querySelectorAll('.ap-den, .ap-alcance')) {
      const texto = celda.firstElementChild;
      const disponible = celda.clientHeight - parseFloat(getComputedStyle(celda).paddingTop);
      if (texto.offsetHeight > disponible) {
        texto.style.transformOrigin = 'top left';
        texto.style.transform = 'scaleY(' + disponible / texto.offsetHeight + ')';
      }
    }
    aviso.textContent = '';
    boton.disabled = false;
  };
  fondo.onerror = () => { aviso.textContent = 'No se pudo cargar el formato. Vuelva a abrir la vista previa.'; };
  vista.showModal();
  fondo.src = modelo === 'anx' ? './formatos/ap-anx-requerimiento.png' : './formatos/ap-sol-pie.png?v=2';
}
