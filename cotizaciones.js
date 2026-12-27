(async()=>{
 const {$,hoy,normal,excel,abrir}=DisenoDocumentos;
 let ctx,seleccionado=null,actual=null,modo='consulta',items=[],carga=0,ocupado=false,finAutomatico=true,campoContacto='',calculo=0,calculando=false;
 const contactos=['correos','telefonos','contacto'],cache=new Map();
 const msg=t=>$('estado').textContent=t;
 const idDb=e=>Number(e.id.replace('db:',''));
 async function rpc(nombre,params){const {data,error}=await conectarSupabase().rpc(nombre,{token:sessionStorage.getItem('xped-perfil'),...params});if(error)throw Error(error.message||'No se pudo completar la operación.');return data;}
 async function calcularFin(){
   const fecha=$('publicacion').value,e=seleccionado,seq=++calculo;
   if(!fecha||!e){$('fin').value='';calculando=false;botones();return;}
   calculando=true;$('fin').value='';botones();
   try{const fin=await rpc('calcular_fin_cotizacion',{expediente_id:idDb(e),fecha_publicacion:fecha});if(seq===calculo&&finAutomatico)$('fin').value=fin||'';}
   catch(err){if(seq===calculo){finAutomatico=false;msg(err.message+' Ingrese la fecha fin manualmente.');}}
   finally{if(seq===calculo){calculando=false;botones();}}
 }
 function hora(valor='14:00'){
   const h=String(valor||'14:00').slice(0,5),lista=$('horas');lista.replaceChildren();
   for(let i=0;i<24;i++){const v=String(i).padStart(2,'0')+':00';lista.append(new Option(v,v));}
   $('hora').value=h;
 }
 function botones(){
   const activo=modo!=='consulta',guardada=!!actual;
   ['publicacion','fin','hora',...contactos].forEach(k=>$(k).disabled=!activo||ocupado);
   document.querySelectorAll('[data-campo]').forEach(b=>b.disabled=!activo||ocupado);
   $('nuevo').textContent=activo?'Guardar':'Nuevo';$('nuevo').disabled=ocupado||calculando||!ctx||!seleccionado||(!activo&&!!actual)||(!activo&&!!seleccionado?.ctz&&!actual);
   $('editar').textContent=activo?'Cancelar':'Editar';$('editar').disabled=ocupado||!ctx||(!activo&&!actual);
   ['eliminar','imprimir'].forEach(k=>$(k).disabled=!guardada||activo||ocupado);
   $('detalle-ctz').setAttribute('aria-disabled',String(!guardada||ocupado));
   $('detalle-ctz').classList.toggle('ctz-inactivo',!guardada||ocupado);
   ['agregar-item','formato','excel'].forEach(k=>$(k).disabled=!guardada||ocupado);
   $('detalle-ctz').inert=!guardada||ocupado;$('comparativo').disabled=activo||ocupado||!guardada;
   $('expediente').disabled=true;
 }
 function mostrar(q=null,nuevo=false){
   const e=seleccionado;$('expediente').value=e?.id||'';$('objeto').value=e?.objeto||'';$('denominacion').value=e?.denominacion||'';
   $('publicacion').value=nuevo?hoy():String(q?.publicacion||e?.publicacion||'').slice(0,10);
   $('fin').value=nuevo?'':String(q?.fin||e?.fin||'').slice(0,10);
   finAutomatico=nuevo;hora(nuevo?'14:00':q?.hora||e?.hora||'14:00');
   contactos.forEach(k=>$(k).value=q?.[k]||'');items=structuredClone(q?.items||[]);if(modo==='editar')dibujarEditor();else dibujarItems();sugerencias();
 }
 function sugerencias(){
   const lista=cache.get(seleccionado?.id)||[];
   contactos.forEach(k=>{const d=$('lista-'+k);d.replaceChildren(...lista.filter(x=>x.tipo===k).map(x=>new Option(x.valor,x.valor)));});
 }
 async function cargarContactos(e){
   if(!e)return;try{const datos=await rpc('listar_contactos_cotizaciones',{expediente_id:idDb(e)});cache.set(e.id,datos||[]);if(seleccionado?.id===e.id)sugerencias();}catch(err){if(seleccionado?.id===e.id)msg(err.message);}
 }
 function dibujarItems(){
   const b=$('items');b.replaceChildren();
   items.forEach(it=>{const tr=document.createElement('tr');[it.descripcion,it.unidad,it.cantidad,''].forEach(v=>{const td=document.createElement('td');td.textContent=v??'';tr.append(td);});b.append(tr);});
   for(let i=items.length;i<3;i++){const tr=document.createElement('tr');for(let j=0;j<4;j++)tr.append(document.createElement('td'));b.append(tr);}
 }
 async function seleccionar(e,tr){
   if(modo!=='consulta'||ocupado)return;
   const seq=++carga;seleccionado=e||null;actual=null;mostrar();botones();
   $('filas').querySelectorAll('tr[tabindex]').forEach(r=>{r.classList.toggle('seleccionada',r===tr);r.setAttribute('aria-selected',String(r===tr));});
   if(!e)return;
   cargarContactos(e);
   try{const q=await rpc('obtener_cotizacion',{expediente_id:idDb(e)});if(seq!==carga||modo!=='consulta')return;actual=q;mostrar(q);botones();}
   catch(err){if(seq===carga)msg(err.message);}
 }
 function grilla(enfocar=false){
   const criterio=document.querySelector('[name=criterio]:checked').value,txt=normal($('buscar').value);
   const rows=ctx.datos.expedientes.filter(e=>ctx.permite(e.objeto)&&normal(e[criterio]).includes(txt));
   const b=$('filas');b.replaceChildren();let elegida=null;
   rows.forEach(e=>{
     const tr=document.createElement('tr');tr.tabIndex=0;
     const corta=v=>v?String(v).slice(0,10).split('-').reverse().join('-'):'';
     [e.expediente,e.denominacion,e.objeto,corta(e.fecha),e.ctz,corta(e.fechaCtz),e.cuadro,corta(e.fechaCuadro),e.estado,corta(e.fechaEstado),e.usuario].forEach(v=>{const td=document.createElement('td');td.textContent=v??'';tr.append(td);});
     tr.onclick=()=>seleccionar(e,tr);
     tr.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();tr.click();}else if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){ev.preventDefault();const n=ev.key==='ArrowDown'?tr.nextElementSibling:tr.previousElementSibling;if(n?.tabIndex===0){n.focus();n.click();}}};
     b.append(tr);if(e.id===seleccionado?.id)elegida=tr;
   });
   if(!elegida&&rows.length)elegida=b.firstElementChild;
   if(modo==='consulta')seleccionar(elegida?rows[Array.from(b.children).indexOf(elegida)]:null,elegida);
   for(let i=rows.length;i<4;i++){const tr=document.createElement('tr');for(let j=0;j<11;j++)tr.append(document.createElement('td'));b.append(tr);}
   if(enfocar&&elegida)elegida.focus({preventScroll:true});
 }
 function confirmarGuardar(){
   const d=$('confirmar-guardar');return new Promise(resolve=>{d.returnValue='';d.addEventListener('close',()=>resolve(d.returnValue==='si'),{once:true});d.showModal();});
 }
 function editarItems(){
   if(!actual)return;
   if(modo==='consulta'){modo='editar';++carga;mostrar(actual);botones();}
 }
 $('publicacion').onchange=()=>{if(finAutomatico)calcularFin();};
 $('fin').onchange=()=>{finAutomatico=false;++calculo;calculando=false;botones();};
 $('nuevo').onclick=async()=>{
   if(ocupado||!seleccionado)return;
   if(modo==='consulta'){if(actual)return;modo='nuevo';++carga;mostrar(null,true);botones();calcularFin();$('publicacion').focus();return;}
   if(items.some(i=>!String(i.descripcion||'').trim()||!String(i.unidad||'').trim()||!Number.isInteger(Number(i.cantidad))||Number(i.cantidad)<1)){msg('Complete cada ítem con descripción, unidad y cantidad entera positiva.');return;}
   if(!$('ficha').reportValidity()||$('fin').value<$('publicacion').value){msg('Revise las fechas de publicación y fin.');return;}
   if(!await confirmarGuardar())return;
   ocupado=true;botones();
   try{
     const nueva=!actual;
     const q=await rpc('guardar_cotizacion',{expediente_id:idDb(seleccionado),datos:{publicacion:$('publicacion').value,fin:$('fin').value,hora:$('hora').value,
       correos:$('correos').value.trim(),telefonos:$('telefonos').value.trim(),contacto:$('contacto').value.trim(),items}});
     actual=q;seleccionado.ctz=q.ctz;seleccionado.fechaCtz=q.fecha_ctz;seleccionado.publicacion=q.publicacion;seleccionado.fin=q.fin;seleccionado.hora=q.hora;
     if(nueva){seleccionado.estado='COTIZADO';seleccionado.fechaEstado=q.fecha_ctz;}
     modo='consulta';ocupado=false;grilla(true);msg('Cotización guardada.'); 
   }catch(err){msg(err.message);}finally{ocupado=false;botones();}
 };
 $('editar').onclick=()=>{if(modo!=='consulta'){modo='consulta';++calculo;calculando=false;mostrar(actual);botones();msg('Cambios cancelados.');}else if(actual){editarItems();$('publicacion').focus();}};
 $('eliminar').onclick=()=>{$('confirmar').returnValue='';$('confirmar').showModal();};
 $('confirmar').onclose=async()=>{if($('confirmar').returnValue!=='si'||!actual)return;ocupado=true;botones();
   try{await rpc('eliminar_cotizacion',{expediente_id:idDb(seleccionado)});Object.assign(seleccionado,{ctz:null,fechaCtz:null,publicacion:null,fin:null,hora:null,estado:'REGISTRADO'});actual=null;ocupado=false;grilla(true);msg('Cotización eliminada.');}
   catch(err){msg(err.message);}finally{ocupado=false;botones();}
 };
 $('agregar-item').onclick=()=>{editarItems();items.push({descripcion:'',unidad:'',cantidad:''});dibujarEditor();};
 function dibujarEditor(){
   const b=$('items');b.replaceChildren();
   items.forEach((it,i)=>{const tr=document.createElement('tr');
     ['descripcion','unidad','cantidad'].forEach(k=>{const td=document.createElement('td'),inp=document.createElement('input');inp.value=it[k]??'';inp.setAttribute('aria-label',k+' '+(i+1));if(k==='cantidad'){inp.type='number';inp.min='1';inp.step='1';}inp.oninput=()=>it[k]=inp.value;td.append(inp);tr.append(td);});
     const td=document.createElement('td'),borr=document.createElement('button');borr.type='button';borr.textContent='×';borr.onclick=()=>{items.splice(i,1);dibujarEditor();};td.append(borr);tr.append(td);b.append(tr);
   });b.querySelector('tr:last-child input')?.focus();
 }
 $('formato').onclick=()=>excel('Formato-requerimiento','Requerimiento',[['DENOMINACIÓN','UNIDAD MEDIDA','CANTIDAD'],['','','']]);
 $('excel').onclick=()=>excel('Requerimiento','Requerimiento',[['DENOMINACIÓN','UNIDAD MEDIDA','CANTIDAD'],...items.map(i=>[i.descripcion,i.unidad,Number(i.cantidad)])]);
 $('imprimir').onclick=()=>window.print();
 $('comparativo').onclick=()=>{if(actual)location.href='./cuadro-comparativo.html?exp='+encodeURIComponent(actual.expediente_id);};
 document.querySelectorAll('[data-campo]').forEach(b=>b.onclick=()=>{campoContacto=b.dataset.campo;$('contacto-titulo').textContent=b.parentElement.parentElement.firstChild.textContent.trim();$('contacto-valor').value=$(campoContacto).value;$('contacto-dialogo').returnValue='';$('contacto-dialogo').showModal();});
 $('contacto-dialogo').onclose=async()=>{if($('contacto-dialogo').returnValue!=='guardar'||!campoContacto)return;const v=$('contacto-valor').value.trim(),k=campoContacto,e=seleccionado;
   if(v){try{await rpc('guardar_contacto_cotizaciones',{expediente_id:idDb(e),tipo:k,valor:v});$(k).value=v;await cargarContactos(e);}catch(err){msg(err.message);}}$(k).focus();};
 $('buscar').oninput=()=>{if(ctx&&modo==='consulta')grilla();};document.querySelectorAll('[name=criterio]').forEach(b=>b.onchange=()=>{if(ctx&&modo==='consulta')grilla();});
 $('ficha').onsubmit=e=>e.preventDefault();
 try{ctx=await abrir('cotizaciones');if(!ctx)return;$('expediente').replaceChildren(new Option('Seleccione',''),...ctx.datos.expedientes.map(e=>new Option(e.expediente,e.id)));grilla(true);msg(ctx.datos.expedientes.length+' expedientes disponibles.');}
 catch(err){msg(err.message);}
})();