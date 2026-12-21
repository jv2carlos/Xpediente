(() => {
 const $=id=>document.getElementById(id), token=sessionStorage.getItem('xped-perfil'), db=conectarSupabase();
 const campos=['denominacion','objeto','tipo_procedimiento','cuantia','porcentaje','tipo_cuantia','nivel_riesgo','matriz_segmentacion','desierto','promedio_postores','disponibilidad','tipo_interaccion'];
 const form=$('editor'), moneda=new Intl.NumberFormat('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2});
 let registros=[], visible=[], elegido=null, modo='', ocupado=false;
 const normal=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const clase=v=>({'rutinario':'rutinario','operacional':'operacional','critico':'critico','estrategico':'estrategico'})[normal(v)] || '';
 function pintar() {
   const filtro=normal($('buscar').value), total=registros.reduce((s,r)=>s+Number(r.cuantia||0),0);
   visible=registros.filter(r=>normal(r.denominacion).includes(filtro));
   $('total').textContent=moneda.format(total); $('umbral').textContent=moneda.format(total*.1);
   const cuerpo=$('grid').tBodies[0]; cuerpo.replaceChildren();
   for(const [i,r] of visible.entries()) {
     const fila=cuerpo.insertRow(); fila.classList.toggle('seleccionada',elegido?.id===r.id);
     const valores=[i+1,...campos.map(c=>c==='cuantia' && r[c]!=null?moneda.format(r[c]):c==='porcentaje' && r[c]==null && total?((Number(r.cuantia||0)/total)*100).toFixed(2)+'%':r[c])];
     for(const [j,v] of valores.entries()) {
       const celda=fila.insertCell(); const texto=document.createElement('span'); texto.textContent=v??''; celda.append(texto); celda.title=String(v??'');
       if(j>=1 && j<=4) celda.classList.add('dato');
       if(j===0) celda.classList.add('numero');
       if(j===1) celda.classList.add('denominacion');
       if(j===8 || j===12) {const nombre=clase(v) || (j===12 ? (normal(v).includes('avanzada')?'estrategico':normal(v).includes('consulta')?'critico':normal(v).includes('basica')?'rutinario':'') : '');if(nombre) celda.classList.add(nombre);}
     }
     fila.tabIndex=0; fila.onclick=()=>seleccionar(r); fila.onkeydown=e=>{if(e.key==='Enter') seleccionar(r);};
   }
   $('nuevo').disabled=ocupado || !!modo;
   $('editar').disabled=$('eliminar').disabled=ocupado || !!modo || !elegido;
   $('guardar').disabled=ocupado || !modo; $('cancelar').hidden=!modo;
   for (const control of form.querySelectorAll('fieldset, .datos-principales input, textarea')) control.disabled=ocupado || !modo;
 }
 function seleccionar(r) {
   if(modo || ocupado) return;
   elegido=r;
   for(const c of campos) {
     const campo=form.elements[c], valor=r?.[c] ?? '';
     if(campo.tagName==='SELECT' && valor && ![...campo.options].some(o=>o.value===String(valor))) campo.add(new Option(valor,valor));
     campo.value=valor;
   }
   pintar();
 }
 async function operar(accion='listar',datos={}) {
   if(ocupado) return;
   ocupado=true;pintar();
   try {
     const {data,error}=await db.rpc('gestion_segmentacion',{token,accion,registro:elegido?.id??null,version_leida:elegido?.version??null,datos});
     if(error) throw error;
     registros=data.registros; $('entidad').textContent='RUC '+data.ruc;
     modo=''; elegido=null; form.reset();
     if(accion!=='listar') $('mensaje').textContent='Operación guardada.';
   } catch(e) { $('mensaje').textContent='No se pudo completar la operación. Verifica la sesión o recarga los datos.'; }
   finally {ocupado=false;pintar();}
 }
 $('buscar').oninput=pintar;
 $('nuevo').onclick=()=>{modo='agregar';elegido=null;form.reset();pintar();form.elements.denominacion.focus();};
 $('editar').onclick=()=>{if(!elegido)return;modo='editar';pintar();form.elements.denominacion.focus();};
 $('cancelar').onclick=()=>{modo='';seleccionar(elegido);};
 form.onsubmit=async e=>{
   e.preventDefault(); if(!modo || !form.reportValidity()) return;
   if(!await preguntarRegistro('¿Está seguro de guardar la segmentación?')) return;
   const datos=Object.fromEntries(campos.map(c=>[c,form.elements[c].value.trim() || null]));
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
