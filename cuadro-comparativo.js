(async()=>{
 const {$,dinero,escapar,abrir}=DisenoDocumentos;
 let ctx,exp=null,ctz=null,cuadro=null,ip=-1,ii=-1,modoProv='consulta',modoItem='',accionConfirmar=null,ocupado=false;
 const claves=['ruc','razon','plazo','direccion','telefono','garantia','observacion'];
 const msg=t=>$('estado').textContent=t;
 const idDb=e=>Number(e.id.replace('db:',''));
 async function rpc(nombre,params){const {data,error}=await conectarSupabase().rpc(nombre,{token:sessionStorage.getItem('xped-perfil'),...params});if(error)throw Error(error.message||'No se pudo guardar el cuadro.');return data;}
 const total=p=>(cuadro?.items||[]).reduce((s,it,i)=>s+Number(it.cantidad||0)*Number(p.precios?.[i]||0),0);
 const precio=i=>cuadro?.proveedores?.[ip]?.precios?.[i]??'';
 function fichaProv(){
   const p=modoProv==='nuevo'?null:cuadro?.proveedores?.[ip];
   claves.forEach(k=>{$(k).value=p?.[k]??'';$(k).disabled=modoProv==='consulta'||ocupado;});
   $('proveedor-guardar').disabled=modoProv==='consulta'||ocupado;$('proveedor-cancelar').disabled=modoProv==='consulta'||ocupado;
   $('proveedor-nuevo').disabled=!cuadro||modoProv!=='consulta'||ocupado;
   $('prov-editar').disabled=!p||modoProv!=='consulta'||ocupado;$('prov-eliminar').disabled=!p||modoProv!=='consulta'||ocupado;
 }
 function dibujar(){
   const items=$('items'),provs=$('proveedores');items.replaceChildren();provs.replaceChildren();
   if(!cuadro){fichaProv();return;}
   cuadro.items.forEach((it,i)=>{
     const tr=document.createElement('tr');tr.tabIndex=0;tr.classList.toggle('seleccionada',ii===i);
     [i+1,it.descripcion,it.unidad,it.cantidad,precio(i)===''?'':dinero(precio(i)),precio(i)===''?'':dinero(Number(precio(i))*Number(it.cantidad))].forEach(v=>{const td=document.createElement('td');td.textContent=v??'';tr.append(td);});
     const sel=()=>{if(modoProv!=='consulta'||ocupado)return;ii=i;dibujar();};tr.onclick=sel;tr.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();sel();}};items.append(tr);
   });
   for(let i=cuadro.items.length;i<4;i++){const tr=document.createElement('tr');for(let j=0;j<6;j++)tr.append(document.createElement('td'));items.append(tr);}
   cuadro.proveedores.forEach((p,i)=>{
     const tr=document.createElement('tr');tr.tabIndex=0;tr.classList.toggle('seleccionada',ip===i);
     [p.ruc,p.razon,dinero(total(p)),p.observacion].forEach(v=>{const td=document.createElement('td');td.textContent=v??'';tr.append(td);});
     const sel=()=>{if(modoProv!=='consulta'||ocupado){msg('Guarde o cancele el proveedor antes de cambiar.');return;}ip=i;dibujar();};
     tr.onclick=sel;tr.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();sel();}};provs.append(tr);
   });
   for(let i=cuadro.proveedores.length;i<3;i++){const tr=document.createElement('tr');for(let j=0;j<4;j++)tr.append(document.createElement('td'));provs.append(tr);}
   $('item-nuevo').disabled=modoProv!=='consulta'||ocupado;$('item-editar').disabled=ii<0||modoProv!=='consulta'||ocupado;
   $('item-eliminar').disabled=ii<0||modoProv!=='consulta'||ocupado;$('imprimir').disabled=!cuadro.proveedores.length||ocupado||modoProv!=='consulta';
   $('expediente').disabled=ocupado||modoProv!=='consulta';fichaProv();
 }
 async function cargar(){
   exp=ctx.datos.expedientes.find(e=>e.id===$('expediente').value&&ctx.permite(e.objeto));ip=-1;ii=-1;modoProv='consulta';cuadro=null;ctz=null;
   $('objeto').value=exp?.objeto||'';$('denominacion').value=exp?.denominacion||'';
   if(!exp){dibujar();return;}
   ctz=await rpc('obtener_cotizacion',{expediente_id:idDb(exp)});
   if(!ctz){msg('Primero guarde la cotización.');dibujar();return;}
   cuadro=await rpc('obtener_cuadro_cotizacion',{expediente_id:idDb(exp)})||{expediente_id:exp.id,items:structuredClone(ctz.items),proveedores:[]};
   if(cuadro.proveedores.length)ip=0;dibujar();msg(cuadro.cc?'Cuadro N° '+cuadro.cc:'Cotización disponible para el cuadro.');
 }
 async function guardar(){
   if(ocupado)return false;ocupado=true;dibujar();
   try{
     if(JSON.stringify(cuadro.items)!==JSON.stringify(ctz.items)){
       ctz=await rpc('guardar_cotizacion',{expediente_id:idDb(exp),datos:{...ctz,items:cuadro.items}});
       cuadro.items=structuredClone(ctz.items);
     }
     const result=await rpc('guardar_cuadro_cotizacion',{expediente_id:idDb(exp),datos:{proveedores:cuadro.proveedores}});
     cuadro=result;msg('Cuadro comparativo guardado.');return true;
   }catch(err){msg(err.message);try{await cargar();}catch{}return false;}
   finally{ocupado=false;dibujar();}
 }
 function abrirItem(m){
   if(!cuadro||ocupado)return;modoItem=m;const it=m==='editar'?cuadro.items[ii]:null;if(m==='editar'&&!it)return;
   $('i-descripcion').value=it?.descripcion||'';$('i-unidad').value=it?.unidad||'';$('i-cantidad').value=it?.cantidad||'';
   $('i-precio').disabled=ip<0;$('i-precio').value=m==='editar'?precio(ii):'';
   $('item-dialogo').showModal();
 }
 function confirmar(pregunta,accion){accionConfirmar=accion;$('pregunta').textContent=pregunta;$('confirmar').returnValue='';$('confirmar').showModal();}
 $('confirmar').onclose=()=>{if($('confirmar').returnValue==='si'&&accionConfirmar)accionConfirmar();accionConfirmar=null;};
 $('item-nuevo').onclick=()=>abrirItem('nuevo');$('item-editar').onclick=()=>abrirItem('editar');
 $('item-cancelar').onclick=()=>$('item-dialogo').close();
 $('item-form').onsubmit=async e=>{
   e.preventDefault();if(!cuadro)return;
   const it={...(modoItem==='editar'?cuadro.items[ii]:{}),descripcion:$('i-descripcion').value.trim().toUpperCase(),unidad:$('i-unidad').value.trim().toUpperCase(),cantidad:Number($('i-cantidad').value)};
   if(!it.descripcion||!it.unidad||!Number.isInteger(it.cantidad)||it.cantidad<1)return;
   if(modoItem==='nuevo'){cuadro.items.push(it);ii=cuadro.items.length-1;cuadro.proveedores.forEach(p=>p.precios.push(null));}else cuadro.items[ii]=it;
   if(ip>=0)cuadro.proveedores[ip].precios[ii]=$('i-precio').value===''?null:Number($('i-precio').value);
   $('item-dialogo').close();await guardar();
 };
 $('item-eliminar').onclick=()=>{if(ii<0)return;confirmar('¿Eliminar el ítem seleccionado?',async()=>{cuadro.items.splice(ii,1);cuadro.proveedores.forEach(p=>p.precios.splice(ii,1));ii=-1;await guardar();});};
 $('proveedor-nuevo').onclick=()=>{if(!cuadro)return;modoProv='nuevo';dibujar();$('ruc').focus();};
 $('prov-editar').onclick=()=>{if(ip<0)return;modoProv='editar';dibujar();$('razon').focus();};
 $('proveedor-cancelar').onclick=()=>{modoProv='consulta';dibujar();};
 $('ruc').oninput=()=>$('ruc').value=$('ruc').value.replace(/\D/g,'').slice(0,11);
 $('proveedor-form').onsubmit=async e=>{
   e.preventDefault();if(!cuadro||modoProv==='consulta'||ocupado)return;
   const p=Object.fromEntries(claves.map(k=>[k,$(k).value.trim()]));p.razon=p.razon.toUpperCase();
   if(!/^\d{11}$/.test(p.ruc)||!p.razon){msg('Ingrese un RUC de 11 dígitos y la razón social.');return;}
   if(cuadro.proveedores.some((x,i)=>x.ruc===p.ruc&&(modoProv==='nuevo'||i!==ip))){msg('El RUC ya está en el cuadro.');return;}
   if(modoProv==='nuevo'){p.precios=cuadro.items.map(()=>null);cuadro.proveedores.push(p);ip=cuadro.proveedores.length-1;}else Object.assign(cuadro.proveedores[ip],p);
   modoProv='consulta';await guardar();
 };
 $('prov-eliminar').onclick=()=>{if(ip<0)return;confirmar('¿Eliminar el proveedor seleccionado?',async()=>{cuadro.proveedores.splice(ip,1);ip=cuadro.proveedores.length?0:-1;await guardar();});};
 $('imprimir').onclick=()=>{
   if(!cuadro?.proveedores.length)return;const ps=cuadro.proveedores;
   const filas=cuadro.items.map((it,i)=>'<tr><td>'+(i+1)+'</td><td>'+escapar(it.descripcion)+'</td><td>'+escapar(it.unidad)+'</td><td>'+escapar(it.cantidad)+'</td>'+ps.map(p=>'<td>'+escapar(dinero(p.precios[i]))+'</td><td>'+escapar(p.precios[i]==null?'':dinero(Number(p.precios[i])*Number(it.cantidad)))+'</td>').join('')+'</tr>').join('');
   let salida=$('impresion-cc');if(!salida){salida=document.createElement('section');salida.id='impresion-cc';document.body.append(salida);}
   salida.innerHTML='<h1>CUADRO COMPARATIVO (CC)</h1><p>'+escapar(exp.expediente)+' · '+escapar(exp.objeto)+'</p><p>'+escapar(exp.denominacion)+'</p><table><thead><tr><th>N°</th><th>Descripción</th><th>U.M.</th><th>Cant.</th>'+ps.map(p=>'<th colspan="2">'+escapar(p.razon)+' · '+escapar(p.ruc)+'</th>').join('')+'</tr><tr><th></th><th></th><th></th><th></th>'+ps.map(()=>'<th>P.U.</th><th>Subtotal</th>').join('')+'</tr></thead><tbody>'+filas+'<tr><th colspan="4">Total</th>'+ps.map(p=>'<th colspan="2">'+escapar(dinero(total(p)))+'</th>').join('')+'</tr></tbody></table>';window.print();
 };
 $('expediente').onchange=()=>cargar().catch(e=>msg(e.message));
 ['item-nuevo','item-editar','item-eliminar','prov-editar','prov-eliminar','imprimir','proveedor-nuevo'].forEach(k=>$(k).type='button');
 try{
   ctx=await abrir('cotizaciones');if(!ctx)return;
   const exps=ctx.datos.expedientes.filter(e=>e.ctz&&ctx.permite(e.objeto));
   exps.forEach(e=>$('expediente').add(new Option(e.expediente,e.id)));
   const elegido=new URLSearchParams(location.search).get('exp');if(exps.some(e=>e.id===elegido))$('expediente').value=elegido;else if(exps.length===1)$('expediente').value=exps[0].id;
   if($('expediente').value)await cargar();else{fichaProv();msg(exps.length?'Seleccione un expediente.':'Primero guarde una cotización.');}
 }catch(e){msg(e.message);}
})();