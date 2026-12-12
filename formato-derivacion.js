function formatoDerivacion(expediente, resultado, iniciales) {
  const escapar = valor => String(valor ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fecha = iso => iso ? iso.split('-').reverse().join('/') : '';
  const codigo = codigoExpediente(expediente);
  const abreviatura = expediente.tipo_procedimiento_abr || '';
  const numero = String(expediente.nro_procedimiento ?? '').padStart(3,'0');
  const anio = expediente.anio_expediente || resultado.fecha_documento.slice(0,4);
  const carta = [numero,anio,abreviatura,'CONSENTIDO',expediente.sigla || panel.entidad].filter(Boolean).join('-');
  const titulo = expediente.tipo_procedimiento + ' N° ' + (abreviatura && codigo.startsWith(abreviatura+'-') ? codigo.slice(abreviatura.length+1) : codigo);
  const postores = resultado.postores.map(p => `<tr>${[p.numeroItem,p.ruc,p.razon,p.monto == null ? '' : moneda.format(p.monto),fecha(p.adjudicado),fecha(p.consentido)].map(v=>'<td>'+escapar(v)+'</td>').join('')}</tr>`).join('');
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Carta ${escapar(carta)}</title><style>
  *{box-sizing:border-box}body{margin:0;background:#dae3ec;color:black;font:9pt Arial,sans-serif}
  main{background:white;width:210mm;min-height:297mm;margin:10px auto;padding:8mm 16mm}
  header,h2,.firma{margin:0;text-align:center;border:1px solid black;padding:6px;background:#cef0fb;font-size:10pt}
  header{position:relative;background:#92ddf4;padding:6px 32px;font-weight:bold}header small{position:absolute;right:4px;top:40%;font-size:6pt}
  section{display:grid;grid-template-columns:6.5% 1fr;border:1px solid black;border-top:0}
  .num,.etiqueta,h3{background:#cdebf6;font-weight:bold}.num{text-align:center;border-right:1px solid black;padding:3px}
  .datos{display:grid;grid-template-columns:34% 1fr;min-height:25px}.datos>*{padding:4px;align-content:center}.etiqueta{border-right:1px solid black}
  .den{min-height:62px}.destino{text-align:center;color:#a00000;font-weight:bold}
  h3{font-size:8.5pt;margin:0;padding:3px;border-bottom:1px solid black}p{margin:5px 4px;text-align:justify}
  .adjunto{padding:7px;background:#fcece3}.espacio{height:65px}.firma{font-weight:bold;font-size:8pt}
  table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:7.5pt}th,td{border:1px solid #333;padding:3px;overflow-wrap:anywhere}th{background:#e2f2f9}td:nth-child(4){text-align:right}
  header,h2{min-height:10mm;align-content:center}
  .datos{min-height:9mm}.den{min-height:25mm}
  section:nth-of-type(5) p{font-size:9.5pt;line-height:1.24;margin:2mm 1mm}
  .postores td,.postores th{padding:1.6mm 1mm}
  .espacio{height:28mm}.firma{padding:3mm}
  [contenteditable]{white-space:pre-wrap;overflow-wrap:anywhere}
  @media screen{[contenteditable]{cursor:text}[contenteditable]:hover,[contenteditable]:focus{outline:1px dashed #317489;outline-offset:-1px}}
  @media print{[contenteditable]{outline:none}}
  @page{size:A4 portrait;margin:8mm 16mm}@media print{body,main{margin:0;padding:0;width:auto;min-height:0;background:white}*{print-color-adjust:exact}tr,.firma,.espacio{break-inside:avoid}section.postores{display:block;position:relative;padding-left:6.5%}.postores>.num{position:absolute;inset:0 auto 0 0;width:6.5%}}
  </style></head><body><main>
  <header>CONSENTIDO Y ADMINISTRATIVAMENTE FIRME EL OTORGAMIENTO DE LA BUENA PRO DEL PROCEDIMIENTO DE SELECCIÓN.<small>${escapar(iniciales)}</small></header>
  <h2>${escapar(titulo)}</h2>
  <section><div class="num">1</div><div class="datos"><b class="etiqueta">CARTA:</b><b>${escapar(carta)}</b></div></section>
  <section><div class="num">2</div><div class="datos"><b class="etiqueta">FECHA DEL DOCUMENTO:</b><span>${fecha(resultado.fecha_documento)}</span></div></section>
  <section><div class="num">3</div><div class="datos"><b class="etiqueta">DEPENDENCIA A LA QUE SE DIRIGE EL DOCUMENTO</b><span class="destino" contenteditable="plaintext-only" role="textbox" aria-label="Dependencia destinataria">EJECUCIÓN CONTRACTUAL</span></div></section>
  <section><div class="num">4</div><div class="datos den"><b class="etiqueta">DENOMINACIÓN DE LA CONVOCATORIA</b><span>${escapar(expediente.denominacion)}</span></div></section>
  <section><div class="num">5</div><div><h3>SOBRE LA INFORMACIÓN GENERAL</h3>
  <p><b>239.3.</b> Una vez consentido o administrativamente firme el otorgamiento de la buena pro, se remite el expediente de contratación a la entidad contratante para el perfeccionamiento y ejecución del contrato respectivo. Todas aquellas situaciones que se presenten con posterioridad al consentimiento de la buena pro corresponden ser efectuadas por la entidad contratante, así como, la verificación posterior de la oferta ganadora.</p>
  <p><b>Artículo 90. Plazos y procedimiento para el perfeccionamiento del contrato</b><br>90.1. El postor ganador de la buena pro presenta los requisitos para perfeccionar el contrato dentro del plazo de ocho días hábiles contabilizados desde el día siguiente al registro del consentimiento de la buena pro en la Pladicop o de que ésta haya quedado administrativamente firme.<br>90.2. En caso no se requiera de la presentación de la garantía de fiel cumplimiento, el postor ganador presenta los requisitos para perfeccionar el contrato dentro del plazo de cinco días hábiles.</p>
  <p>Sobre el particular debo precisar que el procedimiento de selección se encuentra consentido y administrativamente firme el otorgamiento de la Buena Pro.</p></div></section>
  <section class="postores"><div class="num">6</div><div><h3>POSTORES ADJUDICADOS</h3><table><colgroup><col style="width:9%"><col style="width:16%"><col style="width:30%"><col style="width:15%"><col style="width:15%"><col style="width:15%"></colgroup><thead><tr><th>Ítem</th><th>RUC</th><th>Razón social</th><th>Monto S/</th><th>Fecha adjudicado</th><th>Fecha consentido</th></tr></thead><tbody>${postores}</tbody></table></div></section>
  <section><div class="num">7</div><div><h3>SE ADJUNTA:</h3><div class="adjunto" contenteditable="plaintext-only" role="textbox" aria-multiline="true" aria-label="Documentos adjuntos">▪ Ficha de consentimiento del procedimiento de selección del SEACE<br>▪ Un (01) expediente de contratación en original con folios completos.</div><p contenteditable="plaintext-only" role="textbox" aria-multiline="true" aria-label="Texto de cierre">Sin otro particular, aprovecho de la oportunidad para renovarle mis consideraciones más distinguidas.<br>Atentamente.</p></div></section>
  <section><div class="num">8</div><div class="espacio"></div></section><div class="firma">ESPECIALISTA EN CONTRATACIONES</div>
  </main></body></html>`;
}
