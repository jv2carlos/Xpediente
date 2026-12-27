(async()=>{
 const {$,hoy,corta,iso,normal,uid,excel,abrir}=DisenoDocumentos;
 let ctx,actual=null,modo='consulta',items=[],campoContacto='';
 const msg=t=>$('estado').textContent=t;
 const exp=id=>ctx.datos.expedientes.find(e=>e.id===id);
 const cuad=id=>ctx.datos.cuadros.find(c=>c.expediente_id===id);
 const lista=()=>ctx.datos.cotizaciones.filter(c=>{const e=exp(c.expediente_id);return e&&ctx.permite(e.objeto);});
 const campos=['expediente','publicacion','fin','hora','correos','telefonos','contacto'];
 function botones(){
   const activo=modo!=='consulta';
   campos.forEach(k=>$(k).disabled=!activo);
   document.querySelectorAll('[data-campo]').forEach(b=>b.disabled=!activo);
   $('nuevo').textContent=activo?'Guardar':'Nuevo';$('nuevo').disabled=!ctx;
   $('editar').textContent=activo?'Cancelar':'Editar';$('editar').disabled=!ctx||(!activo&&!actual);
   ['eliminar','imprimir','comparativo'].forEach(k=>$(k).disabled=!actual||activo);
   ['agregar-item','formato','excel'].forEach(k=>$(k).disabled=!activo);
   $('expediente').disabled=!activo||modo==='editar';
 }
 function completar(){
   const e=exp($('expediente').value);$('objeto').value=e?.objeto||'';$('denominacion').value=e?.denominacion||'';
 }
 function ficha(c){
   $('expediente').value=c?.expediente_id||'';
   for(const k of ['publicacion','fin'])$(k).value=corta(c?.[k]);
   for(const k of ['hora','correos','telefonos','contacto'])$(k).value=c?.[k]||'';
   items=structuredClone(c?.items||[]);completar();dibujarItems();
 }
 function dibujarItems(){
   const body=$('items');body.replaceChildren();
   items.forEach((it,i)=>{
     const tr=document.createElement('tr');
     for(const k of ['descripcion','unidad','cantidad']){
       const td=document.createElement('td'),input=document.createElement('input');
       input.value=it[k]??'';input.disabled=modo==='consulta';input.setAttribute('aria-label',k+' ítem '+(i+1));
       if(k==='cantidad'){input.type='number';input.min='0.01';input.step='0.01';}
       input.oninput=()=>it[k]=input.value;td.append(input);tr.append(td);
     }
     const td=document.createElement('td'),b=document.createElement('button');b.textContent='×';b.title='Quitar ítem';b.disabled=modo==='consulta';
     b.onclick=()=>{items.splice(i,1);dibujarItems();};td.append(b);tr.append(td);body.append(tr);
   });
   for(let i=items.length;i<3;i++){const tr=document.createElement('tr');for(let j=0;j<4;j++)tr.append(document.createElement('td'));body.append(tr);}
 }
 function grilla(){
   const criterio=document.querySelector('[name=criterio]:checked').value,txt=normal($('buscar').value);
   const rows=lista().filter(c=>normal(criterio==='ctz'?c.ctz:exp(c.expediente_id)?.[criterio]).includes(txt));
   const body=$('filas');body.replaceChildren();
   rows.forEach(c=>{
     const e=exp(c.expediente_id),cc=cuad(e.id),tr=document.createElement('tr');tr.tabIndex=0;tr.classList.toggle('seleccionada',actual?.id===c.id);
     [e.expediente,e.denominacion,e.objeto,corta(e.fecha),c.ctz,corta(c.fecha_ctz),cc?.cc,corta(cc?.fecha),cc?'CUADRO COMPARATIVO':'REGISTRADO',corta(cc?.fecha||c.fecha_ctz)].forEach(v=>{const td=document.createElement('td');td.textContent=v??'';tr.append(td);});
     const sel=()=>{if(modo!=='consulta')return;actual=c;ficha(c);botones();body.querySelectorAll('tr').forEach(r=>r.classList.toggle('seleccionada',r===tr));};
     tr.onclick=sel;tr.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();sel();}};body.append(tr);
   });
   for(let i=rows.length;i<4;i++){const tr=document.createElement('tr');for(let j=0;j<10;j++)tr.append(document.createElement('td'));body.append(tr);}
 }
 function refrescar(){ficha(actual);grilla();botones();}
 function opciones(){
   $('expediente').replaceChildren(new Option('Seleccione',''),...ctx.datos.expedientes.filter(e=>ctx.permite(e.objeto)).map(e=>new Option(e.expediente,e.id)));
 }
 $('nuevo').onclick=()=>{
   if(modo==='consulta'){modo='nuevo';ficha(null);botones();$('expediente').focus();if(!$('expediente').options[1])msg('No hay expedientes de prueba disponibles para este acceso.');return;}
   const publicacion=iso($('publicacion').value),fin=iso($('fin').value);
   if(!publicacion||!fin||fin<publicacion){msg('Ingrese fechas válidas. La fecha fin debe ser igual o posterior a la publicación.');return;}
   if(!$('ficha').reportValidity())return;
   const validos=items.filter(i=>String(i.descripcion||'').trim()||String(i.unidad||'').trim()||i.cantidad);
   if(validos.some(i=>!String(i.descripcion||'').trim()||!String(i.unidad||'').trim()||!Number.isFinite(Number(i.cantidad))||Number(i.cantidad)<=0)){msg('Complete descripción, unidad y cantidad de cada ítem.');return;}
   const data={expediente_id:$('expediente').value,publicacion,fin,hora:$('hora').value,correos:$('correos').value,telefonos:$('telefonos').value,contacto:$('contacto').value,items:structuredClone(validos)};
   if(!data.expediente_id){msg('Seleccione un expediente.');return;}
   if(modo==='editar')Object.assign(actual,data);
   else{ctx.datos.contadorCtz=(ctx.datos.contadorCtz||0)+1;actual={id:uid(),ctz:'CTZ-'+String(ctx.datos.contadorCtz).padStart(3,'0'),fecha_ctz:hoy(),...data};ctx.datos.cotizaciones.push(actual);}
   ctx.guardar();modo='consulta';refrescar();msg('Cotización guardada en esta pestaña.');
 };
 $('editar').onclick=()=>{if(modo!=='consulta'){modo='consulta';refrescar();msg('Cambios cancelados.');}else if(actual){modo='editar';refrescar();$('publicacion').focus();}};
 $('eliminar').onclick=()=>{$('confirmar').returnValue='';$('confirmar').showModal();};
 $('confirmar').onclose=()=>{
   if($('confirmar').returnValue!=='si'||!actual)return;
   if(cuad(actual.expediente_id)){msg('El expediente tiene un cuadro comparativo de prueba.');return;}
   ctx.datos.cotizaciones=ctx.datos.cotizaciones.filter(c=>c.id!==actual.id);actual=null;ctx.guardar();refrescar();msg('Cotización eliminada.');
 };
 $('expediente').onchange=completar;
 $('agregar-item').onclick=()=>{items.push({descripcion:'',unidad:'',cantidad:''});dibujarItems();$('items').lastElementChild?.querySelector('input')?.focus();};
 $('formato').onclick=()=>excel('Formato-requerimiento','Requerimiento',[['DENOMINACIÓN','UNIDAD MEDIDA','CANTIDAD'],['','','']]);
 $('excel').onclick=()=>excel('Requerimiento','Requerimiento',[['DENOMINACIÓN','UNIDAD MEDIDA','CANTIDAD'],...items.map(i=>[i.descripcion,i.unidad,i.cantidad===''?'':Number(i.cantidad)])]);
 $('imprimir').onclick=()=>window.print();
 $('comparativo').onclick=()=>{if(actual)location.href='./cuadro-comparativo.html?exp='+encodeURIComponent(actual.expediente_id);};
 document.querySelectorAll('[data-campo]').forEach(b=>b.onclick=()=>{
   campoContacto=b.dataset.campo;$('contacto-titulo').textContent=b.parentElement.parentElement.firstChild.textContent.trim();
   $('contacto-valor').value=$(campoContacto).value;$('contacto-dialogo').returnValue='';$('contacto-dialogo').showModal();
 });
 $('contacto-dialogo').onclose=()=>{if($('contacto-dialogo').returnValue==='guardar'&&campoContacto)$(campoContacto).value=$('contacto-valor').value.trim();};
 $('buscar').oninput=()=>{if(ctx)grilla();};document.querySelectorAll('[name=criterio]').forEach(b=>b.onchange=()=>{if(ctx)grilla();});
 $('ficha').onsubmit=e=>e.preventDefault();
 try{ctx=await abrir('cotizaciones');if(!ctx)return;opciones();refrescar();msg(lista().length+' cotizaciones de prueba.');}
 catch(e){msg(e.message);}
})();