function formatoConformidadBases(expediente, datos, comite) {
  return formatoActaEvaluadores(expediente, datos, comite, false);
}

function formatoActaEvaluadores(expediente, datos, comite, modelo) {
  const pliego = modelo === 'pliego';
  const noObjecion = modelo === 'no-objecion';
  const acta = datos.acta;
  const esc = valor => String(valor ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  const fecha = valor => valor ? esc(valor.slice(0,10).split('-').reverse().join('/')) : '';
  const codigo = codigoExpediente(expediente);
  const abreviatura = expediente.tipo_procedimiento_abr || '';
  const numero = String(expediente.nro_procedimiento ?? '').padStart(3,'0');
  const anio = expediente.anio_expediente || (datos.conformidad || expediente.fecha_recepcion || '').slice(0,4);
  const informe = noObjecion ? [numero,anio,abreviatura,'SOLIC-NO OBJECION',panel.entidad,codigo.split('-').pop()].filter(Boolean).join('-') : pliego ? [numero,anio,abreviatura,'APROB-PLIEGO',panel.entidad].filter(Boolean).join('-') : acta.numero || [numero,anio,abreviatura,'CONFORMIDAD-BASES',panel.entidad,codigo.split('-').pop()].filter(Boolean).join('-');
  const cargos = ['Presidente','Primer miembro','Segundo miembro'];
  const rol = comite ? 'Comité' : 'Oficial de Compras';
  const encabezado = noObjecion ? 'SOLICITUD AL ÁREA USUARIA DE NO OBJECIÓN' : pliego ? 'ACTA DE APROBACIÓN DEL PLIEGO DE ABSOLUCIÓN DE CONSULTAS Y OBSERVACIONES E INTEGRACIÓN DE BASES' : 'ACTA DE EVALUADORES DE CONFORMIDAD DE BASES';
  const seccion = (n,contenido) => `<section><aside>${n}</aside><div>${contenido}</div></section>`;
  const fila = (anchos,...celdas) => `<div class="fila" style="grid-template-columns:${anchos}">${celdas.join('')}</div>`;
  const etiqueta = t => '<b class="azul">'+t+'</b>';
  const valor = v => '<b class="valor">'+esc(v)+'</b>';
  const campo = (t,v) => fila(pliego?'32% 1fr':'27.8% 1fr',etiqueta(t),valor(v));
  const miembros = comite ? cargos.map((cargo,i) => fila('17% 51% 32%',etiqueta(cargo),
    `<div class="celda-nombre"><span class="nombre">${esc(acta.titulares[i])}</span><span aria-hidden="true">${esc(acta.titulares[i])}</span><span aria-hidden="true">${esc(acta.suplentes[i])}</span></div>`,
    '<div class="asistencia">'+['Titular','Suplente'].map((tipo,k)=>{
      const persona = (k ? acta.suplentes : acta.titulares)[i];
      return `<label>${tipo}: <input type="radio" name="asistencia-${i}" data-miembro="${i}" value="${esc(persona)}" ${!persona?'disabled':''} ${!k && persona?'checked':''}></label>`;
    }).join('')+'</div>')).join('') : fila('17% 51% 32%',etiqueta('OFICIAL DE COMPRAS'),'<span class="oficial">'+esc(acta.titulares[0])+'</span>',etiqueta(esc(acta.dependencia)));
  const firma = (i,cargo) => `<div class="firma"><small id="firma-${i}">${esc(acta.titulares[i])}</small><b>NOMBRE Y FIRMA DEL ${cargo}</b></div>`;
  const firmas = comite ? firma(0,'PRESIDENTE')+fila('1fr 1fr',firma(1,'PRIMER MIEMBRO'),firma(2,'SEGUNDO MIEMBRO')) : firma(0,'OFICIAL DE COMPRAS');
  const votos = fila('1fr 1fr 1.5fr',...['Unanimidad','Mayoría','Fundamento del voto discrepante'].map(t=>'<label class="azul votos">'+t+' <input type="radio" name="voto"'+(t==='Unanimidad'?' checked':'')+'></label>'));
  const cabecera = titulo => `<header><small>${esc(panel.iniciales)}</small><h1>${titulo}</h1><p>${esc(expediente.tipo_procedimiento)} N° ${esc(codigo.startsWith(abreviatura+'-')?codigo.slice(abreviatura.length+1):codigo)}</p></header>`;
  const hojas = noObjecion && hojasNoObjecion({fechaSolicitud:datos.fecha_solicitud,seccion,fila,etiqueta,valor,esc,fecha,expediente,acta,informe,rol,comite,miembros,firmas});
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${encabezado}</title><style>
  *{box-sizing:border-box}body{margin:0;background:#dae3eb;color:black;font:8pt Arial,sans-serif}
  .papel{width:210mm;min-height:297mm;margin:8px auto;background:white;padding:9mm 13mm 10mm 12mm;position:relative}
  article{border:1px solid}header{background:#61c9ed;text-align:center;position:relative;padding:1mm 0;font-weight:bold}
  h1{font-size:13pt;margin:0 5%}header p{font-size:12pt;margin:3mm 4% 2mm}header small{position:absolute;top:2mm;right:1mm;font-size:6pt}
  section,.fila{display:grid}section{grid-template-columns:5.6% 1fr;border-top:1px solid}section>div,.fila>*{min-width:0}
  aside,.azul,h2,.firma b,.asistencia label:first-child,.papel:not(.pliego) .fila:has(.asistencia label:first-child input:checked)>.celda-nombre{background:#cbecf9}aside{text-align:center;font-weight:bold;padding-top:1mm;border-right:1px solid}
  .fila+.fila,h2+div,.texto+.fila,.firma+.fila{border-top:1px solid}.fila>*{padding:1mm .7mm;overflow-wrap:anywhere}.fila>*+*{border-left:1px solid}
  h2{margin:0;padding:.7mm;font-size:8pt}.valor,.oficial{text-align:center;align-content:center}.oficial{background:#fff0c0}
  .texto{padding:1mm;text-align:justify;min-height:8mm}.den{min-height:18mm}.datos{display:grid;grid-template-columns:42.5% 1fr}.datos>div{border-left:1px solid}.datos>b{padding:1mm}
  .celda-nombre{display:grid;align-items:center;line-height:10pt;min-height:calc(20pt + 2mm)}
  .celda-nombre>span{grid-area:1/1}.celda-nombre>[aria-hidden]{visibility:hidden}
  .asistencia{display:grid;grid-template-rows:1fr 1fr;align-items:stretch;padding:0}.asistencia label{align-content:center;text-align:right;padding-right:10%;font-size:7pt}.asistencia label+label{border-top:1px solid}
  input{margin:0;vertical-align:middle;width:10px;height:10px}.votos{align-items:stretch;text-align:center}
  .firma{height:31mm;display:flex;flex-direction:column;justify-content:flex-end;text-align:center;padding:0}.firma small{font-size:6pt}.firma b{border-top:1px solid;font-size:8pt}
  .pliego .fila>.celda-nombre,.pliego .oficial,.pliego .firma{background:white}.pliego header{background:#93dbf3}.pliego header p{background:#cbecf9;margin:0;padding:2mm}.pliego h1{font-size:12pt}.pliego .den{min-height:14mm}.pliego .firma{height:23mm}.pliego .observacion{min-height:5mm;white-space:pre-wrap;padding:1mm}.pliego section{break-inside:avoid}.pliego [contenteditable]:focus{outline:1px solid #4780a3}
  .no-objecion{font-size:9pt}.no-objecion h2{font-size:9pt}.no-objecion header p{margin-top:2mm}.no-objecion .datos{grid-template-columns:34% 1fr}.no-objecion:not(.respuesta) .datos{grid-template-columns:20% 1fr}.no-objecion .texto{padding:2mm;line-height:1.25}.no-objecion .den{min-height:19mm;align-content:center}.no-objecion .firma{height:22mm}.respuesta .firma{height:36mm}.respuesta .den{min-height:30mm}.respuesta .fila>*{padding:3mm 1mm}.no-objecion+.no-objecion{break-before:page}
  footer{position:absolute;bottom:3mm;left:0;width:100%;text-align:center}@page{size:A4 portrait;margin:0}
  @media print{*{print-color-adjust:exact}body{background:white}.papel{margin:0;min-height:296mm}.asistencia input:disabled{visibility:hidden}}
  </style></head><body><main class="papel ${noObjecion?'pliego no-objecion':pliego?'pliego':''}"><article>${cabecera(encabezado)}
  ${noObjecion ? hojas.primera : pliego ? seccionesPliego({seccion,fila,etiqueta,valor,campo,esc,fecha,expediente,acta,informe,rol,miembros,votos,firmas}) : `
  ${seccion(1,campo('NÚMERO DE ACTA',informe))}
  ${seccion(2,campo('FECHA',fecha(datos.conformidad)))}
  ${seccion(3,'<h2>SOBRE LA INFORMACIÓN GENERAL</h2><div class="texto">Se reunieron los evaluadores para dar la conformidad a las bases, encargado de la preparación, conducción y realización del procedimiento de selección:</div>'+fila('27.8% 1fr',etiqueta('DENOMINACIÓN DE LA CONVOCATORIA'),'<span class="den">'+esc(expediente.denominacion)+'</span>'))}
  ${seccion(4,fila('27.8% 25% 15.5% 15.5% 1fr',etiqueta('DATOS DE LA CERTIFICACIÓN PRESUPUESTAL'),etiqueta('Cuantía'),valor(expediente.cuantia==null?'':moneda.format(expediente.cuantia)),etiqueta('Número de la CCP SIAF'),valor(acta.ccp)))}
  ${seccion(5,'<div class="datos">'+etiqueta('DATOS DE LA APROBACIÓN DEL EXPEDIENTE DE CONTRATACIÓN')+'<div>'+fila('44% 1fr',etiqueta('Documento:'),valor('ANEXO N° 02'))+fila('44% 1fr',etiqueta('Fecha'),valor(fecha(datos.anexo)))+'</div></div>')}
  ${seccion(6,'<div class="datos">'+etiqueta('REQUERIMIENTO')+'<div>'+[['Fecha recepción',fecha(expediente.fecha_recepcion)],['Modalidad de pago',acta.pagos],['Plazo de prestación',expediente.plazo_entrega],['PAC',expediente.nro_ref_pac]].map(([t,v])=>fila('44% 1fr',etiqueta(t),valor(v))).join('')+'</div></div>')}
  ${seccion(7,fila('27.8% 15% 10% 15% 16% 1fr',etiqueta('DATOS REFERIDOS A LA DESIGNACIÓN DE EVALUADORES'),valor(rol.toUpperCase()),etiqueta('Nro. documento'),valor(acta.designacion),etiqueta('Fecha de emisión'),valor(fecha(acta.fecha_designacion))))}
  ${seccion(8,'<h2>SOBRE EL QUÓRUM Y LOS MIEMBROS PARTICIPANTES DE LA SESIÓN</h2><div class="texto">El quórum necesario que exige la normativa de contrataciones del Estado se logró con la presencia de los siguientes miembros:</div>'+miembros)}
  ${seccion(9,'<h2>SOBRE EL ACUERDO DE LOS EVALUADORES DE LAS BASES</h2><div class="texto">Los evaluadores o DEC según corresponda que después de haber elaborado las bases y que éste fue revisado por cada uno de los presentes, dan conformidad a las bases realizando la visación correspondiente, por lo que, en total libertad y conocimiento, se acuerda la elaboración de las bases y con ello, poder convocar el procedimiento de selección. El acuerdo adoptado fue por:</div>'+votos)}
  ${seccion(10,'<h2>BASE LEGAL</h2><div class="texto">Artículo 63. Requisitos para convocar un procedimiento de selección 63.1. Para convocar un procedimiento de selección se debe contar con el expediente de contratación aprobado y las bases del procedimiento de selección elaboradas por los evaluadores o la DEC, según corresponda.</div>')}
  ${seccion(comite?11:12,firmas)}`}</article><footer>1 de ${noObjecion?2:1}</footer></main>
  ${noObjecion ? `<main class="papel pliego no-objecion respuesta"><article>${cabecera("EMISIÓN DE LA NO OBJECIÓN A LAS MODIFICACIONES SEGÚN OBSERVACIONES")}${hojas.segunda}</article><footer>2 de 2</footer></main>` : ""}
  <script>document.addEventListener('change',event=>{const input=event.target;if(!input.hasAttribute('data-miembro'))return;input.closest('.fila').querySelector('.nombre').textContent=input.value;document.getElementById('firma-'+input.dataset.miembro).textContent=input.value;});</script></body></html>`;
  return {titulo:(noObjecion?'No objeción':pliego?'Pliego absolutorio':'Conformidad de bases')+' · '+rol, html, informe};
}
