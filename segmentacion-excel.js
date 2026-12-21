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
      const listas = libro.addWorksheet('Catálogos');
      const {objetos, tipos} = obtenerCatalogos();
      hoja.addRow(columnas);
      listas.addRow(columnas.slice(1,3));
      for (const pagina of [hoja,listas]) {
        const titulo = pagina.getRow(1);
        titulo.height = 26;
        titulo.eachCell(celda => {
          celda.font = {bold:true,color:{argb:'FFFFFFFF'}};
          celda.fill = {type:'pattern',pattern:'solid',fgColor:{argb:'FF082765'}};
          celda.alignment = {vertical:'middle',horizontal:'center'};
        });
      }
      [70,32,52,22].forEach((ancho,i) => hoja.getColumn(i+1).width = ancho);
      hoja.getColumn(4).numFmt = '#,##0.00';
      hoja.dataValidations.add('D2:D' + (limite+1), {
        type:'decimal',operator:'greaterThanOrEqual',formulae:[0],showErrorMessage:true,
        error:'Ingrese una cuantía numérica igual o mayor que cero.'
      });
      for (const [indice, valores] of [objetos,tipos].entries()) {
        const opciones = [...new Set(valores.filter(Boolean))];
        if (!opciones.length) throw new Error('Catálogo vacío');
        listas.getColumn(indice+1).width = indice ? 60 : 35;
        opciones.forEach((valor,i) => listas.getCell(i+2,indice+1).value = valor);
        const letra = indice ? 'B' : 'A';
        const nombre = indice ? 'Procedimientos' : 'Objetos';
        libro.definedNames.add("'Catálogos'!$" + letra + '$2:$' + letra + '$' + (opciones.length+1),nombre);
        const destino = indice ? 'C' : 'B';
        hoja.dataValidations.add(destino+'2:'+destino+(limite+1), {
          type:'list',formulae:[nombre],showErrorMessage:true,error:'Seleccione una opción del catálogo.'
        });
      }
      const contenido = await libro.xlsx.writeBuffer();
      const enlace = document.createElement('a');
      enlace.href = URL.createObjectURL(new Blob([contenido], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      enlace.download = 'Formato_Segmentacion.xlsx';
      enlace.click();
      setTimeout(() => URL.revokeObjectURL(enlace.href), 30000);
    } catch {
      porId('mensaje').textContent = 'No se pudo generar el formato. Verifique los catálogos de la entidad.';
    }
  };

  function leer(hoja) {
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
    const validas = [];
    hoja.eachRow((fila, numero) => {
      if (numero === 1) return;
      const celdas = posiciones.map(i => fila.getCell(i));
      const valores = celdas.map(c => c.text.trim());
      if (valores.every(v => !v)) return;
      if (validas.length + errores.length >= limite) throw new Error('El máximo es de 5,000 registros por archivo.');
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
      if (!datos.objeto) fallos.push('revise el objeto en Catálogos');
      if (!datos.tipo_procedimiento) fallos.push('revise el tipo de procedimiento en Catálogos');
      if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(monto) || datos.cuantia.split('.')[0].length > 16) {
        fallos.push('cuantía inválida, por ejemplo 12500.50');
      }
      if (fallos.length) {
        errores.push('Fila ' + numero + ' — ' + fallos.join(', '));
        return;
      }
      validas.push(datos);
      const tr = cuerpo.insertRow();
      for (const valor of [validas.length,datos.denominacion,datos.objeto,datos.tipo_procedimiento,moneda.format(datos.cuantia)]) {
        tr.insertCell().textContent = valor;
      }
    });
    if (errores.length) throw new Error('Filas por corregir: ' + errores.length + '\n' + errores.slice(0,10).join('\n'));
    if (!validas.length) throw new Error('Complete el formato a partir de la segunda fila.');
    return validas;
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
      filas = leer(libro.getWorksheet('Segmentación') || libro.worksheets[0]);
      detalle.textContent = fichero.name + ' · ' + filas.length + ' registros · ' + porId('entidad').textContent +
        '\nSe agregarán los registros nuevos y se omitirán los duplicados exactos. Complete el riesgo con Edita.';
      confirmar.disabled = false;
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
