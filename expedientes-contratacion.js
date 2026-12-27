(async()=>{
 const {$,objetos,hoy,corta,iso,normal,uid,abrir}=DisenoDocumentos;
 let ctx,actual=null,modo='consulta';
 const grid=$('contenedor-grid'),body=$('filas');
 const msg=t=>$('estado').textContent=t;
 const ficha=r=>{
   for(const k of ['expediente','objeto','denominacion'])$(k).value=r?.[k]||'';
   $('fecha').value=corta(r?.fecha);$('fecha-calendario').value=r?.fecha?.slice(0,10)||'';$('fecha').setCustomValidity('');
 };
 function pintar(){
   const activo=modo!=='consulta';
   ['expediente','objeto','fecha','fecha-calendario','abrir-fecha','denominacion'].forEach(k=>$(k).disabled=!activo);
   $('nuevo').disabled=!ctx;$('nuevo').textContent=activo?'Guardar':'Nuevo';
   $('nuevo').classList.toggle('guardando',activo);
   $('editar').disabled=!ctx||(!activo&&!actual);$('editar').textContent=activo?'Cancelar':'Editar';
   $('eliminar').disabled=!ctx||activo||!actual;
 }
 function seleccionar(r,tr){
   if(modo!=='consulta')return;
   actual=r;ficha(r);
   body.querySelectorAll('tr[data-id]').forEach(x=>{
     const sel=x===tr;x.classList.toggle('seleccionada',sel);x.setAttribute('aria-selected',String(sel));
   });
   pintar();
 }
 function grilla(){
   const criterio=document.querySelector('[name=criterio]:checked').value,txt=normal($('buscar').value);
   if(criterio!=='objeto')$('filtro-objeto').value='';
   $('buscar').disabled=criterio==='objeto';
   const lista=ctx.datos.expedientes.filter(r=>criterio==='objeto'
     ?(!$('filtro-objeto').value||r.objeto===$('filtro-objeto').value)
     :normal(r[criterio]).includes(txt))
     .sort((a,b)=>String(b.fecha||'').localeCompare(String(a.fecha||'')));
   if(actual&&!lista.some(r=>r.id===actual.id)&&modo==='consulta'){actual=null;ficha(null);}
   body.replaceChildren();
   for(const r of lista){
     const tr=document.createElement('tr');tr.tabIndex=-1;tr.dataset.id=r.id;
     const sel=actual?.id===r.id;tr.classList.toggle('seleccionada',sel);tr.setAttribute('aria-selected',String(sel));
     [r.expediente,r.denominacion,r.objeto,corta(r.fecha),'','','','','','','',
       r.estado||'REGISTRADO',corta(r.fecha_estado),r.usuario].forEach(v=>{
       const td=document.createElement('td');td.textContent=v??'';td.title=String(v??'');tr.append(td);
     });
     tr.onclick=()=>seleccionar(r,tr);tr._registro=r;body.append(tr);
   }
   for(let i=lista.length;i<10;i++){
     const tr=document.createElement('tr');tr.className='vacia';tr.setAttribute('aria-hidden','true');
     for(let j=0;j<14;j++)tr.append(document.createElement('td'));body.append(tr);
   }
 }
 function enfocarGrid(){
   if(modo!=='consulta')return;
   const filas=[...body.querySelectorAll('tr[data-id]')];
   const fila=filas.find(x=>x.classList.contains('seleccionada'))||filas[0];
   if(fila){fila.click();fila.focus({preventScroll:true});}
   else grid.focus({preventScroll:true});
 }
 function refrescar(enfocar=false){
   ficha(actual);grilla();pintar();msg(ctx.datos.expedientes.length+' expedientes de prueba.');
   if(enfocar)enfocarGrid();
 }
 grid.addEventListener('keydown',e=>{
   if(modo!=='consulta')return;
   const filas=[...body.querySelectorAll('tr[data-id]')];if(!filas.length)return;
   const i=filas.indexOf(document.activeElement);
   if(e.key==='ArrowDown'||e.key==='ArrowUp'||e.key==='Enter'||e.key===' '){
     e.preventDefault();
     const n=i<0?0:e.key==='ArrowDown'?Math.min(i+1,filas.length-1):e.key==='ArrowUp'?Math.max(i-1,0):i;
     filas[n].click();filas[n].focus();filas[n].scrollIntoView({block:'nearest'});
   }
 });
 $('nuevo').onclick=()=>{
   if(!ctx)return;
   if(modo==='consulta'){modo='nuevo';ficha(null);$('fecha').value=corta(hoy());$('fecha-calendario').value=hoy();pintar();$('expediente').focus();return;}
   if(!$('ficha').reportValidity())return;
   const fecha=iso($('fecha').value),expediente=$('expediente').value.trim().toUpperCase(),
     denominacion=$('denominacion').value.trim().toUpperCase(),objeto=$('objeto').value.toUpperCase();
   if(!fecha){$('fecha').setCustomValidity('Ingrese una fecha válida en formato dd-mm-aaaa.');$('fecha').reportValidity();return;}
   if(!expediente||!denominacion||!objeto){msg('Complete los campos.');return;}
   const excluir=modo==='editar'?actual?.id:null;
   if(ctx.datos.expedientes.some(r=>r.expediente===expediente&&r.id!==excluir)){msg('Ya existe ese expediente en el diseño.');return;}
   if(modo==='editar'){
     if(objeto!==actual.objeto&&ctx.datos.cotizaciones.some(c=>c.expediente_id===actual.id)){msg('El expediente tiene cotizaciones de prueba.');return;}
     Object.assign(actual,{expediente,denominacion,objeto,fecha});
   }else{
     actual={id:uid(),expediente,denominacion,objeto,fecha,estado:'REGISTRADO',fecha_estado:hoy(),usuario:ctx.perfil.iniciales||ctx.perfil.nombre};
     ctx.datos.expedientes.push(actual);
   }
   ctx.guardar();modo='consulta';$('buscar').value='';$('filtro-objeto').value='';
   document.querySelector('[name=criterio][value=expediente]').checked=true;
   refrescar(true);msg('Expediente guardado en esta pestaña.');
 };
 $('editar').onclick=()=>{
   if(modo!=='consulta'){modo='consulta';refrescar(true);return;}
   if(actual){modo='editar';pintar();$('expediente').focus();}
 };
 $('eliminar').onclick=()=>{if(actual&&modo==='consulta'){$('confirmar').returnValue='';$('confirmar').showModal();}};
 $('confirmar').onclose=()=>{
   if($('confirmar').returnValue!=='si'||!actual){enfocarGrid();return;}
   if(ctx.datos.cotizaciones.some(c=>c.expediente_id===actual.id)||ctx.datos.cuadros.some(c=>c.expediente_id===actual.id)){
     msg('El expediente tiene información de prueba vinculada.');enfocarGrid();return;
   }
   ctx.datos.expedientes=ctx.datos.expedientes.filter(r=>r.id!==actual.id);actual=null;ctx.guardar();
   refrescar(true);msg('Expediente eliminado.');
 };
 $('ficha').onsubmit=e=>e.preventDefault();
 for(const id of ['buscar','expediente','denominacion']){
   $(id).addEventListener('input',e=>{
     const el=e.currentTarget,inicio=el.selectionStart,fin=el.selectionEnd,valor=el.value.toUpperCase();
     if(el.value!==valor){el.value=valor;try{el.setSelectionRange(inicio,fin);}catch{}}
     if(id==='buscar'&&ctx)grilla();
   });
 }
 $('fecha').addEventListener('input',()=>$('fecha').setCustomValidity(''));
 $('abrir-fecha').onclick=()=>{
   const calendario=$('fecha-calendario');calendario.value=iso($('fecha').value)||hoy();
   try{calendario.showPicker();}catch{calendario.style.cssText='position:static;opacity:1;pointer-events:auto;width:auto;height:auto';calendario.focus();}
 };
 $('fecha-calendario').onchange=()=>{
   $('fecha').value=corta($('fecha-calendario').value);$('fecha').setCustomValidity('');
   $('fecha-calendario').removeAttribute('style');$('fecha').focus();
 };
 $('filtro-objeto').onchange=()=>{
   document.querySelector('[name=criterio][value=objeto]').checked=true;if(ctx)grilla();
 };
 document.querySelectorAll('[name=criterio]').forEach(x=>x.onchange=()=>{if(ctx)grilla();});
 window.addEventListener('pageshow',e=>{if(e.persisted&&ctx&&modo==='consulta')enfocarGrid();});
 try{
   ctx=await abrir('expedientes');if(!ctx)return;
   const agregar=(id,lista)=>lista.forEach(x=>$(id).add(new Option(x,x)));
   agregar('objeto',objetos);agregar('filtro-objeto',objetos);refrescar(true);
 }catch(e){msg(e.message);}
})();