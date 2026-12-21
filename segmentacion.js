(() => {
 const $=id=>document.getElementById(id), token=sessionStorage.getItem('xped-perfil'), db=conectarSupabase();
 const campos=['denominacion','objeto','tipo_procedimiento','cuantia','porcentaje','tipo_cuantia','nivel_riesgo','matriz_segmentacion','desierto','promedio_postores','disponibilidad','tipo_interaccion'];
 const form=$('editor'), moneda=new Intl.NumberFormat('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2});
 let registros=[], visible=[], elegido=null, modo='', ocupado=false;
 const normal=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const clase=v=>({'rutinario':'rutinario','operacional':'operacional','critico':'critico','estrategico':'estrategico'})[normal(v)] || '';
 const interacciones = {
   Rutinario: 'Indagación Básica al Mercado',
   Operacional: 'Indagación Avanzada al Mercado',
   Crítico: 'Consulta Básica al Mercado',
   Estratégico: 'Consulta Avanzada al Mercado'
 };
 const centimos = valor => Math.round(Number(valor || 0) * 100);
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
 form.addEventListener('reset', () => pintarResultado(''));
 function recalcularFicha() {
   const datos = Object.fromEntries(campos.map(c => [c, form.elements[c].value]));
   const total = totalCentimos - centimos(elegido?.cuantia) + centimos(datos.cuantia);
   const resultado = calcular(datos, total);
   for (const [nombre, valor] of Object.entries(resultado)) form.elements[nombre].value = valor;
   form.elements.porcentaje.value = Math.round(resultado.porcentaje) + '%';
   pintarResultado(resultado.matriz_segmentacion);
   return resultado;
 }
 form.elements.cuantia.oninput = recalcularFicha;
 for (const campo of form.querySelectorAll('.datos-celestes select')) campo.onchange = recalcularFicha;
 function pintar() {
   const filtro=normal($('buscar').value), total=totalCentimos / 100;
   visible=registros.filter(r=>normal(r.denominacion).includes(filtro));
   $('total').textContent=moneda.format(total); $('umbral').textContent=moneda.format(total*.1);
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
   $('editar').disabled=$('eliminar').disabled=ocupado || !!modo || !elegido;
   $('guardar').disabled=ocupado || !modo; $('cancelar').hidden=modo !== 'agregar';
   for (const control of form.querySelectorAll('.datos-principales input, .datos-principales textarea')) control.disabled=ocupado || !modo;
   form.querySelector('.datos-celestes').disabled = ocupado || modo !== 'editar';
 }
 function seleccionar(r) {
   if(modo || ocupado) return;
   elegido=r;
   for(const c of campos) {
     const campo=form.elements[c], valor=r?.[c] ?? '';
     if(campo.tagName==='SELECT' && valor && ![...campo.options].some(o=>o.value===String(valor))) campo.add(new Option(valor,valor));
     campo.value=valor;
   }
   if (r) recalcularFicha();
   else pintarResultado('');
   pintar();
 }
 async function operar(accion='listar',datos={}) {
   if(ocupado) return;
   ocupado=true;pintar();
   try {
     const {data,error}=await db.rpc('gestion_segmentacion',{token,accion,registro:elegido?.id??null,version_leida:elegido?.version??null,datos});
     if(error) throw error;
     totalCentimos = data.registros.reduce((s,r) => s + centimos(r.cuantia), 0);
     registros = data.registros.map(r => ({...r, ...calcular(r, totalCentimos)}));
     $('entidad').textContent='RUC '+data.ruc;
     modo=''; elegido=null; form.reset();
     if(accion!=='listar') $('mensaje').textContent='Operación guardada.';
   } catch(e) { $('mensaje').textContent='No se pudo completar la operación. Verifica la sesión o recarga los datos.'; }
   finally {ocupado=false;pintar();}
 }
 $('buscar').oninput=pintar;
 function cancelar() {
   modo = '';
   seleccionar(elegido);
 }
 $('nuevo').onclick=()=>{
   if (modo === 'editar') return cancelar();
   modo='agregar';elegido=null;form.reset();pintar();form.elements.denominacion.focus();
 };
 $('editar').onclick=()=>{if(!elegido)return;modo='editar';recalcularFicha();pintar();form.elements.denominacion.focus();};
 $('cancelar').onclick=cancelar;
 form.onsubmit=async e=>{
   e.preventDefault(); if(!modo || !form.reportValidity()) return;
   if(!await preguntarRegistro('¿Está seguro de guardar la segmentación?')) return;
   const resultado = recalcularFicha();
   const datos=Object.fromEntries(campos.map(c=>[c,form.elements[c].value.trim() || null]));
   datos.porcentaje = resultado.porcentaje.toFixed(4);
   await operar(modo,datos);
 };
 $('eliminar').onclick=async()=>{
   if(elegido && await confirmarEliminacion(elegido.denominacion)) await operar('eliminar');
 };
 $('imprimir').onclick=()=>window.print();
 if(!token || !db) {
   $('acceso-segmentacion').hidden=false;
   $('nuevo').disabled=$('editar').disabled=$('eliminar').disabled=$('guardar').disabled=true;
   $('mensaje').textContent='Inicia sesión para consultar y editar los registros de tu entidad.';
   return;
 }
 void operar();
})();
