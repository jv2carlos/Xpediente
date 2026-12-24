function configurarExcelSegmentacion(obtenerCatalogos, importar) {
  const porId = id => document.getElementById(id);
  const archivo = porId('archivo-excel');
  const vista = porId('vista-excel');
  const detalle = porId('detalle-excel');
  const cuerpo = vista.querySelector('tbody');
  const confirmar = porId('importar');
  const columnas = ['Denominación', 'Objeto', 'Tipo de procedimiento', 'Cuantía'];
  const limite = 5000;
  const moneda = new Intl.NumberFormat('es-PE', {minimumFractionDigits:2, maximumFractionDigits:2});
  const normalizar = texto => texto.trim().replace(/\s+/g,' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
  let filas = [];

  function disponible() {
    if (window.ExcelJS) return true;
    porId('mensaje').textContent = 'No se pudo cargar Excel. Compruebe la conexión y recargue la página.';
    return false;
  }

  porId('formato').onclick = async () => {
    if (!disponible()) return;
    try {
      const libro = new ExcelJS.Workbook();
      const hoja = libro.addWorksheet('Segmentación', {views:[{state:'frozen', ySplit:1}]});
      hoja.addRow(columnas);
      const titulo = hoja.getRow(1);
      titulo.height = 26;
      titulo.eachCell(celda => {
        celda.font = {bold:true,color:{argb:'FFFFFFFF'}};
        celda.fill = {type:'pattern',pattern:'solid',fgColor:{argb:'FF082765'}};
        celda.alignment = {vertical:'middle',horizontal:'center'};
      });
      [70,32,52,22].forEach((ancho,i) => hoja.getColumn(i+1).width = ancho);
      hoja.getColumn(4).numFmt = '#,##0.00';
      hoja.dataValidations.add('D2:D' + (limite+1), {
        type:'decimal',operator:'greaterThanOrEqual',formulae:[0],showErrorMessage:true,
        error:'Ingrese una cuantía numérica igual o mayor que cero.'
      });
      const contenido = await libro.xlsx.writeBuffer();
      const enlace = document.createElement('a');
      enlace.href = URL.createObjectURL(new Blob([contenido], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      enlace.download = 'Formato_Segmentacion.xlsx';
      enlace.click();
      setTimeout(() => URL.revokeObjectURL(enlace.href), 30000);
    } catch {
      porId('mensaje').textContent = 'No se pudo generar el formato Excel.';
    }
  };

  function leer(hoja, fichero) {
    if (!hoja) throw new Error('El archivo debe incluir una hoja con los datos.');
    const esperadas = columnas.map(normalizar);
    const posiciones = esperadas.map(nombre => hoja.getRow(1).values.findIndex(valor =>
      typeof valor === 'string' && normalizar(valor) === nombre));
    if (posiciones.includes(-1)) throw new Error('La primera fila debe contener ' + columnas.join(', ') + '.');
    const {objetos, tipos} = obtenerCatalogos();
    const catalogo = lista => new Map(lista.filter(Boolean).map(valor => [normalizar(valor),valor]));
    const porObjeto = catalogo(objetos);
    const porTipo = catalogo(tipos);
    const errores = [];
    const registros = [];
    hoja.eachRow((fila, numero) => {
      if (numero === 1) return;
      const celdas = posiciones.map(i => fila.getCell(i));
      const valores = celdas.map(c => c.text.trim());
      if (valores.every(v => !v)) return;
      if (registros.length >= limite) throw new Error('El máximo es de 5,000 registros por archivo.');
      const [nombre, objeto, procedimiento, monto] = valores;
      const datos = {
        denominacion:nombre.toLocaleUpperCase('es-PE'),
        objeto:porObjeto.get(normalizar(objeto)),
        tipo_procedimiento:porTipo.get(normalizar(procedimiento)),
        cuantia:monto.replaceAll(',','')
      };
      const fallos = [];
      if (celdas.some(c => c.formula || c.value instanceof Date)) fallos.push('use valores sin fórmulas ni fechas');
      if (!nombre) fallos.push('falta denominación');
      if (!datos.objeto) fallos.push('revise el objeto en Segmentación');

      if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(monto) || datos.cuantia.split('.')[0].length > 16) {
        fallos.push('cuantía inválida, por ejemplo 12500.50');
      }
      const tr = cuerpo.insertRow();
      registros.push(datos);
      tr.insertCell().textContent = registros.length;
      tr.insertCell().textContent = datos.denominacion;
      tr.insertCell().textContent = datos.objeto || objeto;
      const celdaTipo = tr.insertCell();
      celdaTipo.textContent = datos.tipo_procedimiento || procedimiento || '(vacío)';
      tr.insertCell().textContent = fallos.length ? monto : moneda.format(datos.cuantia);
      if (fallos.length || !datos.tipo_procedimiento) {
        errores.push({numero, fallos, datos});
        tr.classList.toggle('invalida', !!fallos.length);
      }
      if (!datos.tipo_procedimiento) {
        const opciones = document.createElement('select');
        opciones.setAttribute('aria-label', 'Tipo de procedimiento de la fila ' + numero + ' de Excel');
        opciones.add(new Option('Seleccione el tipo correcto…',''));
        for (const tipo of porTipo.values()) opciones.add(new Option(tipo,tipo));
        opciones.onchange = () => {
          datos.tipo_procedimiento = opciones.value;
          celdaTipo.classList.toggle('pendiente', !opciones.value);
          validar();
        };
        celdaTipo.classList.add('pendiente');
        celdaTipo.append(opciones);
      }
    });
    if (!registros.length) throw new Error('Complete el formato a partir de la segunda fila.');
    function validar() {
      const pendientes = errores.filter(e => e.fallos.length || !e.datos.tipo_procedimiento);
      confirmar.disabled = pendientes.length > 0;
      filas = pendientes.length ? [] : registros;
      if (pendientes.length) {
        const mensajes = pendientes.slice(0,10).map(({numero,fallos,datos}) => {
          const avisos = [...fallos];
          if (!datos.tipo_procedimiento) avisos.push(porTipo.size
            ? 'seleccione el tipo de procedimiento en la tabla'
            : 'no hay tipos de procedimiento disponibles para esta entidad');
          return 'Fila ' + numero + ' de Excel — ' + avisos.join(', ');
        });
        detalle.textContent = 'Filas por corregir: ' + pendientes.length + '\n' + mensajes.join('\n');
      } else {
        detalle.textContent = fichero.name + ' · ' + filas.length + ' registros · ' + porId('entidad').textContent +
          '\nSe agregarán los registros nuevos y se omitirán los duplicados exactos. Complete el riesgo con Edita.';
      }
    }
    validar();
  }

  porId('adjuntar').onclick = () => {
    if (disponible()) archivo.click();
  };
  let lectura = 0;
  archivo.onchange = async () => {
    const fichero = archivo.files[0];
    if (!fichero) return;
    const turno = ++lectura;
    archivo.value = '';
    filas = [];
    cuerpo.replaceChildren();
    confirmar.disabled = true;
    detalle.textContent = 'Leyendo archivo…';
    vista.showModal();
    try {
      if (!/\.xlsx$/i.test(fichero.name) || fichero.size > 5 * 1024 * 1024) {
        throw new Error('Seleccione un archivo .xlsx de hasta 5 MB.');
      }
      const libro = new ExcelJS.Workbook();
      try {
        await libro.xlsx.load(await fichero.arrayBuffer());
      } catch {
        throw new Error('No se pudo leer el archivo. Guárdelo en formato .xlsx sin contraseña.');
      }
      if (turno !== lectura || !vista.open) return;
      leer(libro.getWorksheet('Segmentación') || libro.worksheets[0], fichero);
    } catch (error) {
      if (turno !== lectura) return;
      cuerpo.replaceChildren();
      detalle.textContent = error.message;
    }
  };
  porId('cerrar-excel').onclick = () => vista.close();
  confirmar.onclick = async () => {
    if (!filas.length || !await preguntarRegistro('¿Importar los registros de Excel en esta entidad?')) return;
    confirmar.disabled = true;
    vista.close();
    await importar(filas);
  };
}
