function seccionesPliego({seccion, fila, etiqueta, valor, campo, esc, fecha, expediente, acta, informe, rol, miembros, votos, firmas}) {
  const texto = (titulo, contenido) => '<h2>'+titulo+'</h2><div class="texto">'+contenido+'</div>';
  const hoy = new Intl.DateTimeFormat('es-PE',{timeZone:'America/Lima',day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date());
  return [
    seccion(1,campo('NÚMERO DE ACTA',informe)),
    seccion(2,fila('32% 1fr',etiqueta('FECHA'),'<b class="valor" contenteditable="plaintext-only" aria-label="Fecha del acta">'+esc(hoy)+'</b>')),
    seccion(3,texto('SOBRE LA INFORMACIÓN GENERAL','Los Evaluadores, encargados de la preparación, conducción y realización del procedimiento de selección se reunieron a fin de <b>ANALIZAR, DISCUTIR Y APROBAR EL PLIEGO DE ABSOLUCIÓN DE CONSULTAS Y OBSERVACIONES</b>, así como <b>INTEGRAR LAS BASES.</b>')+fila('32% 1fr',etiqueta('DENOMINACIÓN DE LA CONVOCATORIA'),'<span class="den">'+esc(expediente.denominacion)+'</span>')),
    seccion(4,campo('EVALUADORES',rol.toUpperCase())),
    seccion(5,fila('47% 12% 16% 15% 10%',etiqueta('DATOS REFERIDOS A LA DESIGNACIÓN DE EVALUADORES'),etiqueta('Nro. documento'),valor(acta.designacion),etiqueta('Fecha de emisión'),valor(fecha(acta.fecha_designacion)))),
    seccion(6,texto('SOBRE EL QUÓRUM Y LOS MIEMBROS PARTICIPANTES DE LA SESIÓN (DE CORRESPONDER)','El quórum necesario que exige la normativa de contrataciones del Estado se logró con la presencia de los siguientes miembros:')+miembros),
    seccion(7,texto('SOBRE LAS CONSULTAS Y/U OBSERVACIONES RELACIONADAS AL REQUERIMIENTO','66.3. Mediante las observaciones los participantes comunican de manera fundamentada los supuestos incumplimientos a la normativa de contrataciones públicas u otras normas complementarias o conexas que tuvieran relación con el objeto de la contratación.')),
    seccion(8,texto('SOLICITUD','66.5. Si como resultado de una consulta u observación corresponde precisar o ajustar el requerimiento, el oficial de compra, el comité o la DEC, en coordinación con el jurado, <u>realiza las propuestas de modificaciones que corresponda y <b>solicita al área usuaria su no objeción</b></u>. En caso el área usuaria objete la modificación del requerimiento de manera sustentada, indicando que esta no satisface su necesidad, los evaluadores pueden optar por modificar el requerimiento conforme lo solicitado por el área usuaria, o devolver el expediente de contratación a la DEC a fin de que se evalúe la nulidad del procedimiento de selección por no satisfacer la necesidad de la entidad contratante y, por ende, su finalidad pública.')),
    seccion(9,texto('BASE LEGAL','66.4. El oficial de compra o el comité o la DEC, en coordinación con el jurado, según corresponda, elabora el pliego de absolución de consultas y observaciones; en el caso de las observaciones se indica si estas se acogen, se acogen parcialmente o no se acogen, con el sustento respectivo.')),
    seccion(10,texto('DECISIÓN RESPECTO DEL PLIEGO ABSOLUTORIO DE CONSULTAS Y OBSERVACIONES','Después de discutir y debatir las consultas y observaciones presentadas a las bases, se aprueba el pliego absolutorio que se anexa al presente documento como parte integrante. La decisión fue adoptada por:<br><span contenteditable="plaintext-only" aria-label="Nota del pliego">NOTA: Del pliego absolutorio no se realizó ningún cambio al requerimiento.</span>')+votos),
    seccion(11,'<h2>OBSERVACIÓN</h2><div class="observacion" contenteditable="plaintext-only" aria-label="Observación"></div>'),
    seccion(12,firmas)
  ].join('');
}
