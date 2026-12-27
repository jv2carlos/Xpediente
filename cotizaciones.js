(async()=>{
 const {$,hoy,corta,iso,normal,uid,excel,abrir}=DisenoDocumentos;
 let ctx,actual=null,seleccionado=null,modo='consulta',items=[],campoContacto='';
 const contactosRemotos=new Map();
 const rpc=async(nombre,params)=>{const {data,error}=await conectarSupabase().rpc(nombre,{token:sessionStorage.getItem('xped-perfil'),...params});if(error)throw Error('No se pudieron consultar o guardar los contactos.');return data;};
 const idDb=e=>Number(e?.id?.replace('db:',''));
 async function cargarContactos(e){if(!e)return;try{const datos=await rpc('listar_contactos_cotizaciones',{expediente_id:idDb(e)});contactosRemotos.set(e.id,datos||[]);if(seleccionado?.id===e.id)sugerencias();}catch(err){if(seleccionado?.id===e.id)msg(err.message);}}
 async function guardarContacto(e,tipo,valor){if(!valor)return;await rpc('guardar_contacto_cotizaciones',{expediente_id:idDb(e),tipo,valor});await cargarContactos(e);}
 const msg=t=>$('estado').textContent=t;
 const exp=id=>ctx.datos.expedientes.find(e=>e.id===id);
 const cuad=id=>ctx.datos.cuadros.find(c=>c.expediente_id===id);
 const cotizacion=id=>ctx.datos.cotizaciones.find(c=>c.expediente_id===id);
 const campos=['expediente','publicacion','fin','hora','correos','telefonos','contacto'];
 const contactos=['correos','telefonos','contacto'];
 function botones(){
   const activo=modo!=='consulta';
   campos.forEach(k=>$(k).disabled=!activo);
   document.querySelectorAll('[data-campo]').forEach(b=>b.disabled=!activo);
   $('nuevo').textContent=activo?'Guardar':'Nuevo';$('nuevo').disabled=!ctx||(!activo&&!seleccionado);
   $('editar').textContent=activo?'Cancelar':'Editar';$('editar').disabled=!ctx||(!activo&&!actual);
   ['eliminar','imprimir','comparativo'].forEach(k=>$(k).disabled=!actual||activo);
   ['agregar-item','formato','excel'].forEach(k=>$(k).disabled=!activo);
   $('expediente').disabled=true;
 }
 function completar(){
   const e=exp($('expediente').value);$('objeto').value=e?.objeto||'';$('denominacion').value=e?.denominacion||'';
 }
 function sugerencias(){
   for(const k of contactos){
     const lista=$('lista-'+k);lista.replaceChildren();
     const valores=new Set([...(contactosRemotos.get($('expediente').value)||[]).filter(c=>c.tipo===k).map(c=>c.valor),...ctx.datos.cotizaciones.filter(c=>c.expediente_id===$('expediente').value).map(c=>c[k]).filter(Boolean)]);
     for(const v of valores){const o=document.createElement('option');o.value=v;lista.append(o);}
   }
 }
 function ficha(c,e=seleccionado){
   $('expediente').value=e?.id||'';
   $('publicacion').value=corta(c?.publicacion||e?.publicacion);
   $('fin').value=corta(c?.fin||e?.fin);
   $('hora').value=String(c?.hora||e?.hora||'').slice(0,5);
   for(const k of contactos)$(k).value=c?.[k]||'';
   items=structuredClone(c?.items||[]);completar();dibujarItems();sugerencias();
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
 function seleccionar(e,tr){
   if(modo!=='consulta')return;
   seleccionado=e||null;actual=e?cotizacion(e.id)||null:null;
   ficha(actual);botones();if(e)cargarContactos(e);
   $('filas').querySelectorAll('tr[tabindex]').forEach(r=>{r.classList.toggle('seleccionada',r===tr);r.setAttribute('aria-selected',String(r===tr));});
 }
 function grilla(enfocar=false){
   const criterio=document.querySelector('[name=criterio]:checked').value,txt=normal($('buscar').value);
   const rows=ctx.datos.expedientes.filter(e=>ctx.permite(e.objeto)&&normal(e[criterio]).includes(txt));
   const body=$('filas');body.replaceChildren();
   let elegida=null;
   rows.forEach(e=>{
     const tr=document.createElement('tr');tr.tabIndex=0;tr.setAttribute('aria-selected','false');
     [e.expediente,e.denominacion,e.objeto,corta(e.fecha),e.ctz,corta(e.fechaCtz),e.cuadro,corta(e.fechaCuadro),e.estado,corta(e.fechaEstado)].forEach(v=>{const td=document.createElement('td');td.textContent=v??'';tr.append(td);});
     const sel=()=>seleccionar(e,tr);
     tr.onclick=sel;tr.onkeydown=ev=>{
       if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();sel();return;}
       if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){
         ev.preventDefault();const next=ev.key==='ArrowDown'?tr.nextElementSibling:tr.previousElementSibling;
         if(next?.hasAttribute('tabindex')){next.focus();next.click();}
       }
     };
     body.append(tr);if(e.id===seleccionado?.id)elegida=tr;
   });
   if(modo==='consulta'){
     if(!elegida&&rows.length)elegida=body.firstElementChild;
     seleccionar(elegida?rows[Array.from(body.children).indexOf(elegida)]:null,elegida);
   }
   for(let i=rows.length;i<4;i++){const tr=document.createElement('tr');for(let j=0;j<10;j++)tr.append(document.createElement('td'));body.append(tr);}
   if(enfocar&&elegida)elegida.focus({preventScroll:true});
 }
 function refrescar(enfocar=false){grilla(enfocar);botones();}
 function opciones(){
   $('expediente').replaceChildren(new Option('Seleccione',''),...ctx.datos.expedientes.filter(e=>ctx.permite(e.objeto)).map(e=>new Option(e.expediente,e.id)));
 }
 $('nuevo').onclick=async()=>{
   if(modo==='consulta'){modo='nuevo';ficha(null);botones();$('publicacion').focus();return;}
   const publicacion=iso($('publicacion').value),fin=iso($('fin').value);
   if(!publicacion||!fin||fin<publicacion){msg('Ingrese fechas válidas. La fecha fin debe ser igual o posterior a la publicación.');return;}
   if(!$('ficha').reportValidity())return;
   const validos=items.filter(i=>String(i.descripcion||'').trim()||String(i.unidad||'').trim()||i.cantidad);
   if(validos.some(i=>!String(i.descripcion||'').trim()||!String(i.unidad||'').trim()||!Number.isFinite(Number(i.cantidad))||Number(i.cantidad)<=0)){msg('Complete descripción, unidad y cantidad de cada ítem.');return;}
   const data={expediente_id:$('expediente').value,publicacion,fin,hora:$('hora').value,correos:$('correos').value,telefonos:$('telefonos').value,contacto:$('contacto').value,items:structuredClone(validos)};
   if(!data.expediente_id){msg('Seleccione un expediente.');return;}
   try{await Promise.all(contactos.filter(k=>data[k].trim()).map(k=>guardarContacto(exp(data.expediente_id),k,data[k].trim())));}catch(err){msg(err.message);return;}
   if(modo==='editar')Object.assign(actual,data);
   else{ctx.datos.contadorCtz=(ctx.datos.contadorCtz||0)+1;actual={id:uid(),ctz:'CTZ-'+String(ctx.datos.contadorCtz).padStart(3,'0'),fecha_ctz:hoy(),...data};ctx.datos.cotizaciones.push(actual);}
   ctx.guardar();modo='consulta';refrescar();msg('Cotización guardada en esta pestaña.');
 };
 $('editar').onclick=()=>{if(modo!=='consulta'){modo='consulta';refrescar();msg('Cambios cancelados.');}else if(actual){modo='editar';ficha(actual);botones();$('publicacion').focus();}};
 $('eliminar').onclick=()=>{$('confirmar').returnValue='';$('confirmar').showModal();};
 $('confirmar').onclose=()=>{
   if($('confirmar').returnValue!=='si'||!actual)return;
   if(cuad(actual.expediente_id)){msg('El expediente tiene un cuadro comparativo de prueba.');return;}
   ctx.datos.cotizaciones=ctx.datos.cotizaciones.filter(c=>c.id!==actual.id);actual=null;ctx.guardar();refrescar();msg('Cotización eliminada.');
 };
 $('agregar-item').onclick=()=>{items.push({descripcion:'',unidad:'',cantidad:''});dibujarItems();$('items').querySelectorAll('tr')[items.length-1]?.querySelector('input')?.focus();};
 $('formato').onclick=()=>excel('Formato-requerimiento','Requerimiento',[['DENOMINACIÓN','UNIDAD MEDIDA','CANTIDAD'],['','','']]);
 $('excel').onclick=()=>excel('Requerimiento','Requerimiento',[['DENOMINACIÓN','UNIDAD MEDIDA','CANTIDAD'],...items.map(i=>[i.descripcion,i.unidad,i.cantidad===''?'':Number(i.cantidad)])]);
 $('imprimir').onclick=()=>window.print();
 $('comparativo').onclick=()=>{if(actual)location.href='./cuadro-comparativo.html?exp='+encodeURIComponent(actual.expediente_id);};
 document.querySelectorAll('[data-campo]').forEach(b=>b.onclick=()=>{
   campoContacto=b.dataset.campo;$('contacto-titulo').textContent=b.parentElement.parentElement.firstChild.textContent.trim();
   $('contacto-valor').value=$(campoContacto).value;$('contacto-dialogo').returnValue='';$('contacto-dialogo').showModal();
 });
 $('contacto-dialogo').onclose=async()=>{
   if($('contacto-dialogo').returnValue!=='guardar'||!campoContacto)return;
   const v=$('contacto-valor').value.trim();$(campoContacto).value=v;
   if(v){try{await guardarContacto(exp($('expediente').value),campoContacto,v);sugerencias();}catch(err){msg(err.message);}}
   $(campoContacto).focus();
 };
 $('buscar').oninput=()=>{if(ctx&&modo==='consulta')grilla();};document.querySelectorAll('[name=criterio]').forEach(b=>b.onchange=()=>{if(ctx&&modo==='consulta')grilla();});
 $('ficha').onsubmit=e=>e.preventDefault();
 try{ctx=await abrir('cotizaciones');if(!ctx)return;opciones();refrescar(true);msg(ctx.datos.expedientes.length+' expedientes disponibles.');}
 catch(e){msg(e.message);}
})();