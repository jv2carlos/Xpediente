(async()=>{
 const {$,normal,abrir}=DisenoDocumentos;
 let ctx,seleccionado;
 function mostrarDescargas(expedientes){
   const hoy=Date.parse(DisenoDocumentos.hoy());
   const lista=[];
   for(const e of expedientes){
     if(!e.fin||e.cuadro||e.fechaCuadro)continue;
     const dias=(hoy-Date.parse(String(e.fin).slice(0,10)))/86400000;
     if(dias>=0)lista.push({e,dias});
   }
   lista.sort((a,b)=>a.dias-b.dias);
   const cuerpo=$('descargas');
   cuerpo.replaceChildren();
   $('total-descargas').textContent=lista.length;
   for(const {e,dias} of lista){
     const fila=cuerpo.insertRow();
     for(const valor of [e.expediente,e.denominacion,e.objeto,DisenoDocumentos.corta(e.fin),dias,e.ctz,e.usuario]){
       const celda=fila.insertCell();
       celda.textContent=valor??'—';
       celda.title=celda.textContent;
     }
   }
   if(!lista.length){
     const celda=cuerpo.insertRow().insertCell();
     celda.colSpan=7;
     celda.textContent='No hay cotizaciones con fecha fin de hoy o anterior sin cuadro comparativo.';
   }
 }
 function seleccionar(e,tr){
   seleccionado=e;
   $('mandar').disabled=!e;
   $('filas').querySelectorAll('tr[tabindex]').forEach(r=>{
     r.classList.toggle('seleccionada',r===tr);
     r.setAttribute('aria-selected',String(r===tr));
   });
   $('estado').textContent=e?'Expediente seleccionado: '+e.expediente:'No hay expedientes para mostrar.';
 }
 function grilla(enfocar=false){
   const criterio=document.querySelector('[name=criterio]:checked').value,txt=normal($('buscar').value);
   const rows=ctx.datos.expedientes.filter(e=>ctx.permite(e.objeto)&&normal(e[criterio]).includes(txt));
   const b=$('filas');b.replaceChildren();let elegida=null;
   rows.forEach(e=>{
     const tr=document.createElement('tr');tr.tabIndex=0;
     const corta=v=>v?String(v).slice(0,10).split('-').reverse().join('-'):'';
     [e.expediente,e.denominacion,e.objeto,corta(e.fecha),e.ctz,corta(e.fechaCtz),corta(e.publicacion),corta(e.fin),String(e.hora||'').slice(0,5),e.cuadro,corta(e.fechaCuadro),e.estado,corta(e.fechaEstado),e.usuario].forEach(v=>{const td=document.createElement('td');td.textContent=v??'';tr.append(td);});
     tr.onclick=()=>seleccionar(e,tr);
     tr.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();tr.click();}else if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){ev.preventDefault();const n=ev.key==='ArrowDown'?tr.nextElementSibling:tr.previousElementSibling;if(n?.tabIndex===0){n.focus();n.click();}}};
     b.append(tr);if(e.id===seleccionado?.id)elegida=tr;
   });
   if(!elegida&&rows.length)elegida=b.firstElementChild;
   seleccionar(elegida?rows[Array.from(b.children).indexOf(elegida)]:null,elegida);
   for(let i=rows.length;i<4;i++){const tr=document.createElement('tr');for(let j=0;j<14;j++)tr.append(document.createElement('td'));b.append(tr);}
   if(enfocar&&elegida)elegida.focus();
 }
 $('mandar').onclick=()=>{
   if(seleccionado)location.href='./cotizaciones.html?exp='+encodeURIComponent(seleccionado.id);
 };
 try{
   ctx=await abrir('cotizaciones');if(!ctx)return;
   const id=new URLSearchParams(location.search).get('exp');
   seleccionado=ctx.datos.expedientes.find(e=>e.id===id&&ctx.permite(e.objeto));
   $('buscar').oninput=()=>grilla();
   document.querySelectorAll('[name=criterio]').forEach(b=>b.onchange=()=>grilla());
   grilla(true);
   const autorizados=ctx.datos.expedientes.filter(e=>ctx.permite(e.objeto));
   mostrarDescargas(autorizados);
   consultarAlertasPlazo(autorizados);
 }catch(err){$('estado').textContent=err.message;}
})();
