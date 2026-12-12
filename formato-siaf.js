function formatoSiaf(expediente, fechaDocumento, usuario) {
  const escapar = valor => String(valor ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const codigo = codigoExpediente(expediente);
  const tipo = expediente.tipo_procedimiento_abr || '';
  const identificador = tipo && codigo.startsWith(tipo+'-') ? codigo.slice(tipo.length+1) : codigo;
  const documento = [String(expediente.nro_procedimiento ?? '').padStart(3,'0'),expediente.anio_expediente || fechaDocumento.slice(0,4),tipo,'SIAF',expediente.sigla || usuario.entidad].filter(Boolean).join('-');
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${escapar(documento)}</title><style>
*{box-sizing:border-box}body{margin:0;background:#dae3ec;color:#000;font:10pt Arial,sans-serif}
main{background:#fff;width:210mm;min-height:297mm;margin:10px auto;padding:19mm 17.5mm}
table{width:100%;border-collapse:collapse;table-layout:fixed;border:1.4pt solid black}
td,th{border:.7pt solid black;padding:2pt;vertical-align:middle;overflow-wrap:anywhere}
th,.num,.rotulo,.firma{background:#cbecf8;font-weight:bold}
.titulo{position:relative;height:12mm;background:#91dcf4;font-size:12pt;padding:2pt 22pt;text-align:center}
.inicial{position:absolute;right:2pt;top:40%;font:7pt Arial}
.subtitulo{height:11mm;font-size:11pt}.num{vertical-align:top;text-align:center}.rotulo,.num,.seccion,.firma{font-size:8.5pt}
.dato{text-align:center;font-size:9pt}.derecha{text-align:right}.destino{color:#a00000;font-weight:bold}.dest{height:11mm}
.den{height:25mm;font-size:8pt;text-align:justify}.seccion{text-align:left}
.info{height:60mm;vertical-align:top;text-align:justify}.info p{margin:0 0 5mm;line-height:1.24}
.adj{background:#fbeddf;height:12mm;font-size:8pt}.cierre{height:12mm;font-size:8pt}.firma{text-align:center;height:9mm}.espacio{height:38mm}
@media screen{[contenteditable]:focus{outline:2px solid #1975a0;outline-offset:-2px}}
@page{size:A4 portrait;margin:19mm 17.5mm}@media print{body,main{margin:0;padding:0;width:auto;min-height:0;background:white}*{print-color-adjust:exact}tr{break-inside:avoid}}
</style></head><body><main><table><colgroup><col style="width:6.5%"><col style="width:31.5%"><col style="width:25%"><col style="width:37%"></colgroup>
<tr><th colspan="4" class="titulo">PUBLICACIÓN DEL PERFECCIONAMIENTO DE CONTRATO<br>DEL PROCEDIMIENTO DE SELECCIÓN.<small class="inicial">${escapar(usuario.iniciales)}</small></th></tr>
<tr><th colspan="4" class="subtitulo">${escapar(expediente.tipo_procedimiento)} N° ${escapar(identificador)}</th></tr>
<tr><td rowspan="2" class="num">1</td><td colspan="2" class="rotulo derecha">DOCUMENTO:</td><td class="dato"><b>${escapar(documento)}</b></td></tr>
<tr><td colspan="2" class="rotulo derecha">FECHA DEL DOCUMENTO</td><td class="dato">${escapar(fechaDocumento.split('-').reverse().join('/'))}</td></tr>
<tr class="dest"><td class="num">2</td><td class="rotulo">DEPENDENCIA A LA QUE SE DIRIGE EL DOCUMENTO</td><td colspan="2" class="dato destino" contenteditable="plaintext-only" aria-label="Dependencia destinataria" title="Puede editar este texto antes de imprimir">RESPONSABLE SIAF</td></tr>
<tr><td class="num">3</td><th class="rotulo">DENOMINACIÓN DE LA CONVOCATORIA</th><td colspan="2" class="den">${escapar(expediente.denominacion)}</td></tr>
<tr><td rowspan="2" class="num">4</td><th colspan="3" class="seccion">SOBRE LA INFORMACIÓN GENERAL</th></tr>
<tr><td colspan="3" class="info" contenteditable="plaintext-only" aria-label="Información general" title="Puede editar este texto antes de imprimir"><p>Por la presente, me dirijo a usted con la finalidad de remitir a su despacho el Expediente de Contratación de la referencia, con su respectivo contrato publicado al portal del Módulo de Contratos del SEACE conforme lo dispone el 87.1. El contrato se perfecciona con la suscripción del documento que lo contiene, salvo en los contratos derivados de licitaciones públicas abreviadas para bienes, concursos públicos abreviados o comparación de precios, en los que el contrato se puede perfeccionar con la recepción de la orden de compra o de servicio.</p><p>Sobre el particular debo precisar que el procedimiento de Selección se encuentra consentido y administrativamente firme el otorgamiento de la Buena Pro.</p></td></tr>
<tr><td rowspan="3" class="num">5</td><th colspan="3" class="seccion">SE ADJUNTA:</th></tr>
<tr><td colspan="3" class="adj" contenteditable="plaintext-only" aria-label="Documentos adjuntos" title="Puede editar este texto antes de imprimir">▪ Ficha de Operación Transferencia al MEF.<br>▪ Un (01) expediente de contratación en original completos.</td></tr>
<tr><td colspan="3" class="cierre" contenteditable="plaintext-only" aria-label="Despedida" title="Puede editar este texto antes de imprimir">Sin otro particular, aprovecho de la oportunidad para renovarle mis consideraciones más distinguidas.<br><br>Atentamente.</td></tr>
<tr><td class="num">6</td><td colspan="3" class="espacio"></td></tr><tr><td colspan="4" class="firma">ESPECIALISTA EN CONTRATACIONES</td></tr>
</table></main></body></html>`;
}