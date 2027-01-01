function informeDesierto(r, usuario, fechaDocumento, numeros = {}) {
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const codigo = codigoExpediente(r);
  const abrev = r.tipo_procedimiento_abr || '';
  const identificador = abrev && codigo.startsWith(abrev+'-') ? codigo.slice(abrev.length+1) : codigo;
  const procedimiento = esc(r.tipo_procedimiento)+' N° '+esc(identificador);
  const rotulo = rotuloDocumento(numeros,'Inf_Desierto','OFICIO');
  const oficio = [numeroDocumento(numeros,'Inf_Desierto',String(r.nro_procedimiento ?? '').padStart(3,'0')),r.anio_expediente || fechaCorta(r.fecha_recepcion).slice(-4),abrev,'DESIERTO',r.sigla || usuario.entidad,numeroConvocatoria(r)].filter(Boolean).join('-');
  const fecha = campoFechaImpresion('Fecha del documento', fechaDocumento);
  const edit = ' contenteditable="plaintext-only" title="Editar antes de imprimir"';
  const cols = '<colgroup>'+[6,7,11.5,10,25,32,8.5].map(w=>'<col style="width:'+w+'%">').join('')+'</colgroup>';
  const cab = '<tr><th colspan="7" class="titulo">INFORME DE ANÁLISIS DE DECLARACIÓN DE DESIERTO<small>'+esc(usuario.iniciales)+'</small></th></tr><tr><th colspan="7" class="sub">'+procedimiento+'</th></tr>';
  const num = (n,filas=1)=>'<th class="num" rowspan="'+filas+'">'+n+'</th>';
  const seccion = (n,t,filas)=>'<tr>'+num(n,filas)+'<th colspan="6">'+t+'</th></tr>';
  const dato = (n,t,v,cl='')=>'<tr><th>'+n+'</th><th colspan="2">'+t+'</th><td colspan="3" class="dato '+cl+'">'+v+'</td></tr>';
  const marca = (g,n)=>'<td class="marca"><input aria-label="Seleccionar opción '+n+'" type="'+(g==='motivo'?'radio':'checkbox')+'" name="'+g+'"></td>';
  const opcion = (g,n,t)=>'<tr><td class="clave">'+n+'</td><td colspan="4">'+t+'</td>'+marca(g,n)+'</tr>';
  const otras = (g,n,t)=>'<tr><td class="clave">'+n+'</td><td class="clave">Otras</td><td class="amarillo" colspan="3"'+edit+'>'+t+'</td>'+marca(g,n)+'</tr>';
  const otrasTexto = 'Los postores no estructuraron adecuadamente sus ofertas, pues la no admisión o descalificación de las mismas deriva de errores en las ofertas y a la vez el monto ofertado supera la cuantía de contratación.';
  const p1 = `<tr>${num(1,2)}<th rowspan="2" colspan="3">DATOS DEL DOCUMENTO</th><td class="rotulo">${rotulo}</td><td class="dato" colspan="2">${esc(oficio)}</td></tr>
<tr><td class="rotulo">Fecha del Documento</td><td colspan="2" class="dato">${fecha}</td></tr>
<tr>${num(2)}<th colspan="3">FUNCIONARIO A LA QUE SE DIRIGE EL INFORME</th><td colspan="3" class="dato destinatario"><select id="destino" aria-label="Dependencia destinataria" disabled><option>Cargando dependencias…</option></select><span id="destino-papel"></span></td></tr>
${seccion(3,'ANTECEDENTES',2)}<tr><td colspan="6" ${edit}></td></tr>
${seccion(4,'DATOS DEL PROCEDIMIENTO DE SELECCIÓN QUE SE DECLARÓ DESIERTO',6)}
${dato('4.1','TIPO Y NÚMERO DE PROCEDIMIENTO DE SELECCIÓN',procedimiento)}
${dato('4.2','DENOMINACIÓN DE LA CONVOCATORIA',esc(r.denominacion),'den')}
${dato('4.2','N° REFERENCIA DEL PAC',esc(r.nro_ref_pac))}
${dato('4.2','CUANTÍA DEL PROCEDIMIENTO DE SELECCIÓN',r.cuantia==null?'':esc(moneda.format(r.cuantia)))}
<tr><th>4.4</th><th colspan="2">ÍTEM(S) DECLARADO(S) DESIERTO(S)</th><td class="dato amarillo" colspan="3"${edit}>ITEM 01</td></tr>
${seccion(5,'MOTIVOS DE LA DECLARACIÓN DE DESIERTO',4)}
<tr><td colspan="5" class="mantequilla"${edit}>No se presentaron ofertas, debido a que los participantes no presentaron sus ofertas.</td>${marca('motivo',1)}</tr>
<tr><td colspan="5" class="mantequilla"${edit}>Se registraron ___ participantes, ninguno presentó su oferta.</td>${marca('motivo',2)}</tr>
<tr><td colspan="5" class="mantequilla"${edit}>Se presentaron ___ ofertas, debido a:<br>___ oferta(s) no admitida(s).<br>___ oferta(s) descalificada(s).<br>___ oferta(s) que superan la cuantía de contratación.</td>${marca('motivo',3)}</tr>
${seccion(6,'ACCIONES REALIZADAS PARA DETERMINAR LAS CAUSAS PROBABLES DE LA DECLARACIÓN DE DESIERTO',7)}
<tr><td colspan="6">Para determinar las causas probables de la declaratoria de desierto que no permitieron la conclusión del procedimiento se realizaron las siguientes acciones:</td></tr>
${opcion('acciones','6.1','Se solicitó a los proveedores que participaron en el estudio de mercado comuniquen las razones por las que no participaron en el procedimiento de selección.')}
${opcion('acciones','6.2','Se solicitó a los proveedores registrados como participantes en el procedimiento comuniquen las razones por las que no presentaron sus ofertas.')}
${opcion('acciones','6.3','Se analizó las consultas y observaciones presentadas durante el procedimiento y el pliego de absolución de consultas y observaciones.')}
${opcion('acciones','6.4','Se analizó el proceso de admisión, calificación y evaluación de ofertas, a fin de determinar las causas probables que no permitieron la conclusión del procedimiento.')}
${otras('acciones','6.5',otrasTexto)}`;
  const p2 = `${seccion(7,'CAUSAS PROBABLES QUE NO PERMITIERON LA CONCLUSIÓN DEL PROCEDIMIENTO',8)}
<tr><td colspan="6">Luego de realizar las acciones detalladas en el numeral precedente, se ha podido determinar que la declaratoria de desierto pudo tener como origen en lo siguiente:</td></tr>
${opcion('causas','7.1','El valor estimado no estuvo acorde con los precios del mercado.')}
${opcion('causas','7.2','Las especificaciones técnicas, términos de referencia o expediente técnico, según corresponda, contenía estándares técnicos muy elevados, difíciles de cumplir.')}
${opcion('causas','7.3','Los requisitos de calificación fueron establecidos de acuerdo con estándares muy elevados, difíciles de cumplir.')}
${opcion('causas','7.4','Los postores no estructuraron adecuadamente sus ofertas, pues la no admisión o descalificación de las mismas deriva de errores en las ofertas.')}
${otras('causas','7.5',otrasTexto)}
<tr><td class="clave">7.6</td><td colspan="5" class="mantequilla"${edit}>Detallar el sustento técnico de las posibles causas.</td></tr>
${seccion(8,'BASE LEGAL',2)}
<tr><td colspan="6"><b>Artículo 84. Declaración de desierto (...)<br>84.3.</b> Posteriormente a la publicación de la declaratoria de desierto y previo a la siguiente convocatoria, se realiza lo siguiente:<br><b>a)</b> Los evaluadores remiten a la DEC y al funcionario o servidor que aprobó el expediente de contratación un informe en el que identifican las causas que no permitieron el otorgamiento de la buena pro en el procedimiento de selección, que es registrado en la Pladicop.<br><b>b)</b> En caso se determine que la causa del desierto se encuentra relacionada con el requerimiento, la DEC informa de ello al área usuaria para que modifique el requerimiento o realiza las modificaciones correspondientes y los remite al área usuaria para su no objeción.<br><b>c)</b> En caso no se haya presentado ninguna oferta, este informe es realizado por la DEC y remitido al funcionario o servidor que tiene facultades para aprobar los expedientes de contratación en la entidad contratante, debiendo proponer las modificaciones a la estrategia de contratación o al requerimiento según corresponda.</td></tr>
<tr>${num(9,3)}<td colspan="6" class="mantequilla"${edit}>En ese sentido, se solicita que antes de una nueva convocatoria, se adopten las medidas siguientes:</td></tr>
<tr><td colspan="6" class="amarillo"${edit}>En atención al artículo 84 del Reglamento de la Ley General de Contrataciones Públicas se recomienda, poner en conocimiento al funcionario que aprobó el expediente de contratación sobre la declaratoria de desierto.<br><br>Se recomienda remitir el expediente de contratación al área usuaria para su pronunciamiento mediante informe su persistencia de la necesidad de contratar. En caso afirmativo, se solicita al área usuaria revisar los términos de referencia y/o especificaciones técnicas, incorpore los ajustes que resulten necesarios y remita la versión final - de corresponder, para una siguiente convocatoria.</td></tr>
<tr><td colspan="6" class="mantequilla"${edit}>Solo en caso que producto de la implementación de las medidas correctivas se modifique algún extremo del expediente de contratación, se solicita gestionar una nueva aprobación del mismo.</td></tr>
<tr>${num(10,2)}<td colspan="6" class="firma"></td></tr><tr><th colspan="6" class="centro">NOMBRE Y FIRMA DEL COMITÉ O OFICIAL DE COMPRAS</th></tr>`;
  return `<!doctype html><html lang="es"><meta charset="utf-8"><title>Informe de desierto · ${esc(codigo)}</title><style>
*{box-sizing:border-box}body{margin:0;background:#dbe4ec;font:9pt/1.18 Arial,sans-serif;color:black}
article{background:white;width:210mm;min-height:297mm;margin:8px auto;padding:10mm 8mm 4mm 10mm;display:flex;flex-direction:column}
table{border-collapse:collapse;table-layout:fixed;width:100%;height:260mm;border:1.5pt solid black}td,th{border:.65pt solid black;padding:1.3pt 2pt;overflow-wrap:anywhere}
th,.clave,.rotulo{background:#ccecf8}th{text-align:left;vertical-align:top}.num,.centro,.dato,.marca{text-align:center}.dato,.amarillo{font-weight:bold}.den{text-align:justify;font-size:7pt;font-weight:normal}.rotulo{text-align:right}.amarillo,.mantequilla{background:#fff2b6}.destinatario,.destinatario select{background:#fff8cf}.destinatario{position:relative;padding:0}.destinatario select{position:absolute;inset:0;width:100%;height:100%;box-sizing:border-box;margin:0;font:inherit;color:inherit;text-align:center}.destinatario span{display:none}@media print{.destinatario select{display:none}.destinatario span{display:block}}
.titulo,.sub{text-align:center;vertical-align:middle}.titulo{position:relative;background:#97dcf4;height:8mm;font-size:13pt;padding:2pt 18pt}.titulo small{position:absolute;right:2pt;top:36%;font-size:6pt}.sub{height:12mm;font-size:11pt}.firma{height:32mm}.marca input{appearance:none;display:inline-block;width:9pt;height:9pt;border:1pt solid black;border-radius:100%;margin:0;vertical-align:middle}.marca input:checked{background:radial-gradient(black 45%,white 48%)}footer{margin-top:auto;text-align:center;font-size:9pt;padding-top:3mm}
@page{size:A4 portrait;margin:0}@media print{body{background:white}article{margin:0;break-after:page}article:last-child{break-after:auto}*{print-color-adjust:exact}tr{break-inside:avoid}}
</style>${[p1,p2].map((p,i)=>'<article><table>'+cols+cab+p+'</table><footer>'+(i+1)+' de 2</footer></article>').join('')}${scriptFechasImpresion()}</html>`;
}
(() => {
  const vista = $('desierto-previa'), hoja = $('desierto-hoja'), imprimir = $('desierto-imprimir');
  let generando = false;
  $('abrir-informe-desierto').onclick = async () => {
    if (!actual || modo !== 'consulta' || ocupado || generando) return;
    const expediente = actual;
    if (!await preguntarRegistro('¿Generar el Informe de Desierto?')) return;
    generando = true;
    let resultado;
    try {
      const {data,error} = await db.rpc('generar_informe_desierto',{token,registro:expediente.id});
      if (error) throw error;
      resultado = data;
      Object.assign(expediente,{etapa_seleccion:data.estado,fecha_estado:data.fecha_estado,version_ficha:data.version});
      if (actual !== expediente || modo !== 'consulta') return;
      mostrar(expediente);
    } catch {
      $('estado').textContent = 'No se pudo generar el informe de desierto. Vuelva a intentarlo.';
      return;
    } finally { generando = false; }
    imprimir.disabled = true;
    const entidad = actual.ruc || panel.ruc;
    hoja.onload = async () => {
      const doc = hoja.contentDocument, combo = doc?.getElementById('destino');
      if (!combo) return;
      imprimir.disabled = false;
      try {
        const {data,error} = await db.rpc('gestionar_catalogo_certificacion', {
          token, entidad, accion:'listar', tipo:'dependencia', registro:null, anterior:null, valor:''
        });
        if (error) throw error;
        const nombres = data.filas.map(fila => fila.nombre);
        combo.replaceChildren(new Option('Seleccione su dependencia', ''),
          ...nombres.map(nombre => new Option(nombre,nombre)));
        const normalizar = nombre => nombre.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase();
        combo.value = nombres.find(nombre => normalizar(nombre) === 'ADMINISTRACION')
          || nombres.find(nombre => /\bADMINISTRACION\b/.test(normalizar(nombre))) || '';
        combo.disabled = !nombres.length;
        const actualizar = () => { doc.getElementById('destino-papel').textContent = combo.value; };
        combo.onchange = actualizar;
        actualizar();
      } catch {
        combo.replaceChildren(new Option('No se pudieron cargar las dependencias. Vuelva a abrir el informe.', ''));
      }
    };
    let numeros;
    try { numeros = await consultarNumeracionDocumento(expediente.id); }
    catch { $('estado').textContent = 'El informe se guardó. No se pudo consultar su numeración; vuelva a abrirlo.'; return; }
    hoja.srcdoc = informeDesierto(expediente,panel,resultado.fecha_documento,numeros);
    vista.showModal();
  };
  imprimir.onclick = () => {
    if (!validarFechasImpresion(hoja.contentDocument)) return;
    hoja.contentWindow.focus();
    hoja.contentWindow.print();
  };
  $('desierto-cerrar').onclick = () => vista.close();
  vista.onclose = () => { hoja.onload = null; hoja.removeAttribute('srcdoc'); };
})();