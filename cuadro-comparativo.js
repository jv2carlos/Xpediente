(async()=>{
 const {$,hoy,corta,uid,dinero,escapar,abrir}=DisenoDocumentos;
 let ctx,exp=null,cuadro=null,ip=-1,ii=-1,modoProv='consulta',modoItem='',accionConfirmar=null;
 const claves=['ruc','razon','plazo','direccion','telefono','garantia','observacion'];
 const msg=t=>$('estado').textContent=t;
 const total=p=>cuadro.items.reduce((s,it,i)=>s+Number(it.cantidad||0)*Number(p.precios?.[i]||0),0);
 const precio=i=>cuadro.proveedores[ip]?.precios?.[i]??'';
 function guardar(){
   if(!ctx.datos.cuadros.some(c=>c.expediente_id===exp.id)){
     ctx.datos.contadorCc=(ctx.datos.contadorCc||0)+1;
     cuadro.cc='CC-'+String(ctx.datos.contadorCc).padStart(3,'0');cuadro.fecha=hoy();
     ctx.datos.cuadros.push(cuadro);
   }
   ctx.guardar();msg('Cuadro guardado en esta pestaña.');
 }
 function fichaProv(){
   const p=modoProv==='nuevo'?null:cuadro?.proveedores[ip];
   claves.forEach(k=>{$(k).value=p?.[k]??'';$(k).disabled=modoProv==='consulta';});
   $('proveedor-guardar').disabled=modoProv==='consulta';
   $('proveedor-cancelar').disabled=modoProv==='consulta';
   $('proveedor-nuevo').disabled=!cuadro;
   $('prov-editar').disabled=!p||modoProv!=='consulta';$('prov-eliminar').disabled=!p||modoProv!=='consulta';
 }
 function dibujar(){
   const items=$('items'),provs=$('proveedores');items.replaceChildren();provs.replaceChildren();
   if(!cuadro){fichaProv();return;}
   cuadro.items.forEach((it,i)=>{
     const tr=document.createElement('tr');tr.tabIndex=0;tr.classList.toggle('seleccionada',ii===i);
     [i+1,it.descripcion,it.unidad,it.cantidad,precio(i)===''?'':dinero(precio(i)),precio(i)===''?'':dinero(Number(precio(i))*Number(it.cantidad))].forEach(v=>{const td=document.createElement('td');td.textContent=v??'';tr.append(td);});
     const sel=()=>{if(modoProv!=='consulta')return;ii=i;dibujar();};tr.onclick=sel;tr.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();sel();}};items.append(tr);
   });
   for(let i=cuadro.items.length;i<4;i++){const tr=document.createElement('tr');for(let j=0;j<6;j++)tr.append(document.createElement('td'));items.append(tr);}
   cuadro.proveedores.forEach((p,i)=>{
     const tr=document.createElement('tr');tr.tabIndex=0;tr.classList.toggle('seleccionada',ip===i);
     [p.ruc,p.razon,dinero(total(p)),p.observacion].forEach(v=>{const td=document.createElement('td');td.textContent=v??'';tr.append(td);});
     const sel=()=>{if(modoProv!=='consulta'){msg('Guarde o cancele el proveedor antes de cambiar.');return;}ip=i;dibujar();fichaProv();};
     tr.onclick=sel;tr.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();sel();}};provs.append(tr);
   });
   for(let i=cuadro.proveedores.length;i<3;i++){const tr=document.createElement('tr');for(let j=0;j<4;j++)tr.append(document.createElement('td'));provs.append(tr);}
   $('item-nuevo').disabled=modoProv!=='consulta';$('item-editar').disabled=ii<0||modoProv!=='consulta';$('item-eliminar').disabled=ii<0||modoProv!=='consulta';
   fichaProv();
 }
 function seleccionarExp(){
   exp=ctx.datos.expedientes.find(e=>e.id===$('expediente').value&&ctx.permite(e.objeto));
   ip=-1;ii=-1;modoProv='consulta';
   $('objeto').value=exp?.objeto||'';$('denominacion').value=exp?.denominacion||'';
   if(!exp){cuadro=null;dibujar();return;}
   cuadro=ctx.datos.cuadros.find(c=>c.expediente_id===exp.id);
   if(!cuadro){
     const c=ctx.datos.cotizaciones.find(c=>c.expediente_id===exp.id);
     cuadro={id:uid(),expediente_id:exp.id,items:structuredClone(c?.items||[]),proveedores:[]};
   }
   if(cuadro.proveedores.length)ip=0;dibujar();
 }
 function abrirItem(m){
   if(!cuadro)return;modoItem=m;const it=m==='editar'?cuadro.items[ii]:null;
   if(m==='editar'&&!it)return;
   $('i-descripcion').value=it?.descripcion||'';$('i-unidad').value=it?.unidad||'';$('i-cantidad').value=it?.cantidad||'';
   $('i-precio').disabled=ip<0||modoProv!=='consulta';$('i-precio').value=m==='editar'?precio(ii):'';
   $('item-dialogo').showModal();
 }
 function confirmar(pregunta,accion){accionConfirmar=accion;$('pregunta').textContent=pregunta;$('confirmar').returnValue='';$('confirmar').showModal();}
 $('confirmar').onclose=()=>{if($('confirmar').returnValue==='si'&&accionConfirmar)accionConfirmar();accionConfirmar=null;};
 $('item-nuevo').onclick=()=>abrirItem('nuevo');$('item-editar').onclick=()=>abrirItem('editar');
 $('item-cancelar').onclick=()=>$('item-dialogo').close();
 $('item-form').onsubmit=e=>{
   e.preventDefault();if(!cuadro)return;
   const it={descripcion:$('i-descripcion').value.trim().toUpperCase(),unidad:$('i-unidad').value.trim().toUpperCase(),cantidad:Number($('i-cantidad').value)};
   if(!it.descripcion||!it.unidad||!(it.cantidad>0))return;
   if(modoItem==='nuevo'){cuadro.items.push(it);ii=cuadro.items.length-1;cuadro.proveedores.forEach(p=>p.precios.push(null));}
   else cuadro.items[ii]=it;
   if(ip>=0&&modoProv==='consulta')cuadro.proveedores[ip].precios[ii]=$('i-precio').value===''?null:Number($('i-precio').value);
   $('item-dialogo').close();guardar();dibujar();
 };
 $('item-eliminar').onclick=()=>{if(ii<0)return;confirmar('¿Eliminar el ítem seleccionado?',()=>{cuadro.items.splice(ii,1);cuadro.proveedores.forEach(p=>p.precios.splice(ii,1));ii=-1;guardar();dibujar();});};
 $('proveedor-nuevo').onclick=()=>{if(!cuadro)return;modoProv='nuevo';dibujar();$('ruc').focus();};
 $('prov-editar').onclick=()=>{if(ip<0)return;modoProv='editar';dibujar();$('razon').focus();};
 $('proveedor-cancelar').onclick=()=>{modoProv='consulta';dibujar();};
 $('ruc').oninput=()=>$('ruc').value=$('ruc').value.replace(/\D/g,'').slice(0,11);
 $('proveedor-form').onsubmit=e=>{
   e.preventDefault();if(!cuadro||modoProv==='consulta')return;
   const p=Object.fromEntries(claves.map(k=>[k,$(k).value.trim()]));
   p.razon=p.razon.toUpperCase();
   if(!/^\d{11}$/.test(p.ruc)||!p.razon){msg('Ingrese un RUC de 11 dígitos y la razón social.');return;}
   if(cuadro.proveedores.some((x,i)=>x.ruc===p.ruc&&(modoProv==='nuevo'||i!==ip))){msg('El RUC ya está en el cuadro.');return;}
   if(modoProv==='nuevo'){p.precios=cuadro.items.map(()=>null);cuadro.proveedores.push(p);ip=cuadro.proveedores.length-1;}
   else Object.assign(cuadro.proveedores[ip],p);
   modoProv='consulta';guardar();dibujar();
 };
 $('prov-eliminar').onclick=()=>{if(ip<0)return;confirmar('¿Eliminar el proveedor seleccionado?',()=>{cuadro.proveedores.splice(ip,1);ip=cuadro.proveedores.length?0:-1;guardar();dibujar();});};
 $('imprimir').onclick=()=>{
   if(!cuadro||!cuadro.proveedores.length){msg('Agregue al menos un proveedor para imprimir.');return;}
   const ps=cuadro.proveedores;
   const cab='<h1>CUADRO COMPARATIVO (CC)</h1><p>'+escapar(exp.expediente)+' · '+escapar(exp.objeto)+'</p><p>'+escapar(exp.denominacion)+'</p>';
   const filas=cuadro.items.map((it,i)=>'<tr><td>'+ (i+1)+'</td><td>'+escapar(it.descripcion)+'</td><td>'+escapar(it.unidad)+'</td><td>'+escapar(it.cantidad)+'</td>'+ps.map(p=>'<td>'+escapar(dinero(p.precios[i]))+'</td><td>'+escapar(p.precios[i]==null?'':dinero(Number(p.precios[i])*Number(it.cantidad)))+'</td>').join('')+'</tr>').join('');
   let salida=$('impresion-cc');if(!salida){salida=document.createElement('section');salida.id='impresion-cc';document.body.append(salida);}
   salida.innerHTML=cab+'<table><thead><tr><th>N°</th><th>Descripción</th><th>U.M.</th><th>Cant.</th>'+ps.map(p=>'<th colspan="2">'+escapar(p.razon)+' · '+escapar(p.ruc)+'</th>').join('')+'</tr><tr><th></th><th></th><th></th><th></th>'+ps.map(()=>'<th>P.U.</th><th>Subtotal</th>').join('')+'</tr></thead><tbody>'+filas+'<tr><th colspan="4">Total</th>'+ps.map(p=>'<th colspan="2">'+escapar(dinero(total(p)))+'</th>').join('')+'</tr></tbody></table>';
   window.print();
 };
 $('expediente').onchange=seleccionarExp;
 ['item-nuevo','item-editar','item-eliminar','prov-editar','prov-eliminar','imprimir','proveedor-nuevo'].forEach(k=>$(k).type='button');
 try{
   ctx=await abrir('cotizaciones');if(!ctx)return;
   const ids=new Set(ctx.datos.cotizaciones.map(c=>c.expediente_id));
   const exps=ctx.datos.expedientes.filter(e=>ids.has(e.id)&&ctx.permite(e.objeto));
   exps.forEach(e=>$('expediente').add(new Option(e.expediente,e.id)));
   const elegido=new URLSearchParams(location.search).get('exp');if(exps.some(e=>e.id===elegido))$('expediente').value=elegido;
   else if(exps.length===1)$('expediente').value=exps[0].id;
   seleccionarExp();msg(exps.length?'Seleccione un expediente para trabajar el cuadro.':'Primero registre una cotización de prueba.');
 }catch(e){msg(e.message);}
})();