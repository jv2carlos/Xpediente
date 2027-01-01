function nomenclaturaCertificacion(nombre, anio) {
  if (!nombre || !anio) return nombre || '';
  return anio + '-' + nombre.replace(/^[12]\d{3}\s*-\s*/, '');
}
function formatoCertificacion(expediente, solicitud, panel, numeros = {}) {
  const rotulo = rotuloDocumento(numeros, 'SOL-CERT', 'INFORME');
  const escapar = valor => String(valor ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const cantidad = n => n == null || n === '' ? '' : new Intl.NumberFormat('es-PE', {minimumFractionDigits:2,maximumFractionDigits:2}).format(n);
  const informe = [String(solicitud.informe ?? '').padStart(3,'0'), nomenclaturaCertificacion(solicitud.nomenclatura, solicitud.anio_nomenclatura ?? fechaCorta(solicitud.fecha).slice(-4))].filter(Boolean).join('-');
  const anioCertificacion = new Intl.DateTimeFormat('es-PE', {year:'numeric', timeZone:'America/Lima'}).format(new Date());
  const fecha = fechaCorta(solicitud.fecha);
  const convocatorias = ['PRIMERA','SEGUNDA','TERCERA','CUARTA','QUINTA','SEXTA','SETIMA','OCTAVA','NOVENA','DECIMA'];
  const convocatoria = String(expediente.convocatoria ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace('SEPTIMA','SETIMA');
  const ronda = convocatorias.indexOf(convocatoria) + 1;
  const codigo = [expediente.nro_procedimiento, expediente.anio_expediente ?? fechaCorta(expediente.fecha_recepcion || solicitud.fecha).slice(-4),panel.entidad,ronda || expediente.convocatoria].filter(v=>v!=null && v!=='').join('-');
  const tipo = escapar(expediente.tipo_procedimiento);
  const den = escapar(expediente.denominacion);
  const cuantia = cantidad(expediente.cuantia);
  let numeral = 0;
  const fila = (titulo, valor, clase='') => `<tr class="grupo"><th class="num">${++numeral}</th><th class="rotulo">${titulo}</th><td colspan="8" class="${clase}">${valor}</td></tr>`;
  const editable = (columnas, clase, etiqueta, valor = '') =>
    `<td colspan="${columnas}" class="mantequilla ${clase}" contenteditable="plaintext-only" aria-label="${etiqueta}" title="QUE LA SUMATORIA DE LOS MONTOS EN AMARILLO DEBEN SER IGUAL AL MONTO DE LA CUANTIA DE PARTE SUPERIOR" spellcheck="false">${escapar(valor)}</td>`;
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${rotulo} ${escapar(informe)} · Solicitud de Certificación</title>
<style>
*{box-sizing:border-box}html,body{margin:0}body{background:#d9e2eb;font:9pt Arial,sans-serif;color:#111}.papel{width:210mm;min-height:297mm;margin:16px auto;padding:9mm 11mm 15mm 13mm;background:white;box-shadow:0 2px 14px #71819640}table{border-collapse:collapse;width:100%;table-layout:fixed;font-size:8pt}td,th{border:1px solid #252525;padding:3px 2px;overflow-wrap:anywhere;text-align:left;vertical-align:middle}tr{break-inside:avoid}.lila,.num,.rotulo{background:#efdef6}.num,.rotulo{vertical-align:top;font-weight:bold}.num,.centro{text-align:center}.mantequilla{background:#fff2cc}.anio-certificacion{font-weight:bold}.titulo{background:#dfbce9;color:#000;text-align:center;font-size:10pt;position:relative;padding:5px 8%}.autor{position:absolute;right:3px;top:50%;transform:translateY(-50%);font-size:5.5pt;color:#161616}.subtitulo{text-align:center;background:#efdef6;font-size:11pt;padding:7px}.grupo>td,.grupo>th{border-top:2px solid #555}.descripcion{height:15mm}.objeto{height:18mm}.procedimiento{height:10mm;font-size:11pt}.derecha{text-align:right}.moneda{font-size:7.5pt}.importe{font-size:10pt;font-weight:bold}.nota{font-size:7pt}.nota,.valor{background:#fff}.concepto{font-weight:bold;background:#efdef6}.renglon{height:6mm}.tipo{font-size:8pt}
.pie-certificacion {break-inside:avoid;}
.rotulo-firma {background:#efdef6;}
.espacio-firma {height:32mm;background:white;}
.rotulo-firma {text-align:center;font-size:8pt;}
.aviso-titulo,.aviso-texto {color:#0000c0;background:white;font-size:7.5pt;}
.aviso-titulo {padding:2px 3mm;}
.aviso-texto {line-height:1.28;padding:2mm 1mm;}
.monto-prevision{font-size:15px}
@page{size:A4 portrait;margin:0}
@media print{.mantequilla:focus{outline:none;caret-color:transparent}html,body{background:white}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}.papel{width:100%;min-height:0;margin:0;padding:9mm 11mm 15mm 13mm;box-shadow:none}}
@media screen and (max-width:830px){.papel{width:calc(100% - 20px);min-height:calc((100vw - 20px)*1.414);padding:4% 5%;margin:10px auto}table{font-size:clamp(6px,1.25vw,10.7px)}}
</style></head><body><main class="papel"><table aria-label="Solicitud de certificación de crédito presupuestario">
<colgroup>${[3.5,29,8.5,10.5,9.5,9,8,8,7,7].map(w=>'<col style="width:'+w+'%">').join('')}</colgroup>
<thead><tr><th colspan="10" class="titulo">SOLICITUD DE CERTIFICACIÓN DE CRÉDITO PRESUPUESTARIO.<span class="autor">${escapar(String(panel.iniciales ?? '').trim())}</span></th></tr>
<tr><th colspan="10" class="subtitulo">${tipo} N° ${escapar(codigo)}</th></tr></thead><tbody>
<tr><th rowspan="3" class="num">${++numeral}</th><th rowspan="3" class="rotulo">DATOS DEL DOCUMENTO</th><th colspan="4" class="lila derecha">${rotulo}</th><td colspan="4" class="valor"><b>${escapar(informe)}</b></td></tr>
<tr><td colspan="4" class="lila derecha">Referencia</td><td colspan="4" class="valor"><b>${escapar(expediente.nro_rq)}</b></td></tr>
<tr><td colspan="4" class="lila derecha">Fecha</td><td colspan="4" class="valor centro"><b>${escapar(fecha)}</b></td></tr>
${fila('DEPENDENCIA A LA QUE SE DIRIGE LA SOLICITUD',escapar(solicitud.destino),'valor')}
${fila('DEPENDENCIA QUE SOLICITA',escapar(solicitud.solicitante),'valor')}
${fila('DENOMINACIÓN DE LA CONVOCATORIA',den,'descripcion')}
${fila('OBJETO DE LA SOLICITUD','Emisión de la certificación del crédito presupuestario para: '+den,'objeto')}
<tr class="grupo moneda"><th rowspan="2" class="num">${++numeral}</th><th rowspan="2" class="rotulo">CUANTÍA DE LA CONTRATACIÓN</th><td class="lila">MONEDA</td><td class="lila derecha">Soles</td><td class="centro">◉</td><td class="lila derecha">Dólares</td><td class="centro">○</td><td class="lila derecha">Otra:</td><td colspan="2" class="centro">○</td></tr>
<tr><td class="lila">CUANTÍA</td><td colspan="7" class="importe centro">${cuantia}</td></tr>
<tr class="grupo"><th rowspan="2" class="num">${++numeral}</th><th colspan="9" class="lila centro tipo">TIPO DE PROCEDIMIENTO DE SELECCIÓN</th></tr>
<tr><th colspan="9" class="centro procedimiento">${tipo}</th></tr>
${fila('DENOMINACIÓN DEL ÁREA USUARIA',den,'descripcion')}
${fila('NÚMERO DE REFERENCIA EN EL PAC',escapar(expediente.nro_ref_pac),'centro renglon')}
${fila('PLAZO DE ENTREGA / PRESTACIÓN / EJECUCIÓN',expediente.plazo_entrega==null?'':'<b>'+escapar(expediente.plazo_entrega)+' DÍAS</b>','centro')}
<tr class="grupo"><th rowspan="2" class="num">${++numeral}</th><td colspan="9" class="nota">TRATÁNDOSE DE EJECUCIONES CONTRACTUALES QUE SE DEVENGUEN TOTAL O PARCIALMENTE EN EL AÑO FISCAL EN QUE SE PRODUCE LA CONVOCATORIA, SE DEBE PRECISAR EL MONTO TOTAL O PARCIAL DE LOS RECURSOS QUE SE REQUIEREN</td></tr>
<tr><td class="concepto">AÑO DE LA CERTIFICACIÓN</td><td colspan="2" class="valor centro anio-certificacion">${anioCertificacion}</td><td colspan="3" class="concepto">MONTO DE LA CERTIFICACION</td>${editable(3,'derecha importe','Monto de la certificación',cuantia)}</tr>
<tr class="grupo"><th rowspan="3" class="num">${++numeral}</th><td colspan="9" class="nota">TRATÁNDOSE DE EJECUCIONES CONTRACTUALES QUE SUPEREN EL AÑO FISCAL TOTAL O PARCIALMENTE, SE DEBE PRECISAR ADICIONALMENTE EL AÑO O LOS AÑOS SIGUIENTES Y MONTO(S) DE LOS RECURSOS QUE SE REQUIEREN</td></tr>
<tr><td class="concepto">AÑO DEL PRESUPUESTO CORRESPONDIENTE A LA PREVISIÓN PRESUPUESTAL</td>${editable(2,'centro','Primer año de previsión',solicitud.anio)}<td colspan="3" class="concepto">MONTO DE LA PREVISIÓN PRESUPUESTAL</td>${editable(3,'derecha monto-prevision','Primer monto de previsión',cantidad(solicitud.monto))}</tr>
<tr><td class="concepto">AÑO DEL PRESUPUESTO CORRESPONDIENTE A LA PREVISIÓN PRESUPUESTAL</td>${editable(2,'centro','Segundo año de previsión')}<td colspan="3" class="concepto">MONTO DE LA PREVISIÓN PRESUPUESTAL</td>${editable(3,'derecha monto-prevision','Segundo monto de previsión')}</tr>
</tbody>
<tbody class="pie-certificacion">
<tr class="grupo"><th rowspan="2" class="num">${++numeral}</th><td colspan="9" class="espacio-firma" aria-label="Espacio para la firma"></td></tr>
<tr><th colspan="9" class="rotulo-firma">NOMBRE, DENOMINACIÓN DEL CARGO Y FIRMA DEL JEFE<br>DE LA DEPENDENCIA ENCARGADA DE LAS CONTRATACIONES</th></tr>
<tr class="grupo"><th colspan="10" class="aviso-titulo">IMPORTANTE:</th></tr>
<tr><td colspan="10" class="aviso-texto">De conformidad con lo contemplado en el numeral 41.4 del artículo 41 del Decreto Legislativo N° 1440, Decreto Legislativo del Sistema Nacional de Presupuesto Público, <em>“En el caso de ejecuciones contractuales que superen el año fiscal, adicionalmente a la certificación del crédito presupuestario correspondiente al año fiscal en curso, el responsable de la administración del presupuesto de la unidad ejecutora, emite y suscribe la previsión presupuestaria, la cual constituye un documento que garantiza la disponibilidad de los recursos suficientes para atender el pago de las obligaciones en los años fiscales subsiguientes”.</em></td></tr>
</tbody></table></main></body></html>`;
  return {html,informe,rotulo};
}
