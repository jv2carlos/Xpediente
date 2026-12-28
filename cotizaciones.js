(async()=>{
 const {$,hoy,normal,abrir}=DisenoDocumentos;
 let ctx,seleccionado=null,actual=null,modo='consulta',items=[],carga=0,ocupado=false,finAutomatico=true,campoContacto='',calculo=0,calculando=false;
 const contactos=['correos','telefonos','contacto'],cache=new Map();
 let turnoContactos=0;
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
   const activo=modo!=='consulta',guardada=!!actual,editable=activo&&!detalleBloqueado&&!ocupado;
   ['publicacion','fin','hora',...contactos].forEach(k=>$(k).disabled=!activo||ocupado);
   document.querySelectorAll('[data-campo]').forEach(b=>b.disabled=!seleccionado||ocupado);
   $('nuevo').textContent=activo?'Guardar':'Nuevo';$('nuevo').disabled=ocupado||calculando||!ctx||!seleccionado||(!activo&&!!actual)||(!activo&&!!seleccionado?.ctz&&!actual);
   $('editar').textContent=activo?'Cancelar':'Editar';$('editar').disabled=ocupado||!ctx||(!activo&&(!actual||!detalleListo));
   ['eliminar','imprimir'].forEach(k=>$(k).disabled=!guardada||activo||ocupado);
   $('detalle-ctz').setAttribute('aria-disabled',String((!guardada&&!activo)||ocupado));
   $('detalle-ctz').classList.toggle('ctz-inactivo',(!guardada&&!activo)||ocupado);
   $('detalle-ctz').inert=(!guardada&&!activo)||ocupado;
   $('agregar-item').disabled=!editable;
   $('ayuda-detalle').textContent=detalleBloqueado?'El detalle está protegido porque el expediente tiene buena pro.':tieneOfertas?'Los cambios de cantidad actualizarán los subtotales de las ofertas vinculadas.':'';
   $('formato').disabled=(!guardada&&!activo)||ocupado;
   $('excel').disabled=!editable;
   $('comparativo').disabled=activo||ocupado||!guardada;
   $('buscar').disabled=activo||ocupado;
   document.querySelectorAll('[name=criterio]').forEach(x=>x.disabled=activo||ocupado);
   $('expediente').disabled=true;
 }
 function mostrar(q=null,nuevo=false){
   const e=seleccionado;$('expediente').value=e?.id||'';$('objeto').value=e?.objeto||'';$('denominacion').value=e?.denominacion||'';
   $('publicacion').value=nuevo?hoy():String(q?.publicacion||e?.publicacion||'').slice(0,10);
   $('fin').value=nuevo?'':String(q?.fin||e?.fin||'').slice(0,10);
   finAutomatico=nuevo;hora(nuevo?'14:00':q?.hora||e?.hora||'14:00');
   items=structuredClone(q?.items||[]);dibujarItems();sugerencias(q||{});
 }
 function sugerencias(valores){
   const lista=cache.get(seleccionado?.id)||[];
   for(const k of contactos){
     const campo=$(k), elegido=valores ? valores[k]||'' : campo.value;
     const opciones=lista.filter(x=>x.tipo===k).map(x=>x.valor);
     // Conservar el dato de la cotización aunque ya no esté en el directorio.
     if(elegido&&!opciones.includes(elegido))opciones.unshift(elegido);
     campo.replaceChildren(...opciones.map(v=>new Option(v,v)));
     campo.value=elegido;
     $('impreso-'+k).textContent=elegido;
   }
 }
 for(const k of contactos){
   $(k).onchange=()=>$('impreso-'+k).textContent=$(k).value;
   $(k).onkeydown=ev=>{
     if(ev.key==='Delete'||ev.key==='Backspace'){
       ev.preventDefault();$(k).selectedIndex=-1;$(k).onchange();
     }
   };
 }
 async function cargarContactos(e){
   if(!e)return;
   const turno=++turnoContactos;
   try{
     const datos=await rpc('listar_contactos_cotizaciones',{expediente_id:idDb(e)});
     if(turno!==turnoContactos||seleccionado?.id!==e.id)return;
     cache.clear();cache.set(e.id,datos||[]);sugerencias();
     return true;
   }catch(err){if(turno===turnoContactos)msg(err.message);return false;}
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
   const editable=modo!=='consulta'&&!detalleBloqueado&&!ocupado;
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
   if(modo!=='consulta'||ocupado){if(modo!=='consulta')msg('Guarde o cancele los cambios antes de cambiar de expediente.');return;}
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
     [e.expediente,e.denominacion,e.objeto,corta(e.fecha),e.ctz,corta(e.fechaCtz),corta(e.publicacion),corta(e.fin),String(e.hora||'').slice(0,5),e.cuadro,corta(e.fechaCuadro),e.estado,corta(e.fechaEstado),e.usuario].forEach(v=>{const td=document.createElement('td');td.textContent=v??'';tr.append(td);});
     tr.onclick=()=>seleccionar(e,tr);
     tr.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();tr.click();}else if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){ev.preventDefault();const n=ev.key==='ArrowDown'?tr.nextElementSibling:tr.previousElementSibling;if(n?.tabIndex===0){n.focus();n.click();}}};
     b.append(tr);if(e.id===seleccionado?.id)elegida=tr;
   });
   if(!elegida&&rows.length)elegida=b.firstElementChild;
   if(modo==='consulta')seleccionar(elegida?rows[Array.from(b.children).indexOf(elegida)]:null,elegida);
   for(let i=rows.length;i<4;i++){const tr=document.createElement('tr');for(let j=0;j<14;j++)tr.append(document.createElement('td'));b.append(tr);}
   if(enfocar&&elegida)elegida.focus({preventScroll:true});
 }
 function confirmarGuardar(){
   const d=$('confirmar-guardar');return new Promise(resolve=>{d.returnValue='';d.addEventListener('close',()=>resolve(d.returnValue==='si'),{once:true});d.showModal();});
 }
 $('publicacion').onchange=()=>{if(finAutomatico)calcularFin();};
 $('fin').onchange=()=>{finAutomatico=false;++calculo;calculando=false;botones();};
 $('nuevo').onclick=async()=>{
   if(ocupado||!seleccionado)return;
   if(modo==='consulta'){
     if(actual)return;modo='nuevo';++carga;filasDetalle=[];respaldoDetalle=[];versionDetalle='';detalleListo=true;detalleSucio=false;detalleBloqueado=false;tieneOfertas=false;
     mostrar(null,true);botones();calcularFin();$('publicacion').focus();return;
   }
   if(filasDetalle.some(f=>!/^[A-Za-z0-9_-]{1,20}$/.test(String(f.item||''))||!String(f.descripcion||'').trim()||!String(f.unidad||'').trim()||!Number.isInteger(Number(f.cantidad))||Number(f.cantidad)<1)){
     msg('Complete Ítem, denominación, unidad y cantidad entera positiva.');return;}
   if(new Set(filasDetalle.map(f=>String(f.item).toUpperCase())).size!==filasDetalle.length){msg('Los números de ítem no deben repetirse.');return;}
   if(!$('ficha').reportValidity()||$('fin').value<$('publicacion').value){msg('Revise las fechas de publicación y fin.');return;}
   $('pregunta-guardar').textContent=modo==='editar'&&detalleSucio&&tieneOfertas?'Los cambios de cantidad actualizarán los subtotales de las ofertas vinculadas. ¿Desea guardar la cotización?':'¿Desea guardar la cotización generada?';
   if(!await confirmarGuardar())return;
   ocupado=true;botones();dibujarItems();
   try{
     const nueva=!actual;
     const q=await rpc('guardar_cotizacion_con_detalle',{expediente_id:idDb(seleccionado),datos:{publicacion:$('publicacion').value,fin:$('fin').value,hora:$('hora').value,
       correos:$('correos').value.trim(),telefonos:$('telefonos').value.trim(),contacto:$('contacto').value.trim()},
       p_filas:filasDetalle,p_version:versionDetalle||null,p_cambio:detalleSucio});
     actual=q;seleccionado.ctz=q.ctz;seleccionado.fechaCtz=q.fecha_ctz;seleccionado.publicacion=q.publicacion;seleccionado.fin=q.fin;seleccionado.hora=q.hora;
     if(nueva){seleccionado.estado='COTIZADO';seleccionado.fechaEstado=q.fecha_ctz;}
     modo='consulta';detalleSucio=false;ocupado=false;grilla(true);msg('Cotización guardada.');
   }catch(err){msg(err.message);}finally{ocupado=false;botones();dibujarItems();}
 };
 $('editar').onclick=()=>{
   if(modo!=='consulta'){modo='consulta';++calculo;calculando=false;detalleSucio=false;filasDetalle=structuredClone(respaldoDetalle);
     if(!actual){filasDetalle=[];detalleListo=false;}mostrar(actual);botones();msg('Cambios cancelados.');}
   else if(actual&&detalleListo){modo='editar';mostrar(actual);botones();$('publicacion').focus();}
 };
 $('eliminar').onclick=()=>{$('confirmar').returnValue='';$('confirmar').showModal();};
 $('confirmar').onclose=async()=>{if($('confirmar').returnValue!=='si'||!actual)return;ocupado=true;botones();
   try{await rpc('eliminar_cotizacion',{expediente_id:idDb(seleccionado)});Object.assign(seleccionado,{ctz:null,fechaCtz:null,publicacion:null,fin:null,hora:null,estado:'REGISTRADO'});actual=null;ocupado=false;grilla(true);msg('Cotización eliminada.');}
   catch(err){msg(err.message);}finally{ocupado=false;botones();}
 };
 $('agregar-item').onclick=()=>{
   if(modo==='consulta'||detalleBloqueado||ocupado)return;
   const usados=new Set(filasDetalle.map(f=>String(f.item).toUpperCase()));let n=1;
   while(usados.has(String(n).padStart(2,'0')))n++;
   filasDetalle.push({id:null,item:String(n).padStart(2,'0'),descripcion:'',unidad:'',cantidad:'',con_ofertas:false});
   marcarDetalle();dibujarItems();$('items').querySelector('tr:nth-child('+filasDetalle.length+') input')?.focus();
 };
 const columnas=['ÍTEM','DENOMINACIÓN','UNIDAD MEDIDA','CANTIDAD'];
 const archivo=$('archivo-items');
 $('formato').onclick=async()=>{
   if(!window.ExcelJS)return msg('Espere a que cargue Excel y vuelva a intentarlo.');
   try{
     const libro=new ExcelJS.Workbook();
     const hoja=libro.addWorksheet('Requerimiento',{views:[{state:'frozen',ySplit:1}]});
     const titulo=hoja.addRow(columnas);titulo.height=24;
     titulo.eachCell(c=>{
       c.font={bold:true,color:{argb:'FFFFFFFF'}};
       c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF795D9E'}};
       c.alignment={horizontal:'center',vertical:'middle'};
     });
     [15,75,24,16].forEach((ancho,i)=>hoja.getColumn(i+1).width=ancho);
     hoja.getColumn(1).numFmt='@';
     hoja.dataValidations.add('D2:D501',{type:'whole',operator:'between',formulae:[1,999999999],showErrorMessage:true,error:'Ingrese una cantidad entera positiva.'});
     const url=URL.createObjectURL(new Blob([await libro.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
     const enlace=document.createElement('a');enlace.href=url;enlace.download='Formato-requerimiento.xlsx';enlace.click();
     setTimeout(()=>URL.revokeObjectURL(url),30000);
   }catch{msg('No se pudo generar el formato Excel.');}
 };
 $('excel').onclick=()=>archivo.click();
 archivo.onchange=async()=>{
   const fichero=archivo.files[0];archivo.value='';
   if(!fichero||modo==='consulta'||ocupado||detalleBloqueado)return;
   if(!window.ExcelJS)return msg('Espere a que cargue Excel y vuelva a intentarlo.');
   if(!/\.xlsx$/i.test(fichero.name)||fichero.size>5*1024*1024)return msg('Seleccione un archivo .xlsx de hasta 5 MB.');
   ocupado=true;botones();dibujarItems();msg('Leyendo requerimiento…');
   try{
     const libro=new ExcelJS.Workbook();
     try{await libro.xlsx.load(await fichero.arrayBuffer());}catch{throw Error('No se pudo leer el archivo .xlsx.');}
     const hoja=libro.getWorksheet('Requerimiento')||libro.worksheets[0];
     const texto=celda=>celda.text.trim().toLocaleUpperCase('es-PE');
     const clave=v=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ');
     if(!hoja||columnas.some((c,i)=>clave(texto(hoja.getRow(1).getCell(i+1)))!==clave(c)))
       throw Error('Use las columnas del formato en orden: '+columnas.join(', ')+'.');
     const nuevos=[],usados=new Set(filasDetalle.map(f=>String(f.item).toUpperCase()));
     hoja.eachRow((fila,n)=>{
       if(n===1)return;
       const celdas=columnas.map((_,i)=>fila.getCell(i+1));
       const [item,descripcion,unidad,cantidad]=celdas.map(texto);
       if(!item&&!descripcion&&!unidad&&!cantidad)return;
       if(filasDetalle.length+nuevos.length>=500)throw Error('Se permiten hasta 500 ítems por cotización.');
       if(celdas.some(c=>c.formula||c.value instanceof Date||c.value?.error))throw Error('Fila '+n+': use valores sin fórmulas, errores ni fechas.');
       if(!/^[A-Z0-9_-]{1,20}$/.test(item)||!descripcion||!unidad||!/^\d{1,9}$/.test(cantidad)||Number(cantidad)<1)
         throw Error('Fila '+n+': complete ítem, denominación, unidad de medida y cantidad entera positiva.');
       if(usados.has(item))throw Error('Fila '+n+': el ítem '+item+' está repetido.');
       usados.add(item);nuevos.push({id:null,item,descripcion,unidad,cantidad:Number(cantidad),con_ofertas:false});
     });
     if(!nuevos.length)throw Error('Complete el formato desde la segunda fila.');
     filasDetalle.push(...nuevos);marcarDetalle();
     msg('Ítems agregados: '+nuevos.length+'. Revise el detalle y pulse Guardar para registrar la cotización.');
   }catch(err){msg(err.message);}
   finally{ocupado=false;botones();dibujarItems();}
 };

 $('imprimir').onclick=()=>window.print();
 $('comparativo').onclick=()=>{if(actual)location.href='./cuadro-comparativo.html?exp='+encodeURIComponent(actual.expediente_id);};
 const dlg=$('contacto-dialogo'), valor=$('contacto-valor'), aviso=$('ct-aviso');
 const nombres={correos:'Correo destino',telefonos:'Número de contacto',contacto:'Nombre de contacto'};
 let elegido=null, accion='', procesando=false;
 function controlesContacto(){
   valor.readOnly=!accion||procesando;
   $('ct-nuevo').disabled=procesando||!!accion;
   $('ct-guardar').disabled=procesando||!accion;
   $('ct-guardar').textContent=accion==='editar'?'Actualizar':'Guardar';
   $('ct-editar').disabled=$('ct-eliminar').disabled=procesando||!!accion||!elegido;
   $('ct-usar').disabled=procesando||!!accion||!elegido||modo==='consulta';
   $('ct-cerrar').disabled=procesando;
   $('ct-cerrar').textContent=accion?'Cancelar':'Cerrar';
   $('ct-filas').inert=procesando||!!accion;
 }
 function pintarContactos(preferido){
   const lista=(cache.get(seleccionado.id)||[]).filter(x=>x.tipo===campoContacto);
   const cuerpo=$('ct-filas');cuerpo.replaceChildren();
   elegido=lista.find(x=>x.valor===preferido)||lista[0]||null;
   valor.value=elegido?.valor||'';
   lista.forEach((item,i)=>{
     const tr=cuerpo.insertRow();tr.tabIndex=0;
     tr.insertCell().textContent=i+1;tr.insertCell().textContent=item.valor;
     tr.classList.toggle('seleccionada',item===elegido);
     tr.onclick=()=>{
       cuerpo.querySelector('.seleccionada')?.classList.remove('seleccionada');
       tr.classList.add('seleccionada');elegido=item;valor.value=item.valor;controlesContacto();
     };
     tr.ondblclick=()=>$('ct-usar').click();
     tr.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();tr.click();}};
   });
   cuerpo.querySelector('.seleccionada')?.scrollIntoView({block:'nearest'});
   aviso.textContent=lista.length?lista.length+' registro(s)':'Pulse Nuevo para agregar el primer registro.';
   controlesContacto();
 }
 document.querySelectorAll('[data-campo]').forEach(b=>{
   b.title='Gestionar '+nombres[b.dataset.campo].toLowerCase();
   b.setAttribute('aria-label',b.title);
   b.onclick=async()=>{
     campoContacto=b.dataset.campo;accion='';elegido=null;procesando=true;
     $('contacto-titulo').textContent='GESTIONAR '+nombres[campoContacto].toUpperCase();
     $('contacto-etiqueta').textContent=$('ct-columna').textContent=nombres[campoContacto];
     valor.value='';$('ct-filas').replaceChildren();aviso.textContent='Cargando…';
     controlesContacto();dlg.showModal();
     const ok=await cargarContactos(seleccionado);procesando=false;
     if(!ok){dlg.close();return;}
     pintarContactos($(campoContacto).value);
   };
 });
 function iniciarContacto(tipo){
   accion=tipo;valor.value=tipo==='editar'?elegido.valor:'';
   aviso.textContent='';controlesContacto();valor.focus();valor.select();
 }
 $('ct-nuevo').onclick=()=>iniciarContacto('nuevo');
 $('ct-editar').onclick=()=>iniciarContacto('editar');
 $('ct-cerrar').onclick=()=>{
   if(!accion)return dlg.close();
   accion='';pintarContactos(elegido?.valor);
 };
 dlg.oncancel=e=>{e.preventDefault();$('ct-cerrar').click();};
 $('ct-usar').onclick=()=>{$(campoContacto).value=elegido.valor;$(campoContacto).onchange();dlg.close();$(campoContacto).focus();};
 async function modificarContacto(tipo){
   if(procesando||!tipo)return;
   const texto=valor.value.trim(), anterior=elegido?.valor;
   if(tipo!=='eliminar'&&!texto){aviso.textContent='Ingrese un valor.';valor.focus();return;}
   $('pregunta-guardar').textContent=tipo==='eliminar'?'¿Desea eliminar «'+anterior+'» de su lista?':'¿Desea guardar «'+texto+'» en su lista?';
   if(!await confirmarGuardar())return;
   procesando=true;controlesContacto();
   try{
     const datos=await rpc('gestionar_contacto_ctz',{expediente_id:idDb(seleccionado),tipo:campoContacto,accion:tipo,
       registro:tipo==='nuevo'?null:elegido.id,anterior:tipo==='nuevo'?null:anterior,valor:tipo==='eliminar'?null:texto});
     cache.clear();cache.set(seleccionado.id,datos);
     const valores=Object.fromEntries(contactos.map(k=>[k,$(k).value]));
     if(modo!=='consulta' && (tipo==='nuevo'||$(campoContacto).value===anterior)){
       valores[campoContacto]=tipo==='eliminar'?'':texto;
     }
     sugerencias(valores);
     accion='';pintarContactos(tipo==='eliminar'?null:texto);
     aviso.textContent=tipo==='eliminar'?'Registro eliminado.':'Registro guardado.';
   }catch(err){aviso.textContent=err.message;}
   finally{procesando=false;controlesContacto();}
 }
 $('contacto-form').onsubmit=e=>{e.preventDefault();modificarContacto(accion);};
 $('ct-eliminar').onclick=()=>modificarContacto('eliminar');

 $('buscar').oninput=()=>{if(ctx&&modo==='consulta')grilla();};document.querySelectorAll('[name=criterio]').forEach(b=>b.onchange=()=>{if(ctx&&modo==='consulta')grilla();});
 $('ficha').onsubmit=e=>e.preventDefault();
 try{ctx=await abrir('cotizaciones');if(!ctx)return;$('expediente').replaceChildren(new Option('Seleccione',''),...ctx.datos.expedientes.map(e=>new Option(e.expediente,e.id)));grilla(true);msg(ctx.datos.expedientes.length+' expedientes disponibles.');}
 catch(err){msg(err.message);}
})();