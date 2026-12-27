(async()=>{
 const {$,objetos,hoy,corta,iso,normal,uid,dinero,abrir}=DisenoDocumentos;
 let ctx,actual=null,modo='consulta';
 const msg=t=>$('estado').textContent=t;
 const ficha=r=>{for(const k of ['expediente','objeto','denominacion'])$(k).value=r?.[k]||'';$('fecha').value=corta(r?.fecha);};
 function pintar(){
   const activo=modo!=='consulta';
   ['expediente','objeto','fecha','denominacion'].forEach(k=>$(k).disabled=!activo);
   $('nuevo').disabled=!ctx;$('nuevo').textContent=activo?'Guardar':'Nuevo';
   $('editar').disabled=!ctx||(!activo&&!actual);$('editar').textContent=activo?'Cancelar':'Editar';
   $('eliminar').disabled=!ctx||activo||!actual;
 }
 function grilla(){
   const criterio=document.querySelector('[name=criterio]:checked').value,txt=normal($('buscar').value);
   if(criterio!=='objeto')$('filtro-objeto').value='';
   $('buscar').disabled=criterio==='objeto';
   const lista=ctx.datos.expedientes.filter(r=>criterio==='objeto'?(!$('filtro-objeto').value||r.objeto===$('filtro-objeto').value):normal(r[criterio]).includes(txt));
   const body=$('filas');body.replaceChildren();
   for(const r of lista){
     const tr=document.createElement('tr');tr.tabIndex=0;tr.classList.toggle('seleccionada',actual?.id===r.id);
     [r.expediente,r.denominacion,corta(r.fecha),'','','','','','','',r.estado||'REGISTRADO',corta(r.fecha_estado),r.usuario].forEach(v=>{const td=document.createElement('td');td.textContent=v??'';tr.append(td);});
     const seleccionar=()=>{if(modo!=='consulta')return;actual=r;ficha(r);body.querySelectorAll('tr').forEach(x=>x.classList.toggle('seleccionada',x===tr));pintar();};
     tr.onclick=seleccionar;tr.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();seleccionar();}else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const n=e.key==='ArrowDown'?tr.nextElementSibling:tr.previousElementSibling;if(n?.tabIndex===0){n.focus();n.click();}}};body.append(tr);
   }
   for(let i=lista.length;i<4;i++){const tr=document.createElement('tr');tr.className='vacia';for(let j=0;j<13;j++)tr.append(document.createElement('td'));body.append(tr);}
 }
 function refrescar(){ficha(actual);grilla();pintar();msg(ctx.datos.expedientes.length+' expedientes de prueba.');}
 $('nuevo').onclick=()=>{
   if(!ctx)return;
   if(modo==='consulta'){modo='nuevo';ficha(null);$('fecha').value=corta(hoy());pintar();$('expediente').focus();return;}
   const fecha=iso($('fecha').value);if(!fecha){msg('Ingrese una fecha válida en formato dd-mm-aaaa.');$('fecha').focus();return;}
   if(!$('ficha').reportValidity())return;
   const expediente=$('expediente').value.trim().toUpperCase(),denominacion=$('denominacion').value.trim().toUpperCase(),objeto=$('objeto').value;
   if(!expediente||!denominacion||!objeto){msg('Complete los campos.');return;}
   if(ctx.datos.expedientes.some(r=>r.expediente===expediente&&r.id!==actual?.id)){msg('Ya existe ese expediente en el diseño.');return;}
   if(modo==='editar'){
     if(objeto!==actual.objeto&&ctx.datos.cotizaciones.some(c=>c.expediente_id===actual.id)){msg('El expediente tiene cotizaciones de prueba.');return;}
     Object.assign(actual,{expediente,denominacion,objeto,fecha});
   }else{
     actual={id:uid(),expediente,denominacion,objeto,fecha,estado:'REGISTRADO',fecha_estado:hoy(),usuario:ctx.perfil.iniciales||ctx.perfil.nombre};
     ctx.datos.expedientes.push(actual);
   }
   ctx.guardar();modo='consulta';$('buscar').value='';document.querySelector('[name=criterio][value=expediente]').checked=true;refrescar();msg('Expediente guardado en esta pestaña.');
 };
 $('editar').onclick=()=>{if(modo!=='consulta'){modo='consulta';refrescar();return;}if(actual){modo='editar';pintar();$('expediente').focus();}};
 $('eliminar').onclick=()=>{if(actual&&modo==='consulta'){$('confirmar').returnValue='';$('confirmar').showModal();}};
 $('confirmar').onclose=()=>{
   if($('confirmar').returnValue!=='si'||!actual)return;
   if(ctx.datos.cotizaciones.some(c=>c.expediente_id===actual.id)||ctx.datos.cuadros.some(c=>c.expediente_id===actual.id)){msg('El expediente tiene información de prueba vinculada.');return;}
   ctx.datos.expedientes=ctx.datos.expedientes.filter(r=>r.id!==actual.id);actual=null;ctx.guardar();refrescar();msg('Expediente eliminado.');
 };
 $('ficha').onsubmit=e=>e.preventDefault();
 $('buscar').oninput=()=>{if(ctx)grilla();};$('filtro-objeto').onchange=()=>{if(ctx)grilla();};
 document.querySelectorAll('[name=criterio]').forEach(x=>x.onchange=()=>{if(ctx)grilla();});
 try{
   ctx=await abrir('expedientes');if(!ctx)return;
   const agregar=(id,lista)=>lista.forEach(x=>$(id).add(new Option(x,x)));
   agregar('objeto',objetos);agregar('filtro-objeto',objetos);refrescar();
 }catch(e){msg(e.message);}
})();