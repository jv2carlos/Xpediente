function mostrarImpresionCtz(exp,ctz,perfil,procesos=false){
 const {escapar:h,hoy}=DisenoDocumentos;
 const fecha=iso=>{
   if(!iso)return '';
   const texto=new Date(iso.slice(0,10)+'T12:00:00Z').toLocaleDateString('es-PE',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'America/Lima'});
   return h(texto[0].toUpperCase()+texto.slice(1).replace(',',''));
 };
 const entidad=h(perfil.nombreEntidad||perfil.entidad);
 const destinatario=entidad+(perfil.nombreEntidad&&perfil.entidad?' ('+h(perfil.entidad)+')':'');
 const numero=h(ctz.ctz||exp.ctz),denom=h(exp.denominacion),objeto=h(exp.objeto);
 const anio=h((ctz.fecha_ctz||ctz.publicacion||hoy()).slice(0,4));
 const bien=['BIEN','BIENES'].includes(exp.objeto);
 const requisitos=bien?'las Especificaciones Técnicas':exp.objeto==='OBRA'?'el Expediente Técnico':'los Términos de Referencia';
 const lugar='_________, ______ de __________________ del '+anio;
 const saludo=`<div><b>Señores:<br>${destinatario}</b><br>Unidad de Abastecimiento / Dirección de Administración<br><b>Presente. -</b></div>`;
 const firma='<div class="firma-ctz">Firma del Suscrito o Representante Legal<br>DNI: _________________</div>';
 const vista=document.createElement('section');
 vista.id='vista-ctz';
 vista.innerHTML=`<nav><button class="azul">Imprimir / Guardar PDF</button><button class="rojo">Volver a Cotizaciones</button></nav>
 <article class="mercado">
 <h2>${procesos?'INTERACCIÓN CON EL MERCADO PARA OBTENCIÓN DE LA CUANTÍA':'INTERACCIÓN CON EL MERCADO'}<br>DE ${objeto}</h2>
 <h3>SEGÚN EXPEDIENTE Nº ${h(exp.expediente)}</h3>
 <h4>DENOMINACIÓN: ${denom}</h4>
 <table><tbody>
 <tr><th>Fecha de Publicación:</th><td>${fecha(ctz.publicacion)}</td></tr>
 <tr><th>Fecha de Finalización:</th><td>${fecha(ctz.fin)}</td></tr>
 <tr><th>Hora de Finalización, formato de 24 horas:</th><td>${h(ctz.hora?.slice(0,5))} horas</td></tr>
 </tbody></table>
 <p>El calendario puede ser modificado de acuerdo a la complejidad de <u><b>${requisitos}</b></u> a petición de los proveedores o por oficio de parte de la entidad.</p>
 <p>La cotización debe ser presentada a los siguientes correos electrónicos:</p>
 <div class="correo-ctz">${ctz.correos.map(h).join('<br>')}</div>
 <p>La cotización debe estar firmada y foliada en cada una de las hojas que la conforman. El postor deberá presentar lo siguiente:</p>
 <ol>
 <li>Propuesta económica, incluye los tributos, seguros, transporte, inspecciones, pruebas y de ser el caso los costos laborales conforme a la legislación vigente, así como cualquier otro concepto que le sea aplicable y que pueda tener incidencia sobre el costo del servicio a contratar.</li>
 <li>Propuesta técnica, adjuntar ficha técnica en caso de bien indicando marca y procedencia según corresponda e indicar los datos más relevantes del bien o equipo ofertado.</li>
 <li>La vigencia de la cotización debe ser de 15 días calendarios como mínimo.</li>
 ${procesos?'<li>Adjuntar el Formato A.</li><li>Adjuntar la Solicitud de Información del Proveedor.</li>':'<li>Adjuntar los Formatos A, B y C (según corresponda).</li>'}
 <li>Incluir la cuenta de código interbancario (CCI).</li>
 <li>Copia DNI.</li><li>Copia Ficha RUC.</li><li>Copia RNP.</li>
 </ol>
 <div class="informes">Informes al N°: <b>${ctz.telefonos.map(h).join(' • ')}</b><p><b>Nombres:</b> ${ctz.contacto.map(h).join(' • ')}</p></div>
 <div class="lugar-ctz">${lugar}</div>
 </article>`;
 document.body.append(vista);
 document.body.classList.add('viendo-ctz');
 const solicitud=`<div class="siga"><span>Expediente Nº: ${h(exp.expediente)}</span>Sistema Integrado de Gestión Administrativa<br>Módulo de Logística<br>Versión 26.01.00.01</div>
 <h3>SOLICITUD DE COTIZACIÓN N° ${numero}</h3>
 UNIDAD EJECUTORA: <b>${entidad}</b>
 <div class="datos-ctz"><span>Razón Social:</span><span>Fecha:　　　　 /　　 /</span>
 <span>Dirección:</span><span>R.U.C:</span><span>Teléfono:</span><span>Fax:</span><span>Email:</span><span>Moneda: S/.</span></div>
 <p><b>DENOMINACIÓN:</b> ${denom}</p>
 <table><colgroup>${[7,33,12,12,12,11,13].map(n=>'<col style="width:'+n+'%">').join('')}</colgroup>
 <thead><tr><th>ÍTEM</th><th>DESCRIPCIÓN</th><th>UNIDAD DE MEDIDA</th><th>CANTIDAD</th><th>MARCA</th><th>PRECIO UNITARIO</th><th>PRECIO TOTAL</th></tr></thead>
 <tbody></tbody><tfoot><tr><th colspan="6">TOTAL　 S/</th><td></td></tr></tfoot></table>
 <p>Las cotizaciones a valores referenciales deben estar dirigidas a: <b>${entidad}</b></p>
 <div class="condiciones-ctz"><div><b>Condiciones de Compra</b><br>- Garantía: _________ meses<br>- Plazo de Entrega/ Prestación/ Ejecución:<br>____________________ días calendarios<br>- Tipo de Moneda: S/</div>
 <div><b>Requerimientos Técnicos:</b><br>- Validez de la cotización: __________________<br><b>NOTA:</b> Presentar Ficha técnica de cada ítem indicando marca en caso de Bienes.</div></div>
 <p>Atentamente:</p>`;
 function hojaSolicitud(){
   const hoja=document.createElement('article');
   hoja.className='solicitud-ctz';
   hoja.innerHTML=solicitud;
   vista.append(hoja);
   return hoja;
 }
 function fila(hoja,datos){
   const tr=hoja.querySelector('tbody').insertRow();
   for(const valor of datos)tr.insertCell().textContent=valor??'';
   return tr;
 }
 let hoja=hojaSolicitud();
 const llena=()=>hoja.querySelector('p:last-child').getBoundingClientRect().bottom-hoja.getBoundingClientRect().top>268*96/25.4;
 for(const it of ctz.items||[]){
   const tr=fila(hoja,[it.item,it.descripcion,it.unidad,it.cantidad,'','','']);
   if(tr.sectionRowIndex>0&&(tr.sectionRowIndex>=18||llena())){
     tr.remove();
     hoja.querySelector('tfoot').remove();
     hoja=hojaSolicitud();
     hoja.querySelector('tbody').append(tr);
   }
 }
 const filas=hoja.querySelector('tbody').rows;
 while(filas.length<18){
   const tr=fila(hoja,[ctz.items?.length?'':filas.length+1,'','','','','','']);
   if(llena()){tr.remove();break;}
 }
 const casillas=n=>'<div class="casillas c'+n+'">'+Array.from({length:n},(_,i)=>'<span>'+(n===20?i+1:'')+'</span>').join('')+'</div>';

 vista.insertAdjacentHTML('beforeend',`
 <article class="formato-a">
 <h3>FORMATO A</h3><h3>DECLARACIÓN JURADA DEL PROVEEDOR</h3>
 ${saludo}
 <p>Por medio de la presente, yo ____________________________________________________ (Denominación o razón social), suscrito y/o Representante Legal, identificado con <b>DNI</b> N° ________________ y <b>RUC</b> N° ________________________, DECLARO BAJO JURAMENTO lo siguiente:</p>
 <ol>
 <li>Autorizo expresamente a ser notificado al correo electrónico ____________________________________ de ser ganador de la buena pro. Asimismo autorizo expresamente el envío por este medio de toda notificación durante la ejecución contractual y me comprometo a revisar diariamente el mismo.</li>
 <li>No tengo impedimento para contratar con el Estado, de conformidad a la Ley General de Contrataciones Públicas.</li>
 <li>Conozco, acepto y me someto a las condiciones y reglas de la presente contratación.</li>
 <li>Haber revisado ${requisitos}, y cumplo con cada uno de los requisitos solicitados.</li>
 <li>Soy responsable de la veracidad de los documentos e información que presento en la presente contratación.</li>
 <li>No he incurrido y me obligo a no incurrir en actos de corrupción, así como a respetar el principio de integridad.</li>
 <li>De ser seleccionado para la contratación, me comprometo a mantener mi oferta hasta el pago.</li>
 <li>Conozco y me someto a las sanciones contenidas en la Ley General de Contrataciones Públicas y su Reglamento, así como las disposiciones aplicables en la Ley N° 27444, del Procedimiento Administrativo General.</li>
 <li>En caso de incumplimiento injustificado, acepto la aplicación de la penalidad por mora establecida en el artículo 120 del Reglamento de la Ley General de Contrataciones Públicas N° 32069, asimismo, me someto a lo dispuesto en dicho cuerpo normativo.</li>
 <li>No soy propietario, socio, Representante Legal, Gerente General o cualquier vínculo de otra empresa que cotiza por el mismo objeto de las Especificaciones Técnicas o Términos de Referencia a los que me presento.</li>
 </ol>
 <p>La dirección de mi representada es la siguiente: ______________________________________________________</p>
 En señal de conformidad firmo el presente documento.
 <p style="margin-top:10mm">${lugar}.</p>
 <div class="firmantes">${firma}<b>HUELLA DIGITAL</b></div>
 </article>
 `);
 if(procesos)vista.insertAdjacentHTML('beforeend',solicitudInformacionCtz(denom));
 else vista.insertAdjacentHTML('beforeend',`<article class="formato-b">
 <h3>FORMATO B</h3><h3>CARTA DE AUTORIZACIÓN PARA EL PAGO CON ABONO EN CUENTA INTERBANCARIA</h3>
 ${saludo}
 <p><b>Asunto: Autorización para el pago con abono en cuenta</b></p>
 <p>Por medio de la presente, comunico a usted que el número de <b>CÓDIGO DE CUENTA INTERBANCARIO (CCI)</b> el cual consta de veinte números es:</p>
 ${casillas(20)}
 <b>PROVEEDOR:</b><div class="recuadro"></div><i>(Indicar el nombre o razón social del proveedor titular de la cuenta)</i>
 <p><b>RUC N°:</b></p>${casillas(11)}
 <p>Agradeciéndole se sirva disponer lo conveniente de manera que los pagos a nombre de mi representada sean abonados en la cuenta que corresponde al indicado CCI en la entidad bancaria y/o financiera:</p>
 <div class="recuadro"></div><i>(Indicar el nombre de la entidad bancaria y/o financiera)</i>
 <p>Asimismo, dejo constancia que el comprobante de pago a ser emitido por el suscrito (o mi representada), una vez cumplida o atendida la correspondiente Orden de Compra y/o Servicio y/o las prestaciones de bienes y/o servicios materia del contrato, quedará cancelada para todos sus efectos mediante la sola acreditación del importe correspondiente de la referida contratación a favor de la cuenta en la entidad bancaria y/o financiera a que se refiere el primer párrafo de la presente.</p>
 <p>Atentamente,</p>
 ${firma}
 <b>NOTA: EL CCI DEBE ESTAR VINCULADO ÚNICAMENTE CON EL RUC DEL PROVEEDOR.</b>
 </article>
 <article class="formato-c">
 <h3>FORMATO C</h3><h3>DECLARACIÓN JURADA DE CUENTA DE DETRACCIONES</h3>
 ${saludo}
 <p><b>Objeto: ${bien?'BIENES':objeto}</b></p>
 <p>Yo, ____________________________________________, identificado(a) con <b>DNI</b> N° ______________, en calidad de <b>[Persona Natural / Representante Legal / Gerente General]:</b> __________________________ de la empresa <b>[Razón Social o Nombre Comercial]:</b> ___________________________________, con <b>RUC</b> N° __________________ y domicilio fiscal en: _________________________________________________, <b>DECLARO BAJO JURAMENTO</b> lo siguiente:</p>
 <ol>
 <li>Que, de conformidad con el Sistema de Pago de Obligaciones Tributarias con el Gobierno Central (SPOT) establecido mediante <b>Decreto Legislativo N° 940</b> y sus normas modificatorias y complementarias, la prestación objeto de la referencia se encuentra sujeta al sistema de detracciones.</li>
 <li>Que, para efectos de que la <b>${destinatario}</b> proceda con el depósito de la detracción correspondiente, mi representada mantiene activa y habilitada la siguiente cuenta corriente en el <b>Banco de la Nación:</b></li>
 </ol>
 <table><thead><tr><th>Dato</th><th>Información</th></tr></thead><tbody>
 <tr><th>Banco</th><td>BANCO DE LA NACIÓN</td></tr>
 <tr><th>N° de Cuenta de Detracciones (Soles)</th><td></td></tr>
 <tr><th>Titular de la Cuenta: Razón Social</th><td></td></tr>
 <tr><th>N° de RUC</th><td></td></tr>
 <tr><th>Código de Bien o Servicio (SUNAT)<small>[Ejemplo: 022 - Otros servicios empresariales / 027 - Transporte de carga, etc.]</small></th><td></td></tr>
 <tr><th>Porcentaje de Detracción (%)<small>[Ejemplo: 12% / 10% / 4%, según anexo SUNAT]</small></th><td></td></tr>
 </tbody></table>
 <ol start="3"><li>Que la información consignada en la presente declaración jurada es verdadera, exacta y actualizada, asumiendo total responsabilidad administrativa, civil y penal en caso de falsedad o inexactitud de los datos proporcionados, así como cualquier perjuicio o demora que pudiera generarse en el trámite de pago por errores en el número de cuenta indicado.</li></ol>
 <p>Me afirmo y ratifico en lo declarado, en señal de lo cual firmo el presente documento en la ciudad de: _________, a los __________ días del mes de ______________ del año <b>${anio}</b>.</p>
 <div class="firma-ctz"><b>Firma y Sello</b><small>Nombres y Apellidos: ______________________<br>DNI N°: __________________</small></div>
 <small><b>Nota:</b> En caso de que el servicio o bien no esté sujeto a detracción (o el monto no supere los S/ 700.00 / S/ 400.00 en transporte de carga), no corresponde presentar este formato. Para consultar si el bien, servicio u obra está sujeto al Sistema de Detracciones (SPOT) y verificar su porcentaje aplicable, puede revisar los apéndices oficiales en la página web de la SUNAT: <u>https://orientacion.sunat.gob.pe/apendices-del-sistema-de-detracciones</u>.</small>
 </article>`);
 const [imprimir,volver]=vista.querySelectorAll('nav button');
 imprimir.onclick=()=>window.print();
 volver.onclick=()=>{
   vista.remove();
   document.body.classList.remove('viendo-ctz');
   document.getElementById('imprimir').focus();
 };
 vista.onkeydown=e=>{if(e.key==='Escape')volver.click();};
 window.scrollTo(0,0);
 imprimir.focus();
}

function solicitudInformacionCtz(denominacionHtml){
 const titulo=texto=>`<tr><th colspan="12">${texto}</th></tr>`;
 const campo=(nombre,valor='')=>`<tr><td colspan="4">${nombre}</td><td colspan="8">${valor}</td></tr>`;
 const pregunta=texto=>`<tr><td colspan="6">${texto}</td><td colspan="2">SÍ</td><td>(　)</td><td colspan="2">NO</td><td>(　)</td></tr>`;
 const lineas=(texto,n)=>`<tr><td colspan="12" class="lineas">${texto}${'<div></div>'.repeat(n)}</td></tr>`;
 return `<article class="info-ctz"><table><tbody>
 ${titulo('<strong>SOLICITUD DE INFORMACIÓN</strong><br>PARA LA INTERACCIÓN CON EL MERCADO<br>PARA PROCEDIMIENTO DE SELECCIÓN')}
 <tr><th colspan="12" class="rotulo">DENOMINACIÓN DE LA CONTRATACIÓN:</th></tr>
 <tr><td colspan="12" class="denom-info">${denominacionHtml}</td></tr>
 <tr><td colspan="12" class="asunto"><b>ASUNTO:</b><br>Es grato dirigirme a usted, para hacer de su conocimiento que, en atención a la solicitud de interacción con el mercado, luego de haber examinado los documentos proporcionados por la DEC, y conocer todas las condiciones solicitadas, con respecto al objeto de la contratación el (la) suscrito (a) presenta su oferta conforme al siguiente detalle:</td></tr>
 ${titulo('DATOS DEL PROVEEDOR:')}
 ${['Nombre, Denominación o Razón Social','RUC:','Representante Legal:','Domicilio Legal:','Teléfono / Celular:','E-mail:','Persona de Contacto:','Celular:'].map(x=>campo(x)).join('')}
 ${titulo('PARA MARCAR CON ASPA (X)')}
 ${pregunta('Cuenta con inscripción vigente en el Registro Nacional de Proveedores')}
 ${pregunta('La actividad económica a la que se dedica es de acuerdo a la Ficha RUC')}
 ${pregunta('Tiene impedimentos para postular y contratar con el Estado, conforme al artículo 29° y 30° de la Ley 32069.')}
 ${pregunta('MYPE')}
 ${titulo('SOBRE EL REQUERIMIENTO (E.T.) O (T.D.R.)')}
 ${pregunta('Cumple con las características técnicas del bien y/o servicio:')}
 ${lineas('Sugerencias a las características técnicas del bien y/o servicio:',3)}
 ${titulo('REQUISITOS DE CALIFICACIÓN')}
 ${pregunta('Cuenta con experiencia del postor en la especialidad por el monto facturado acumulado según EE.TT. y/o TDR')}
 ${pregunta('CAPACIDAD LEGAL - de corresponder')}
 ${lineas('Sugerencias del proveedor:',2)}
 ${titulo('CONDICIONES DE LA CONTRATACIÓN')}
 ${campo('Plazo de la Garantía Comercial','…………… Meses')}
 ${campo('Plazo de Validez de la Oferta','…………… Días calendarios')}
 ${campo('Compromiso de la Gestión del Riesgo','Respecto a los posibles riesgos identificados, me comprometo a coadyuvar con la mitigación y/o prevenir negativos que puedan afectar el cumplimiento de la finalidad pública.')}
 ${campo('Solución de Controversias','Manifiesto mi conformidad para la solución de controversias se pueda recurrir al mecanismo de Conciliación, de conformidad al numeral 81.3 del art. 81º LGCP, en un Centro de Conciliación de la jurisdicción de la Región Cusco.')}
 ${titulo('ANOTACIÓN ADICIONAL DEL PROVEEDOR')}
 ${lineas('',2)}
 <tr><td colspan="12" class="sello"><b>FIRMA Y SELLO DEL PROVEEDOR</b></td></tr>
 </tbody></table></article>`;
}
