(async()=>{
 const {$,hoy,normal,excel,abrir}=DisenoDocumentos;
 let ctx,seleccionado=null,actual=null,modo='consulta',items=[],carga=0,ocupado=false,finAutomatico=true,campoContacto='',calculo=0,calculando=false;
 const contactos=['correos','telefonos','contacto'],cache=new Map();
 let filasDetalle=[],respaldoDetalle=[],versionDetalle='',detalleListo=false,detalleSucio=false,detalleBloqueado=false,tieneOfertas=false;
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
   const activo=modo!=='consulta',guardada=!!actual,editable=guardada&&!activo&&detalleListo&&!detalleBloqueado&&!ocupado;
   ['publicacion','fin','hora',...contactos].forEach(k=>$(k).disabled=!activo||ocupado||detalleSucio);
   document.querySelectorAll('[data-campo]').forEach(b=>b.disabled=!activo||ocupado||detalleSucio);
   $('nuevo').textContent=activo?'Guardar':'Nuevo';$('nuevo').disabled=ocupado||calculando||detalleSucio||!ctx||!seleccionado||(!activo&&!!actual)||(!activo&&!!seleccionado?.ctz&&!actual);
   $('editar').textContent=activo?'Cancelar':'Editar';$('editar').disabled=ocupado||detalleSucio||!ctx||(!activo&&!actual);
   ['eliminar','imprimir'].forEach(k=>$(k).disabled=!guardada||activo||ocupado||detalleSucio);
   $('detalle-ctz').setAttribute('aria-disabled',String(!guardada||ocupado));
   $('detalle-ctz').classList.toggle('ctz-inactivo',!guardada||ocupado);
   $('detalle-ctz').inert=!guardada||ocupado;
   $('agregar-item').disabled=!editable;
   $('ayuda-detalle').textContent=detalleBloqueado?'El detalle está protegido porque el expediente tiene buena pro.':tieneOfertas?'Los cambios de cantidad actualizarán los subtotales de las ofertas vinculadas.':'';
   ['formato','excel'].forEach(k=>$(k).disabled=!guardada||ocupado||detalleSucio);
   $('guardar-detalle').disabled=!editable||!detalleSucio;
   $('cancelar-detalle').disabled=!detalleSucio||ocupado;
   $('comparativo').disabled=activo||ocupado||!guardada||detalleSucio;
   $('buscar').disabled=detalleSucio||ocupado;
   document.querySelectorAll('[name=criterio]').forEach(x=>x.disabled=detalleSucio||ocupado);
   $('expediente').disabled=true;
 }
 function mostrar(q=null,nuevo=false){
   const e=seleccionado;$('expediente').value=e?.id||'';$('objeto').value=e?.objeto||'';$('denominacion').value=e?.denominacion||'';
   $('publicacion').value=nuevo?hoy():String(q?.publicacion||e?.publicacion||'').slice(0,10);
   $('fin').value=nuevo?'':String(q?.fin||e?.fin||'').slice(0,10);
   finAutomatico=nuevo;hora(nuevo?'14:00':q?.hora||e?.hora||'14:00');
   contactos.forEach(k=>$(k).value=q?.[k]||'');items=structuredClone(q?.items||[]);dibujarItems();sugerencias();
 }
 function sugerencias(){
   const lista=cache.get(seleccionado?.id)||[];
   contactos.forEach(k=>{const d=$('lista-'+k);d.replaceChildren(...lista.filter(x=>x.tipo===k).map(x=>new Option(x.valor,x.valor)));});
 }
 async function cargarContactos(e){
   if(!e)return;try{const datos=await rpc('listar_contactos_cotizaciones',{expediente_id:idDb(e)});cache.set(e.id,datos||[]);if(seleccionado?.id===e.id)sugerencias();}catch(err){if(seleccionado?.id===e.id)msg(err.message);}
 }
 function aplicarDetalle(d){
   filasDetalle=structuredClone(d.filas||[]);respaldoDetalle=structuredClone(filasDetalle);
   versionDetalle=d.version;detalleBloqueado=!!d.bloqueado;tieneOfertas=!!d.tiene_ofertas;detalleListo=true;detalleSucio=false;
   items=filasDetalle.map(({item,descripcion,unidad,cantidad})=>({item,descripcion,unidad,cantidad}));
   if(actual)actual.items=structuredClone(items);
   dibujarItems();botones();
 }
 async function cargarDetalle(e,seq){
   try{const d=await rpc('obtener_detalle_cotizacion',{expediente_id:idDb(e)});if(seq===carga&&seleccionado?.id===e.id)aplicarDetalle(d);}
   catch(err){if(seq===carga){msg(err.message);botones();}}
 }
 function marcarDetalle(){detalleSucio=true;botones();}
 function dibujarItems(){
   const b=$('items');b.replaceChildren();
   const editable=!!actual&&detalleListo&&!detalleBloqueado&&modo==='consulta'&&!ocupado;
   filasDetalle.forEach((it,i)=>{
     const tr=document.createElement('tr');
     ['item','descripcion','unidad','cantidad'].forEach(k=>{
       const td=document.createElement('td'),inp=document.createElement('input');inp.value=it[k]??'';
       inp.setAttribute('aria-label',({item:'Ítem',descripcion:'Denominación',unidad:'Unidad medida',cantidad:'Cantidad'})[k]+' '+(i+1));
       inp.disabled=!editable;
       if(k==='cantidad'){inp.type='number';inp.min='1';inp.step='1';}
       else if(k==='item'){inp.maxLength=20;inp.pattern='[A-Za-z0-9_-]+';}
       inp.oninput=()=>{it[k]=k==='cantidad'?inp.value:inp.value.toUpperCase();if(k!=='cantidad')inp.value=it[k];marcarDetalle();};
       td.append(inp);tr.append(td);
     });
     const td=document.createElement('td'),quitar=document.createElement('button');quitar.type='button';quitar.textContent='×';quitar.title='Quitar ítem';
     quitar.disabled=!editable||it.con_ofertas;quitar.onclick=()=>{filasDetalle.splice(i,1);marcarDetalle();dibujarItems();};td.append(quitar);tr.append(td);b.append(tr);
   });
   for(let i=filasDetalle.length;i<3;i++){const tr=document.createElement('tr');for(let j=0;j<5;j++)tr.append(document.createElement('td'));b.append(tr);}
 }
 async function seleccionar(e,tr){
   if(modo!=='consulta'||ocupado)return;
   if(detalleSucio){msg('Guarde o cancele los cambios del detalle antes de cambiar de expediente.');return;}
   const seq=++carga;seleccionado=e||null;actual=null;filasDetalle=[];respaldoDetalle=[];detalleListo=false;detalleBloqueado=false;tieneOfertas=false;mostrar();botones();
   $('filas').querySelectorAll('tr[tabindex]').forEach(r=>{r.classList.toggle('seleccionada',r===tr);r.setAttribute('aria-selected',String(r===tr));});
   if(!e)return;
   cargarContactos(e);
   try{const q=await rpc('obtener_cotizacion',{expediente_id:idDb(e)});if(seq!==carga||modo!=='consulta')return;actual=q;mostrar(q);botones();if(q)await cargarDetalle(e,seq);}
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
 $('editar').onclick=()=>{if(modo!=='consulta'){modo='consulta';++calculo;calculando=false;mostrar(actual);botones();msg('Cambios cancelados.');}else if(actual){modo='editar';mostrar(actual);botones();$('publicacion').focus();}};
 $('eliminar').onclick=()=>{$('confirmar').returnValue='';$('confirmar').showModal();};
 $('confirmar').onclose=async()=>{if($('confirmar').returnValue!=='si'||!actual)return;ocupado=true;botones();
   try{await rpc('eliminar_cotizacion',{expediente_id:idDb(seleccionado)});Object.assign(seleccionado,{ctz:null,fechaCtz:null,publicacion:null,fin:null,hora:null,estado:'REGISTRADO'});actual=null;ocupado=false;grilla(true);msg('Cotización eliminada.');}
   catch(err){msg(err.message);}finally{ocupado=false;botones();}
 };
 $('agregar-item').onclick=()=>{
   if(!actual||!detalleListo||detalleBloqueado||modo!=='consulta')return;
   const usados=new Set(filasDetalle.map(f=>String(f.item).toUpperCase()));let n=1;
   while(usados.has(String(n).padStart(2,'0')))n++;
   filasDetalle.push({id:null,item:String(n).padStart(2,'0'),descripcion:'',unidad:'',cantidad:'',con_ofertas:false});
   marcarDetalle();dibujarItems();$('items').querySelector('tr:nth-child('+filasDetalle.length+') input:nth-child(1)')?.focus();
 };
 $('cancelar-detalle').onclick=async()=>{
   detalleSucio=false;filasDetalle=structuredClone(respaldoDetalle);dibujarItems();botones();
   if(seleccionado)await cargarDetalle(seleccionado,carga);msg('Cambios del detalle cancelados.');
 };
 $('guardar-detalle').onclick=async()=>{
   if(!detalleSucio||!seleccionado||ocupado)return;
   if(filasDetalle.some(f=>!/^[A-Za-z0-9_-]{1,20}$/.test(String(f.item||''))||!String(f.descripcion||'').trim()||!String(f.unidad||'').trim()||!Number.isInteger(Number(f.cantidad))||Number(f.cantidad)<1)){
     msg('Complete Ítem, denominación, unidad y cantidad entera positiva.');return;
   }
   const d=$('confirmar-detalle');$('pregunta-detalle').textContent=tieneOfertas?'Este cambio actualizará los ítems vinculados a ofertas y sus subtotales. ¿Desea guardar?':'¿Desea guardar los cambios del detalle?';
   const aceptar=await new Promise(resolve=>{d.returnValue='';d.addEventListener('close',()=>resolve(d.returnValue==='si'),{once:true});d.showModal();});
   if(!aceptar)return;
   ocupado=true;botones();
   try{
     const res=await rpc('guardar_detalle_cotizacion',{expediente_id:idDb(seleccionado),p_filas:filasDetalle,p_version:versionDetalle});
     aplicarDetalle(res);msg('Detalle guardado en ExpedienteDetalle.');
   }catch(err){msg(err.message);}finally{ocupado=false;botones();dibujarItems();}
 };
 $('formato').onclick=()=>excel('Formato-requerimiento','Requerimiento',[['ÍTEM','DENOMINACIÓN','UNIDAD MEDIDA','CANTIDAD'],['','','','']]);
 $('excel').onclick=()=>excel('Requerimiento','Requerimiento',[['ÍTEM','DENOMINACIÓN','UNIDAD MEDIDA','CANTIDAD'],...filasDetalle.map(i=>[i.item,i.descripcion,i.unidad,Number(i.cantidad)])]);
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