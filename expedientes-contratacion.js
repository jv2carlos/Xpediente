(async()=>{
 const {$,hoy,corta,iso,normal,dinero}=DisenoDocumentos;
 const db=conectarSupabase(),token=sessionStorage.getItem('xped-perfil');
 const grid=$('contenedor-grid'),body=$('filas');
 const porAreas=new URLSearchParams(location.search).get('vista')==='areas';
 const tabla=body.closest('table');
 if(porAreas){
   document.title='Expedientes x Áreas · Xpediente';
   document.querySelector('h1').textContent='EXPEDIENTES X ÁREAS';
   document.querySelector('.nota').textContent='Expedientes de la entidad según los objetos autorizados para su usuario.';
   tabla.classList.add('por-areas');
   for(const fila of [tabla.querySelector('colgroup'),tabla.tHead.rows[0]]){
     Array.from(fila.children).slice(8,11).forEach(c=>c.remove());
   }
   tabla.querySelector('colgroup').children[1].style.width='34%';
 }
 let registros=[],actual=null,modo='consulta',listo=false,ocupado=false;
 const msg=t=>$('estado').textContent=t;
 async function operar(accion,registro_id=null,datos={}){
   const {data,error}=await db.rpc(porAreas?'operar_expedientes_areas':'operar_expedientes_contratacion',{token,accion,registro_id,datos});
   if(error)throw error;return data;
 }
 function errorTexto(e){
   if(e?.code==='42501')return 'Acceso denegado o sesión vencida. Vuelva a iniciar sesión.';
   if(e?.code==='23505')return 'Ya existe ese número de expediente en la entidad.';
   if(e?.code==='23503')return 'El expediente tiene registros vinculados y no se puede eliminar o renumerar.';
   if(e?.code==='P0002')return 'El expediente ya no existe o no pertenece a la entidad.';
   return e?.message||'No se pudo completar la operación. Intente nuevamente.';
 }
 const map=r=>({id:r.Id,expediente:String(r.EXP),denominacion:r.DENOMINACION,objeto:r.OBJETO,
   fecha:r.FECHA_EXP,ctz:r.CTZ,fechaCtz:r.FECHA_CTZ,fin:r.FECHA_FIN,cuadro:r.CUADRO_C,fechaCuadro:r.FECHA_CC,
   ruc:r.RUC,razon:r.RAZON_SOCIAL,monto:r.MONTO_BP,estado:r.ESTADO,fechaEstado:r.FECHA_ESTADO,usuario:r.USER});
 function ficha(r){
   for(const k of ['expediente','objeto','denominacion'])$(k).value=r?.[k]||'';
   $('fecha').value=corta(r?.fecha);$('fecha-calendario').value=r?.fecha||'';$('fecha').setCustomValidity('');
 }
 function pintar(){
   const activo=modo!=='consulta';
   ['expediente','objeto','fecha','fecha-calendario','abrir-fecha','denominacion'].forEach(k=>$(k).disabled=!activo||ocupado);
   $('nuevo').disabled=!listo||ocupado;$('nuevo').textContent=activo?'Guardar':'Nuevo';
   $('nuevo').classList.toggle('guardando',activo);
   $('editar').disabled=!listo||ocupado||(!activo&&!actual);$('editar').textContent=activo?'Cancelar':'Editar';
   $('eliminar').disabled=!listo||ocupado||activo||!actual;
 }
 function seleccionar(r,tr){
   if(modo!=='consulta'||ocupado)return;
   actual=r;ficha(r);
   body.querySelectorAll('tr[data-id]').forEach(x=>{
     const sel=x===tr;x.classList.toggle('seleccionada',sel);x.setAttribute('aria-selected',String(sel));
   });pintar();
 }
 function resumirEstados(lista){
   const conteo=new Map(['REGISTRADO','COTIZADO','CUADRO_C','BUENA PRO'].map(estado=>[estado,0]));
   for(const r of lista){
     const estado=String(r.estado||'').trim().toUpperCase()||'SIN ESTADO';
     conteo.set(estado,(conteo.get(estado)||0)+1);
   }
   const cuerpo=$('conteo-estados');
   cuerpo.replaceChildren();
   for(const [estado,n] of conteo){
     const fila=cuerpo.insertRow();
     const titulo=fila.insertCell();
     titulo.dataset.estado=estado;
     titulo.textContent=estado;
     fila.insertCell().textContent=n;
     fila.insertCell().textContent=(lista.length?100*n/lista.length:0).toFixed(2)+'%';
   }
   $('total-estados').textContent=lista.length;
   $('porcentaje-total').textContent=lista.length?'100.00%':'0.00%';
   $('resumen-estados').hidden=false;
 }
 function grilla(){
   const criterio=document.querySelector('[name=criterio]:checked').value,txt=normal($('buscar').value);
   if(criterio!=='objeto')$('filtro-objeto').value='';
   $('buscar').disabled=criterio==='objeto';
   const lista=registros.filter(r=>criterio==='objeto'
     ?(!$('filtro-objeto').value||r.objeto===$('filtro-objeto').value)
     :normal(r[criterio]).includes(txt)).sort((a,b)=>String(b.fecha).localeCompare(String(a.fecha))||b.id-a.id);
   if(!porAreas)resumirEstados(lista);
   if(actual&&!lista.some(r=>r.id===actual.id)&&modo==='consulta'){actual=null;ficha(null);}
   body.replaceChildren();
   for(const r of lista){
     const tr=document.createElement('tr');tr.tabIndex=-1;tr.dataset.id=r.id;
     const sel=actual?.id===r.id;tr.classList.toggle('seleccionada',sel);tr.setAttribute('aria-selected',String(sel));
     [r.expediente,r.denominacion,r.objeto,corta(r.fecha),r.ctz,corta(r.fechaCtz),r.cuadro,corta(r.fechaCuadro),
       ...(porAreas?[]:[r.ruc,r.razon,dinero(r.monto)]),r.estado,corta(r.fechaEstado),r.usuario].forEach((v,i,campos)=>{
       const td=document.createElement('td');if(i===campos.length-3)td.dataset.estado=String(v||'').trim().toUpperCase();td.textContent=v??'';td.title=String(v??'');tr.append(td);
     });
     tr.onclick=()=>seleccionar(r,tr);body.append(tr);
   }
   for(let i=lista.length;i<10;i++){
     const tr=document.createElement('tr');tr.className='vacia';tr.setAttribute('aria-hidden','true');
     for(let j=0;j<tabla.tHead.rows[0].cells.length;j++)tr.append(document.createElement('td'));body.append(tr);
   }
 }
 function enfocarGrid(){
   if(modo!=='consulta')return;
   const filas=[...body.querySelectorAll('tr[data-id]')];
   const fila=filas.find(x=>x.classList.contains('seleccionada'))||filas[0];
   if(fila){fila.click();fila.focus({preventScroll:true});fila.scrollIntoView({block:'nearest'});}
   else grid.focus({preventScroll:true});
 }
 async function cargar(id=null,enfocar=true){
   const data=await operar('listar');
   registros=(data.registros||[]).map(map);
   for(const k of ['objeto','filtro-objeto']){
     $(k).replaceChildren(new Option(k==='objeto'?'Seleccione':'Todos',''),...(data.objetos||[]).map(x=>new Option(x,x)));
   }
   actual=registros.find(r=>r.id===id)||null;modo='consulta';listo=true;
   ficha(actual);grilla();pintar();msg(registros.length+(porAreas?' expedientes autorizados.':' expedientes de la entidad.'));
   consultarAlertasPlazo(registros);
   $('reintentar').hidden=true;if(enfocar)enfocarGrid();
 }
 grid.addEventListener('keydown',e=>{
   if(modo!=='consulta'||ocupado)return;
   const filas=[...body.querySelectorAll('tr[data-id]')];if(!filas.length)return;
   const i=filas.indexOf(document.activeElement);
   if(['ArrowDown','ArrowUp','Enter',' '].includes(e.key)){
     e.preventDefault();const n=i<0?0:e.key==='ArrowDown'?Math.min(i+1,filas.length-1):e.key==='ArrowUp'?Math.max(i-1,0):i;
     filas[n].click();filas[n].focus();filas[n].scrollIntoView({block:'nearest'});
   }
 });
 $('nuevo').onclick=async()=>{
   if(!listo||ocupado)return;
   if(modo==='consulta'){modo='nuevo';ficha(null);$('fecha').value=corta(hoy());$('fecha-calendario').value=hoy();pintar();$('expediente').focus();return;}
   if(!$('ficha').reportValidity())return;
   const fecha=iso($('fecha').value),expediente=$('expediente').value.trim(),
     denominacion=$('denominacion').value.trim().toUpperCase(),objeto=$('objeto').value.toUpperCase();
   if(!fecha){$('fecha').setCustomValidity('Ingrese una fecha válida en formato dd-mm-aaaa.');$('fecha').reportValidity();return;}
   if(!/^\d{1,10}$/.test(expediente)||Number(expediente)<1||Number(expediente)>2147483647||!denominacion||!objeto){
     msg('Complete los campos con un número de expediente válido.');return;
   }
   ocupado=true;pintar();
   try{
     const r=await operar(modo==='nuevo'?'crear':'editar',modo==='editar'?actual.id:null,{expediente,denominacion,objeto,fecha});
     $('buscar').value='';$('filtro-objeto').value='';document.querySelector('[name=criterio][value=expediente]').checked=true;
     try{await cargar(r.Id,false);ocupado=false;pintar();enfocarGrid();msg('Expediente guardado en Supabase.');}
     catch(e){modo='consulta';listo=false;msg('Se guardó el expediente, pero no se pudo recargar el grid. Use Reintentar.');$('reintentar').hidden=false;}
   }catch(e){msg(errorTexto(e));}
   finally{ocupado=false;pintar();}
 };
 $('editar').onclick=()=>{
   if(ocupado)return;
   if(modo!=='consulta'){modo='consulta';ficha(actual);grilla();pintar();enfocarGrid();return;}
   if(actual){modo='editar';pintar();$('expediente').focus();}
 };
 $('eliminar').onclick=()=>{if(actual&&modo==='consulta'){$('confirmar').returnValue='';$('confirmar').showModal();}};
 $('confirmar').onclose=async()=>{
   if($('confirmar').returnValue!=='si'||!actual){enfocarGrid();return;}
   ocupado=true;pintar();
   try{
     await operar('eliminar',actual.id);
     try{await cargar(null,false);ocupado=false;pintar();enfocarGrid();msg('Expediente eliminado de Supabase.');}
     catch(e){listo=false;msg('Se eliminó el expediente, pero no se pudo recargar el grid. Use Reintentar.');$('reintentar').hidden=false;}
   }catch(e){msg(errorTexto(e));}
   finally{ocupado=false;pintar();}
 };
 $('ficha').onsubmit=e=>e.preventDefault();
 for(const id of ['buscar','denominacion']){
   $(id).addEventListener('input',e=>{
     const el=e.currentTarget,inicio=el.selectionStart,fin=el.selectionEnd,valor=el.value.toUpperCase();
     if(el.value!==valor){el.value=valor;try{el.setSelectionRange(inicio,fin);}catch{}}
     if(id==='buscar'&&listo)grilla();
   });
 }
 $('expediente').oninput=()=>$('expediente').value=$('expediente').value.replace(/\D/g,'').slice(0,10);
 $('fecha').oninput=()=>$('fecha').setCustomValidity('');
 $('abrir-fecha').onclick=()=>{
   const calendario=$('fecha-calendario');calendario.value=iso($('fecha').value)||hoy();
   try{calendario.showPicker();}catch{calendario.style.cssText='position:static;opacity:1;pointer-events:auto;width:auto;height:auto';calendario.focus();}
 };
 $('fecha-calendario').onchange=()=>{
   $('fecha').value=corta($('fecha-calendario').value);$('fecha').setCustomValidity('');
   $('fecha-calendario').removeAttribute('style');$('fecha').focus();
 };
 $('filtro-objeto').onchange=()=>{document.querySelector('[name=criterio][value=objeto]').checked=true;if(listo)grilla();};
 document.querySelectorAll('[name=criterio]').forEach(x=>x.onchange=()=>{if(listo)grilla();});
 $('reintentar').onclick=async()=>{try{await cargar();}catch(e){msg(errorTexto(e));}};
 window.addEventListener('pageshow',e=>{if(e.persisted&&listo&&modo==='consulta')enfocarGrid();});
 if(!token){location.replace('./index.html');return;}
 if(!db){msg('No se pudo conectar con Supabase.');$('reintentar').hidden=false;return;}
 try{await cargar();}catch(e){msg(errorTexto(e));$('reintentar').hidden=false;pintar();}
})();