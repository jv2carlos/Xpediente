function mostrarInformeSegmentacion(r, total, importe, moneda) {
  const dialogo = document.getElementById('informe');
  const marco = dialogo.querySelector('iframe');
  const imprimir = document.getElementById('imprimir-informe');
  const categoria = r.matriz_segmentacion;
  const servicio = /servicio|consultor/i.test(r.objeto);
  const requerimiento = servicio ? 'los términos de referencia' : 'las especificaciones técnicas';
  const criterios = [
    ['Procedimiento declarado desierto en los dos últimos años', r.desierto],
    ['Promedio de postores en los dos últimos años de hasta ' + (servicio ? 'dos' : 'tres'), r.promedio_postores],
    ['Disponibilidad limitada en el mercado', r.disponibilidad]
  ];
  const positivos = criterios.filter(([,v]) => /^s[ií]$/i.test(v)).map(([nombre]) => nombre.toLowerCase());
  const sustento = positivos.length ? 'Se identificaron los siguientes factores de riesgo: ' + positivos.join('; ') + '.' :
    'Las tres respuestas registradas son negativas. Ninguno de los factores consultados eleva el riesgo en la matriz.';
  const [objetivo,accion,control] = {
    Rutinario: [
      'Atender el requerimiento a tiempo y reducir los costos administrativos.',
      'Revisar al menos una fuente, como precios históricos, información del SEACE o cotizaciones comparables.',
      'Comprobar que el precio de referencia y el plazo de entrega correspondan a las condiciones requeridas.'
    ],
    Operacional: [
      'Aprovechar el volumen de la contratación para obtener mejores condiciones sin limitar la participación.',
      'Contrastar al menos dos fuentes de información y comparar precios, plazos y condiciones de atención.',
      'Documentar las diferencias entre las fuentes y justificar el monto estimado antes de convocar.'
    ],
    Crítico: [
      'Disminuir el riesgo de falta de ofertas y proteger la continuidad de la atención.',
      'Consultar al mercado mediante una herramienta escrita o una reunión para identificar barreras de participación.',
      'Registrar las respuestas de los proveedores y revisar con el área usuaria las condiciones que restringen la oferta.'
    ],
    Estratégico: [
      'Reducir la exposición a interrupciones y sobrecostos ante la alta cuantía y el alto riesgo.',
      'Emplear al menos dos herramientas de consulta al mercado para contrastar disponibilidad, capacidad y plazos.',
      'Comparar las alternativas de suministro y documentar medidas de contingencia con el área usuaria.'
    ]
  }[categoria];
  const dinero = cents => 'S/ ' + moneda.format(cents / 100);
  const valores = {
    nombre:r.denominacion, objeto:r.objeto, proceso:r.tipo_procedimiento, fecha:fechaCortaHoy(),
    monto:dinero(importe), inicial:dinero(total-importe), actualizado:dinero(total), corte:dinero(total/10),
    porcentaje: r.porcentaje.toLocaleString('es-PE',{maximumFractionDigits:4}) + '%',
    comparacion: importe*10 > total ? 'supera' : 'no supera',
    cuantia:r.tipo_cuantia, riesgo:r.nivel_riesgo, categoria, interaccion:r.tipo_interaccion,
    referencia:servicio ? 'Términos de referencia' : 'Especificaciones técnicas',
    respuestas:criterios.map(([nombre,v]) => nombre + ': ' + v).join('\n'),
    sustento, objetivo, accion, control, requerimiento
  };
  imprimir.disabled = true;
  dialogo.querySelector('#cerrar-informe').onclick = () => dialogo.close();
  imprimir.onclick = () => marco.contentWindow.print();
  marco.onload = () => {
    const doc = marco.contentDocument;
    for (const nodo of doc.querySelectorAll('[data-campo]')) nodo.textContent = valores[nodo.dataset.campo];
    // Ajustar la tipografía de cada hoja si la denominación ocupa varias líneas.
    for (const pagina of doc.querySelectorAll('article')) {
      for (let tam = 9.75; pagina.scrollHeight > pagina.clientHeight && tam >= 8; tam -= .25) {
        pagina.style.fontSize = tam + 'pt';
      }
    }
    imprimir.disabled = false;
  };
  dialogo.showModal();
  marco.srcdoc = `<!doctype html><html lang="es"><meta charset="utf-8">
<title>Informe de segmentación</title>
<style>
@page{size:A4 portrait;margin:0}
*{box-sizing:border-box}
body{margin:0;background:#384452;color:#111;font:10pt/1.22 Arial,sans-serif}
article{width:210mm;height:296mm;margin:12px auto;background:white;padding:14mm 18mm 0;overflow-wrap:anywhere}
h1,h2,h3{font-size:1em;margin:1em 0 .6em}
h1{text-decoration:underline;margin-top:0}
h2 span{display:inline-block;width:3em}
dl{display:grid;grid-template-columns:32mm 1fr;row-gap:.8em;border-bottom:2px solid;padding-bottom:.4em}
dt{font-weight:bold}dd{margin:0}
p,li{text-align:justify;margin:.6em 0}p{text-indent:2.5em}
ul{padding-left:3em;margin:.6em 0}li{margin:.2em 0}
.totales b{display:inline-block;min-width:64mm;font-weight:normal}
table{width:100%;border-collapse:collapse;table-layout:fixed;margin:1em 0 2em}
th,td{border:1px solid black;padding:.35em .45em}
thead th{background:#dcebf6}tbody th{text-align:left}
[data-campo=respuestas]{white-space:pre-line}
.matriz{font-size:.92em;text-align:center}
.matriz td,.matriz th{padding:.5em .25em}
.matriz td:nth-child(2),.matriz td:nth-child(6),.matriz td:last-child{text-align:left}
.matriz td{height:96mm}
.resumen li{margin:1em 0}
.final p{text-indent:0;padding-left:1em}
footer{width:65mm;margin:36mm auto 0;border-top:1px solid;text-align:center;font-size:.85em;padding-top:.4em;font-weight:bold}
[contenteditable]:hover,[contenteditable]:focus{background:#fff5c4}
@media print{body{background:white}article{margin:0;height:auto;break-after:page;print-color-adjust:exact}article:last-child{break-after:auto}[contenteditable]{background:white!important;outline:none}}
</style>
<article>
<h1>SEGMENTACIÓN DE LA CONTRATACIÓN DE BIENES Y SERVICIOS</h1>
<dl>
<dt>PARA:</dt><dd contenteditable="plaintext-only">Jefe(a) de la Oficina General de Administración y Finanzas</dd>
<dt>DE:</dt><dd contenteditable="plaintext-only">Jefe(a) de la Oficina de Abastecimiento / Dependencia Encargada de las Contrataciones</dd>
<dt>ASUNTO:</dt><dd>Segmentación de la contratación de <span data-campo="nombre"></span></dd>
<dt>REFERENCIA:</dt><dd contenteditable="plaintext-only" data-campo="referencia"></dd>
<dt>FECHA:</dt><dd contenteditable="plaintext-only">Cusco, <span data-campo="fecha"></span></dd>
</dl>
<p>Es grato dirigirme a usted para saludarlo cordialmente e informar lo siguiente respecto al procedimiento de segmentación de la contratación de la referencia.</p>
<h2><span>I.</span>ANTECEDENTES</h2>
<p>La Ley N.º 32069, Ley General de Contrataciones Públicas, establece el marco normativo para la contratación oportuna de bienes, servicios y obras y regula la participación de los actores involucrados en el proceso de contratación pública.</p>
<p>Mediante Decreto Supremo N.º 009-2025-EF se aprueba el Reglamento de la Ley General de Contrataciones Públicas. La Directiva N.º 0002-2025-EF/54.01 establece disposiciones para la elaboración del Plan Anual de Contrataciones (PAC).</p>
<p>El requerimiento corresponde a <span data-campo="objeto"></span>, con una cuantía de <b data-campo="monto"></b>. El procedimiento registrado es <span data-campo="proceso"></span>.</p>
<p>Según la matriz de la entidad, la contratación corresponde a la categoría <b data-campo="categoria"></b>. La interacción prevista es <span data-campo="interaccion"></span>.</p>
<h2><span>II.</span>ANÁLISIS</h2>
<p>Conforme al numeral 42.1 del Reglamento, la segmentación permite clasificar las contrataciones del PAC, orientar la estrategia de contratación y organizar los recursos de la dependencia encargada de las contrataciones y del área usuaria.</p>
<p>El numeral 125.1 distingue cuatro categorías para bienes y servicios según la cuantía y el riesgo.</p>
<ul><li><b>Rutinarios:</b> baja cuantía y bajo riesgo.</li><li><b>Operacionales:</b> alta cuantía y bajo riesgo.</li><li><b>Críticos:</b> baja cuantía y alto riesgo.</li><li><b>Estratégicos:</b> alta cuantía y alto riesgo.</li></ul>
<h3>Parámetros de segmentación</h3>
<p>El cálculo considera todos los registros de la matriz de la entidad e incluye una sola vez la contratación seleccionada.</p>
<ul class="totales">
<li><b>Monto sin esta contratación</b> <strong data-campo="inicial"></strong></li>
<li><b>Contratación seleccionada</b> <strong data-campo="monto"></strong></li>
<li><b>Monto total actualizado</b> <strong data-campo="actualizado"></strong></li>
<li><b>Línea de corte (10 %)</b> <strong data-campo="corte"></strong></li>
</ul>
</article>
<article>
<table>
<thead><tr><th style="width:42%">Parámetro</th><th>Detalle</th></tr></thead>
<tbody>
<tr><th>Objeto</th><td data-campo="objeto"></td></tr>
<tr><th>Tipo de proceso</th><td data-campo="proceso"></td></tr>
<tr><th>Cuantía del requerimiento</th><td data-campo="monto"></td></tr>
<tr><th>Clasificación por cuantía</th><td><span data-campo="cuantia"></span> (<span data-campo="porcentaje"></span> del total)</td></tr>
<tr><th>Criterios de riesgo evaluados</th><td data-campo="respuestas"></td></tr>
<tr><th>Nivel de riesgo</th><td data-campo="riesgo"></td></tr>
<tr><th>Categoría</th><td data-campo="categoria"></td></tr>
<tr><th>Nivel mínimo de interacción con el mercado</th><td data-campo="interaccion"></td></tr>
</tbody></table>
<h3>Matriz de segmentación y tipo de interacción</h3>
<p>A continuación se presenta la clasificación correspondiente a la contratación seleccionada.</p>
<h3>MATRIZ DE SEGMENTACIÓN Y TIPO DE INTERACCIÓN</h3>
<table class="matriz">
<thead><tr><th style="width:5%">N.º</th><th style="width:20%">Descripción del ítem</th><th style="width:13%">Valor de la cuantía (S/)</th><th style="width:10%">Cuantía (Art. 125)</th><th style="width:10%">Nivel de riesgo (Art. 125.3)</th><th style="width:16%">Justificación de la categoría</th><th style="width:13%">Categoría (Art. 125.1)</th><th>Interacción (Art. 127)</th></tr></thead>
<tbody><tr><td>1</td><td data-campo="nombre"></td><td data-campo="monto"></td><td data-campo="cuantia"></td><td data-campo="riesgo"></td><td><span data-campo="sustento"></span> El importe <span data-campo="comparacion"></span> el 10 % del total.</td><td><b data-campo="categoria"></b></td><td data-campo="interaccion"></td></tr></tbody>
</table>
</article>
<article>
<h3>Resumen de la clasificación · Art. 125.1</h3>
<p>La clasificación de la contratación se sustenta en los siguientes elementos.</p>
<ul class="resumen">
<li><b><span data-campo="categoria"></span> (<span data-campo="cuantia"></span> y <span data-campo="riesgo"></span>).</b> La cuantía de <span data-campo="monto"></span> representa el <span data-campo="porcentaje"></span> del total de la matriz y <span data-campo="comparacion"></span> la línea de corte de <span data-campo="corte"></span>.</li>
<li><b>Objeto de la contratación.</b> <span data-campo="nombre"></span></li>
<li><b>Objetivo estratégico.</b> <span data-campo="objetivo"></span></li>
<li><b>Continuidad.</b> Coordinar con el área usuaria las fechas de atención y verificar los plazos que ofrecen los proveedores para prevenir interrupciones.</li>
</ul>
<p>La categoría asignada determina el tipo de interacción previsto en la matriz. Para el procedimiento <span data-campo="proceso"></span> corresponde realizar una <b data-campo="interaccion"></b>.</p>
<h3>Gestión de riesgos</h3>
<p>Para esta contratación, la evaluación de las respuestas registradas da el siguiente resultado.</p>
<ul class="resumen">
<li><b>Riesgo de mercado.</b> <span data-campo="sustento"></span></li>
<li><b>Estrategia de mitigación.</b> <span data-campo="accion"></span></li>
<li><b>Punto de control.</b> <span data-campo="control"></span></li>
</ul>
<p>Antes de emitir el informe, verificar si la entidad contrató anteriormente el bien o servicio y confirmar que el total registrado comprende el PAC vigente de bienes y servicios. La matriz no recoge el antecedente de contratación previa.</p>
<h2><span>III.</span>CONCLUSIÓN</h2>
<section class="final">
<p>3.1. El requerimiento por <span data-campo="monto"></span> se clasifica en la categoría <b data-campo="categoria"></b> por su combinación de <span data-campo="cuantia"></span> y <span data-campo="riesgo"></span>.</p>
<p>3.2. <span data-campo="sustento"></span></p>
<p>3.3. La interacción mínima indicada por la matriz es <b data-campo="interaccion"></b>. <span data-campo="accion"></span></p>
</section>
</article>
<article>
<section class="final">
<p>3.4. La estrategia deberá considerar el siguiente objetivo: <span data-campo="objetivo"></span> Revisar con el área usuaria <span data-campo="requerimiento"></span> y verificar que las condiciones de contratación permitan la participación de proveedores.</p>
<p>3.5. Se remite el presente informe para continuar con las actuaciones preparatorias correspondientes en el marco de la Ley N.º 32069, su Reglamento aprobado por Decreto Supremo N.º 009-2025-EF y la Directiva N.º 0002-2025-EF/54.01.</p>
</section>
<br>Es todo cuanto informo a usted para su conocimiento y fines correspondientes.<br><br>Atentamente,
<footer>Responsable de la<br>Dependencia Encargada de las Contrataciones</footer>
</article></html>`;
}
