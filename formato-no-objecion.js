function hojasNoObjecion({seccion, fila, etiqueta, valor, esc, fecha, expediente, fechaSolicitud, acta, informe, rol, comite, miembros, firmas}) {
  const hoy = new Intl.DateTimeFormat('es-PE', {timeZone:'America/Lima', day:'2-digit', month:'2-digit', year:'numeric'}).format(new Date());
  const fechaEditable = (nombre, inicial = hoy) => '<b class="valor" contenteditable="plaintext-only" aria-label="'+nombre+'">'+inicial+'</b>';
  const documento = filas => '<div class="datos">'+etiqueta('DATOS DEL DOCUMENTO')+'<div>'+filas.map(([nombre,contenido]) => fila('32% 1fr',etiqueta(nombre),contenido)).join('')+'</div></div>';
  const denominacion = fila('34% 1fr',etiqueta('DENOMINACIÓN DE LA CONVOCATORIA'),'<div class="den">'+esc(expediente.denominacion)+'</div>');
  const texto = (titulo,contenido) => '<h2>'+titulo+'</h2><div class="texto">'+contenido+'</div>';
  const baseLegal = texto('BASE LEGAL','66.5. Si como resultado de una consulta u observación corresponde precisar o ajustar el requerimiento, el oficial de compra, el comité o la DEC, en coordinación con el jurado, realiza las propuestas de modificaciones que corresponda y solicita al área usuaria su no objeción. En caso el área usuaria objete la modificación del requerimiento de manera sustentada, indicando que esta no satisface su necesidad, los evaluadores pueden optar por modificar el requerimiento conforme lo solicitado por el área usuaria, o devolver el expediente de contratación a la DEC a fin de que se evalúe la nulidad del procedimiento de selección por no satisfacer la necesidad de la entidad contratante.');
  const primera = [
    '<h2>SOLICITUD DE NO OBJECIÓN</h2><div class="texto">PARA SER LLENADO POR EL '+rol.toUpperCase()+'</div>',
    seccion(1,documento([['CARTA',valor(informe)],['Fecha',fechaEditable('Fecha de solicitud',fecha(fechaSolicitud) || hoy)]])),
    seccion(2,'<h2>DATOS DEL PROCEDIMIENTO DE SELECCIÓN</h2>'+denominacion),
    seccion(3,fila('34% 1fr',etiqueta('EVALUADORES'),valor(rol.toUpperCase()))),
    seccion(4,fila('34% 15% 20% 15% 1fr',etiqueta('DATOS REFERIDOS A LA DESIGNACIÓN DE EVALUADORES'),etiqueta('Nro. documento'),valor(acta.designacion),etiqueta('Fecha de emisión'),valor(fecha(acta.fecha_designacion)))),
    seccion(5,(comite ? texto('SOBRE EL QUÓRUM Y LOS MIEMBROS PARTICIPANTES DE LA SESIÓN','El quórum necesario que exige la normativa de contrataciones del Estado se logró con la presencia de los siguientes miembros:') : '<h2>DATOS DEL OFICIAL DE COMPRAS DESIGNADO</h2>')+miembros),
    seccion(6,baseLegal),
    seccion(7,'<h2>PRECISIONES</h2><div class="texto" contenteditable="plaintext-only" role="textbox" aria-multiline="true" aria-label="Precisiones del numeral 7" style="white-space:pre-wrap;overflow-wrap:anywhere">Estando programada la formulación de consultas y observaciones a las bases según el cronograma del SEACE, se presentaron consultas y observaciones al procedimiento de selección de acuerdo con la información adjunta.<p>Es cuanto informo a usted, para su conocimiento y cumplimiento bajo responsabilidad.</p><b><u>Adjunto al presente</u><br>• Pliego de absolución de consultas y observaciones.<br>• Propuesta de modificación de especificaciones técnicas y/o Términos de Referencia.</b></div>'),
    seccion(8,firmas)
  ].join('');
  const segunda = [
    seccion(1,documento([['ASUNTO',valor('EMISIÓN DE LA NO OBJECIÓN A LAS MODIFICACIONES SEGÚN PLIEGO DE ABSOLUCIÓN DE CUESTIONAMIENTO A LAS BASES.')],['REFERENCIA',valor(informe)],['Fecha',fechaEditable('Fecha de emisión')]])),
    seccion(2,'<h2>DATOS DEL PROCEDIMIENTO DE SELECCIÓN</h2>'),
    seccion(3,denominacion),
    seccion(4,baseLegal),
    seccion(5,texto('PRECISIONES','<b>SE EMITE LA NO OBJECIÓN A LAS MODIFICACIONES QUE PLANTEA EL PLIEGO DE ABSOLUCIÓN DE CUESTIONAMIENTO A LAS BASES DEL PROCEDIMIENTO DE SELECCIÓN, ADJUNTANDO PARA ELLO LAS ESPECIFICACIONES TÉCNICAS Y/O TÉRMINOS DE REFERENCIA FIRMADOS SEGÚN PLIEGO DE ABSOLUCIÓN PARA SU INCLUSIÓN EN LAS BASES INTEGRADAS.</b>')),
    seccion(6,'<div class="firma"><b>NOMBRE Y FIRMA DEL ÁREA USUARIA</b></div>')
  ].join('');
  return {primera, segunda};
}
