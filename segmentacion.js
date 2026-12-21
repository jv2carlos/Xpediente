(() => {
 const $=id=>document.getElementById(id), token=sessionStorage.getItem('xped-perfil'), db=conectarSupabase();
 const campos=['denominacion','objeto','tipo_procedimiento','cuantia','porcentaje','tipo_cuantia','nivel_riesgo','matriz_segmentacion','desierto','promedio_postores','disponibilidad','tipo_interaccion'];
 const form=$('editor'), moneda=new Intl.NumberFormat('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2});
 let registros=[], visible=[], elegido=null, modo='', ocupado=false;
 let catalogos;
 const ventana = window.frameElement?.closest('#acceso-modal');
 if (ventana) {
   document.body.classList.add('en-ventana');
   const ajustar = () => {
     const escala = Math.max(0.75, Math.min(1, innerWidth / 1516, innerHeight / 666));
     document.body.style.setProperty('--escala', escala);
   };
   ajustar();
   window.addEventListener('resize', ajustar);
   document.querySelector('header a[href="./index.html"]').onclick = evento => {
     evento.preventDefault();
     ventana.close();
   };
 }
 const normal=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const clase=v=>({'rutinario':'rutinario','operacional':'operacional','critico':'critico','estrategico':'estrategico'})[normal(v)] || '';
 const interacciones = {
   Rutinario: 'Indagación Básica al Mercado',
   Operacional: 'Indagación Avanzada al Mercado',
   Crítico: 'Consulta Básica al Mercado',
   Estratégico: 'Consulta Avanzada al Mercado'
 };
 const {cuantia, denominacion} = form.elements;
 const sinSeparadores = valor => String(valor ?? '').replaceAll(',', '').trim();
 const centimos = valor => Math.round(Number(sinSeparadores(valor)) * 100);
 function validarCuantia() {
   const valida = /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{0,2})?$/.test(cuantia.value.trim());
   cuantia.setCustomValidity(valida ? '' : 'Ingrese la cuantía, por ejemplo 66,000.00.');
   return valida;
 }
 function mayusculas(campo) {
   const {selectionStart, selectionEnd} = campo;
   campo.value = campo.value.toLocaleUpperCase('es-PE');
   campo.setSelectionRange(selectionStart, selectionEnd);
 }
 denominacion.oninput = () => {
   mayusculas(denominacion);
   denominacion.setCustomValidity(denominacion.value.trim() ? '' : 'Ingrese la denominación.');
 };
 cuantia.onfocus = () => {
   cuantia.value = sinSeparadores(cuantia.value);
   cuantia.select();
 };
 cuantia.onblur = () => {
   if (validarCuantia()) cuantia.value = moneda.format(sinSeparadores(cuantia.value));
 };
 function exigirCuantia(evento) {
   if (!modo || validarCuantia()) return;
   evento.preventDefault();
   cuantia.focus();
   cuantia.reportValidity();
 }
 for (const campo of form.querySelectorAll('.datos-celestes select')) {
   campo.onpointerdown = exigirCuantia;
   campo.onmousedown = exigirCuantia;
   campo.onkeydown = evento => {
     if (evento.key !== 'Tab' && evento.key !== 'Escape') exigirCuantia(evento);
   };
 }
 let totalCentimos = 0;
 function calcular(datos, total) {
   const importe = centimos(datos.cuantia);
   const alta = importe * 10 > total;
   const cuantia = {
     porcentaje: total ? importe * 100 / total : 0,
     tipo_cuantia: alta ? 'Alta Cuantía' : 'Baja Cuantía'
   };
   const respuestas = [datos.desierto, datos.promedio_postores, datos.disponibilidad]
     .map(respuesta => normal(respuesta).trim());
   if (respuestas.includes('')) {
     return {...cuantia, nivel_riesgo: '', matriz_segmentacion: '', tipo_interaccion: ''};
   }
   const bajo = respuestas.every(respuesta => respuesta === 'no');
   const matriz = bajo ? (alta ? 'Operacional' : 'Rutinario') : (alta ? 'Estratégico' : 'Crítico');
   return {
     ...cuantia,
     nivel_riesgo: bajo ? 'Bajo Riesgo' : 'Alto Riesgo',
     matriz_segmentacion: matriz,
     tipo_interaccion: interacciones[matriz]
   };
 }
 function pintarResultado(matriz) {
   const color = clase(matriz);
   form.elements.matriz_segmentacion.className = color;
   form.elements.tipo_interaccion.className = color;
 }
 function limpiarValidacion() {
   cuantia.setCustomValidity('');
   denominacion.setCustomValidity('');
 }
 form.addEventListener('reset', () => {
   limpiarValidacion();
   pintarResultado('');
 });
 function mostrarTotales(total) {
   $('total').textContent = moneda.format(total / 100);
   $('umbral').textContent = moneda.format(total / 1000);
 }
 function recalcularFicha() {
   const base = totalCentimos - centimos(elegido?.cuantia);
   if (!validarCuantia()) {
     mostrarTotales(base);
     for (const campo of form.querySelectorAll('.datos-adicionales [readonly]')) campo.value = '';
     pintarResultado('');
     return;
   }
   const datos = Object.fromEntries(campos.map(c => [c, form.elements[c].value]));
   const total = base + centimos(datos.cuantia);
   mostrarTotales(total);
   const resultado = calcular(datos, total);
   for (const [nombre, valor] of Object.entries(resultado)) form.elements[nombre].value = valor;
   form.elements.porcentaje.value = Math.round(resultado.porcentaje) + '%';
   pintarResultado(resultado.matriz_segmentacion);
   return resultado;
 }
 form.elements.cuantia.oninput = recalcularFicha;
 for (const campo of form.querySelectorAll('.datos-celestes select')) campo.onchange = recalcularFicha;
 function pintar() {
   const filtro=normal($('buscar').value);
   visible=registros.filter(r=>normal(r.denominacion).includes(filtro));
   if (modo) recalcularFicha();
   else mostrarTotales(totalCentimos);
   const cuerpo=$('grid').tBodies[0]; cuerpo.replaceChildren();
   for(const [i,r] of visible.entries()) {
     const fila=cuerpo.insertRow(); fila.classList.toggle('seleccionada',elegido?.id===r.id);
     const valores=[i+1,...campos.map(c=>{
       if (c === 'cuantia' && r.cuantia != null) return moneda.format(r.cuantia);
       if (c === 'porcentaje') return Math.round(r.porcentaje) + '%';
       return r[c];
     })];
     for(const [j,v] of valores.entries()) {
       const celda=fila.insertCell(); const texto=document.createElement('span'); texto.textContent=v??''; celda.append(texto); celda.title=String(v??'');
       if((j>=1 && j<=4) || (j>=9 && j<=11)) celda.classList.add('dato');
       if(j===0) celda.classList.add('numero');
       if(j===1) celda.classList.add('denominacion');
       if ((j===8 || j===12) && r.matriz_segmentacion) celda.classList.add(clase(r.matriz_segmentacion));
     }
     fila.tabIndex=0; fila.onclick=()=>seleccionar(r); fila.onkeydown=e=>{if(e.key==='Enter') seleccionar(r);};
   }
   $('nuevo').textContent = modo === 'editar' ? 'Cancelar' : 'Nuevo';
   $('nuevo').disabled = ocupado || modo === 'agregar';
   $('editar').textContent = modo === 'agregar' ? 'Cancelar' : 'Edita';
   $('editar').disabled = ocupado || modo === 'editar' || (!modo && !elegido);
   $('eliminar').disabled = ocupado || !!modo || !elegido;
   $('guardar').disabled=ocupado || !modo;
   $('imprimir').disabled = !puedeImprimir();
   $('imprimir').title = puedeImprimir() ? 'Vista previa de segmentación' : 'Seleccione un registro guardado con tipo de interacción calculado.';
   $('adjuntar').disabled = $('formato').disabled = ocupado || !!modo || !catalogos;
   for (const control of form.querySelectorAll('.datos-principales :is(input, textarea, select), .datos-celestes')) control.disabled=ocupado || !modo;
 }
 function seleccionar(r) {
   if(modo || ocupado) return;
   elegido=r;
   limpiarValidacion();
   form.querySelectorAll('option[data-anterior]').forEach(opcion => opcion.remove());
   for(const c of campos) {
     const campo=form.elements[c], valor=r?.[c] ?? '';
     if(campo.tagName==='SELECT' && valor && ![...campo.options].some(o=>o.value===String(valor))) {
       const anterior = new Option(valor,valor);
       anterior.dataset.anterior = '';
       campo.add(anterior);
     }
     campo.value=valor;
   }
   if (cuantia.value) cuantia.value = moneda.format(cuantia.value);
   if (r) recalcularFicha();
   else pintarResultado('');
   pintar();
 }
 async function operar(accion='listar',datos={}) {
   if(ocupado) return;
   let creado;
   ocupado=true;pintar();
   try {
     const {data,error} = accion === 'importar'
       ? await db.rpc('importar_segmentacion',{token,filas:datos})
       : await db.rpc('gestion_segmentacion',{token,accion,registro:elegido?.id??null,version_leida:elegido?.version??null,datos});
     if(error) throw error;
     catalogos = {objetos:data.objetos || [], tipos:data.tipos || []};
     for (const [nombre, lista] of [['objeto',data.objetos], ['tipo_procedimiento',data.tipos]]) {
       const opciones = [...new Set((lista ?? []).filter(Boolean))];
       form.elements[nombre].replaceChildren(new Option('', ''), ...opciones.map(valor => new Option(valor, valor)));
     }
     totalCentimos = data.registros.reduce((s,r) => s + centimos(r.cuantia), 0);
     registros = data.registros.map(r => ({...r, ...calcular(r, totalCentimos)}));
     $('entidad').textContent='RUC '+data.ruc;
     modo=''; elegido=null; form.reset();
     if (data.id_creado != null) creado = registros.find(r => r.id === data.id_creado);
     if (accion === 'importar') {
       $('mensaje').textContent = 'Registros importados: ' + data.importados + '. Duplicados omitidos: ' + (datos.length - data.importados) + '.';
     } else if(accion!=='listar') $('mensaje').textContent='Operación guardada.';
   } catch(e) { $('mensaje').textContent='No se pudo completar la operación. Verifica la sesión o recarga los datos.'; }
   finally {ocupado=false;}
   if (!creado) return pintar();
   if (!normal(creado.denominacion).includes(normal($('buscar').value))) $('buscar').value = '';
   seleccionar(creado);
   const fila = $('grid').querySelector('tbody tr.seleccionada');
   fila.focus({preventScroll:true});
   fila.scrollIntoView({block:'center', inline:'nearest'});
 }
 $('buscar').oninput = () => {
   mayusculas($('buscar'));
   pintar();
 };
 function cancelar() {
   modo = '';
   seleccionar(elegido);
 }
 $('nuevo').onclick=()=>{
   if (modo === 'editar') return cancelar();
   form.querySelectorAll('option[data-anterior]').forEach(opcion => opcion.remove());
   modo='agregar';elegido=null;form.reset();pintar();form.elements.denominacion.focus();
 };
 $('editar').onclick=()=>{
   if (modo === 'agregar') return cancelar();
   if (!elegido) return;
   modo='editar';pintar();denominacion.focus();
 };
 form.onsubmit=async e=>{
   e.preventDefault();
   if (!modo || ocupado) return;
   const resultado = recalcularFicha();
   if (!form.reportValidity() || !resultado) return;
   if(!await preguntarRegistro('¿Está seguro de guardar la segmentación?')) return;
   const datos=Object.fromEntries(campos.map(c=>[c,form.elements[c].value.trim() || null]));
   datos.cuantia = sinSeparadores(cuantia.value);
   datos.denominacion = denominacion.value.trim().toLocaleUpperCase('es-PE');
   datos.porcentaje = resultado.porcentaje.toFixed(4);
   await operar(modo,datos);
 };
 $('eliminar').onclick=async()=>{
   if(elegido && await confirmarEliminacion(elegido.denominacion)) await operar('eliminar');
 };
 function puedeImprimir() {
   return !ocupado && !modo && !!elegido?.tipo_interaccion && visible.includes(elegido);
 }
 $('imprimir').onclick=()=>{
   if (puedeImprimir()) mostrarInformeSegmentacion(elegido, totalCentimos, centimos(elegido.cuantia), moneda);
 };
 configurarExcelSegmentacion(() => catalogos, filas => operar('importar', filas));
 if(!token || !db) {
   $('acceso-segmentacion').hidden=false;
   $('nuevo').disabled=$('editar').disabled=$('eliminar').disabled=$('guardar').disabled=true;
   $('mensaje').textContent='Inicia sesión para consultar y editar los registros de tu entidad.';
   return;
 }
 void operar();
})();
