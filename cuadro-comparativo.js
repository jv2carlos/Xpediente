(async()=>{
 const {$,escapar,abrir}=DisenoDocumentos;
 let ctx,exp=null,ctz=null,cuadro=null,ip=-1,ii=-1,modoProv='consulta',soloPrecios=false,accionConfirmar=null,ocupado=false;
 const claves=['ruc','razon','telefono','plazo','garantia'];
 const msg=t=>$('estado').textContent=t;
 const idDb=e=>Number(e.id.replace('db:',''));
 async function rpc(nombre,params){const {data,error}=await conectarSupabase().rpc(nombre,{token:sessionStorage.getItem('xped-perfil'),...params});if(error)throw Error(error.message||'No se pudo guardar el cuadro.');return data;}
 let borrador=null;
 const formatoPU=new Intl.NumberFormat('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2});
 // Calcular en diezmilésimos y redondear cada línea a céntimos, igual que SUBTOTAL.
 function centimos(valor,cantidad){
   const [entero,decimal='']=String(valor??'').replace(',','.').split('.');
   return (BigInt(entero+decimal.padEnd(4,'0'))*BigInt(cantidad)+50n)/100n;
 }
 const importe=c=> (c/100n).toLocaleString('es-PE')+'.'+String(c%100n).padStart(2,'0');
 const suma=p=>cuadro.items.reduce((s,it,i)=>s+centimos(p.precios[i],it.cantidad),0n);
 const total=p=>importe(suma(p));
 function ordenarOfertas(ruc){
   const montos=new Map(cuadro.proveedores.map(p=>[p,suma(p)]));
   cuadro.proveedores.sort((a,b)=>montos.get(a)<montos.get(b)?-1:montos.get(a)>montos.get(b)?1:0);
   ip=cuadro.proveedores.findIndex(p=>p.ruc===ruc);
   if(ip<0&&cuadro.proveedores.length)ip=0;
 }
 const precio=i=>borrador?borrador[i]:cuadro?.proveedores?.[ip]?.precios?.[i]??'';
 function actualizarTotal(){
   $('total-cc').value=cuadro?total({precios:borrador||cuadro.proveedores[ip]?.precios||[]}):'0.00';
 }
 function dibujarPrecios(tr,it,i){
   const td=tr.insertCell(),sub=tr.insertCell();
   const calcular=()=>{sub.textContent=precio(i)===''?'':importe(centimos(precio(i),it.cantidad));};
   calcular();
   if(!borrador||ocupado){
     td.textContent=precio(i)===''?'':formatoPU.format(precio(i));return;
   }
   const campo=document.createElement('input');
   campo.setAttribute('aria-label','Precio unitario del ítem '+(i+1));
   campo.required=true;campo.inputMode='decimal';campo.autocomplete='off';campo.value=borrador[i]===''?'':formatoPU.format(borrador[i]);
   campo.oninput=()=>{
     const valor=/^\d{1,3}(,\d{3})+(\.\d{0,2})?$/.test(campo.value)?campo.value.replaceAll(',',''):campo.value.replace(',','.');
     if(!/^\d{0,12}(?:\.\d{0,2})?$/.test(valor)){campo.value=borrador[i];return;}
     borrador[i]=valor;calcular();actualizarTotal();
   };
   campo.onblur=()=>{
     const v=borrador?.[i];
     if(v==null)return;
     borrador[i]=v==='.'?'':v.replace(/^\./,'0.').replace(/\.$/,'');
     campo.value=borrador[i]===''?'':formatoPU.format(borrador[i]);
   };
   campo.onfocus=()=>{campo.value=borrador[i];campo.select();};
   campo.onkeydown=e=>{
     if(e.key!=='Enter')return;
     e.preventDefault();e.stopPropagation();
     const siguiente=tr.nextElementSibling?.querySelector('input');
     if(siguiente){siguiente.focus();siguiente.scrollIntoView({block:'nearest'});}
     else $(soloPrecios?'item-nuevo':'ruc').focus();
   };
   td.append(campo);
 }
 function iniciarPrecios(modo,soloPU=false){
   if(!cuadro||ocupado||cuadro.ganador)return;
   soloPrecios=soloPU;
   if(!borrador)borrador=cuadro.items.map((_,i)=>modo==='editar'?String(precio(i)):'');
   const fila=ii;
   modoProv=modo;ii=-1;dibujar();
   if(soloPU){
     const campo=$('items').rows[Math.max(fila,0)]?.querySelector('input');
     campo?.focus();
     campo?.scrollIntoView({block:'nearest'});
     msg('Se habilitó la columna de precios unitarios (P.U.). Pulse Actualizar para guardar.');
     return;
   }
   if(modo==='nuevo'){
     $('ruc').focus();
     msg('Complete todos los precios y datos del proveedor. Luego pulse Agregar.');
   }else $(modo==='editar'?'razon':'ruc').focus();
 }
 function fichaProv(){
   const edita=modoProv==='editar'||modoProv==='nuevo';
   if(!edita)soloPrecios=false;
   $('aviso-precios').hidden=!(edita&&soloPrecios);
   const p=modoProv==='nuevo'?null:cuadro?.proveedores?.[ip];
   claves.forEach(k=>{$(k).required=true;$(k).value=p?.[k]??'';$(k).disabled=!edita||ocupado||soloPrecios;});
   mostrarErrorRuc(false);
   consultaRuc=null;
   rucAnterior=$('ruc').value;
   $('item-editar').textContent=edita?'Cancelar':'Editar';
   $('item-nuevo').textContent=modoProv==='nuevo'?'Agregar':modoProv==='editar'?'Actualizar':'Nuevo';
   $('prov-eliminar').disabled=!p||modoProv!=='consulta'||ocupado;
 }
 function dibujar(){
   const adjudicado=!!cuadro?.ganador;
   $('otorgar').textContent=adjudicado?'Anular Buena Pro':'Otorgar Buena Pro';
   $('otorgar').classList.toggle('anular',adjudicado);
   $('otorgar').disabled=ocupado||modoProv!=='consulta'||(adjudicado?!cuadro.buena_pro_id:!cuadro?.proveedores[ip]);
   const items=$('items'),provs=$('proveedores');items.replaceChildren();provs.replaceChildren();
   actualizarTotal();
   if(!cuadro){$('expediente').disabled=false;for(const k of ['item-nuevo','item-editar','imprimir'])$(k).disabled=true;fichaProv();return;}
   cuadro.items.forEach((it,i)=>{
     const tr=document.createElement('tr');tr.tabIndex=0;tr.classList.toggle('seleccionada',ii===i);
     [i+1,it.descripcion,it.unidad,it.cantidad].forEach(v=>{const td=document.createElement('td');td.textContent=v??'';tr.append(td);});
     dibujarPrecios(tr,it,i);
     if(borrador)tr.removeAttribute('tabindex');
     const sel=()=>{if(modoProv!=='consulta'||ocupado)return;ii=i;dibujar();};tr.onclick=sel;tr.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();sel();}};items.append(tr);
   });
   for(let i=cuadro.items.length;i<10;i++){const tr=document.createElement('tr');for(let j=0;j<6;j++)tr.append(document.createElement('td'));items.append(tr);}
   cuadro.proveedores.forEach((p,i)=>{
     const tr=document.createElement('tr');tr.tabIndex=0;tr.classList.toggle('seleccionada',ip===i);
     const ganador=p.ruc===cuadro.ganador;
     tr.classList.toggle('ganador',ganador);
     [p.ruc,p.razon,total(p),ganador?'✓ BUENA PRO':p.observacion].forEach(v=>{const td=document.createElement('td');td.textContent=v??'';td.title=td.textContent;tr.append(td);});
     const sel=()=>{if(modoProv!=='consulta'||ocupado){msg('Guarde o cancele el proveedor antes de cambiar.');return;}ip=i;dibujar();};
     tr.onclick=sel;tr.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();sel();}};provs.append(tr);
   });
   for(let i=cuadro.proveedores.length;i<4;i++){const tr=document.createElement('tr');for(let j=0;j<4;j++)tr.append(document.createElement('td'));provs.append(tr);}
   $('item-nuevo').disabled=!cuadro.items.length||ocupado;$('item-editar').disabled=ocupado||(modoProv==='consulta'&&(ip<0||!cuadro.items.length));
   $('imprimir').disabled=!cuadro.proveedores.length||ocupado||modoProv!=='consulta';
   $('expediente').disabled=ocupado||modoProv!=='consulta';fichaProv();
   if(cuadro.ganador){
     for(const id of ['item-nuevo','item-editar','prov-eliminar'])$(id).disabled=true;
   }
 }
 async function cargar(){
   exp=ctx.datos.expedientes.find(e=>e.id===$('expediente').value&&ctx.permite(e.objeto));ip=-1;ii=-1;modoProv='consulta';borrador=null;cuadro=null;ctz=null;
   document.querySelector('.titulo a').href=exp?'./cotizaciones.html?exp='+encodeURIComponent(exp.id):'./expedientes-ctz.html';
   $('objeto').value=exp?.objeto||'';$('denominacion').value=exp?.denominacion||'';
   dibujar();if(!exp)return;
   const actual=exp;
   const cotizacion=await rpc('obtener_cotizacion',{expediente_id:idDb(actual)});
   if(actual!==exp)return;
   ctz=cotizacion;
   if(!ctz){msg('Primero guarde la cotización.');dibujar();return;}
   const resultado=await rpc('cuadro_buena_pro',{expediente_id:idDb(actual),seleccion:null});
   if(actual!==exp)return;
   cuadro=resultado||{expediente_id:exp.id,items:structuredClone(ctz.items),proveedores:[]};
   ordenarOfertas(cuadro.ganador);dibujar();msg(cuadro.ganador?'Buena pro otorgada al RUC '+cuadro.ganador:cuadro.cc?'Cuadro N° '+cuadro.cc:'Cotización disponible para el cuadro.');
 }
 function confirmar(pregunta,accion){accionConfirmar=accion;$('pregunta').textContent=pregunta;$('confirmar').returnValue='';$('confirmar').showModal();}
 $('confirmar').onclose=()=>{if($('confirmar').returnValue==='si'&&accionConfirmar)accionConfirmar();accionConfirmar=null;};
 $('item-nuevo').onclick=()=>modoProv==='consulta'?iniciarPrecios('nuevo'):$('proveedor-form').requestSubmit();
 $('item-editar').onclick=()=>{if(modoProv==='consulta')return iniciarPrecios('editar',true);modoProv='consulta';borrador=null;dibujar();msg('Cambios cancelados.');};
 function normalizarCampo(campo, convertir){
   const original=campo.value;
   const nuevo=convertir(original);
   if(original===nuevo)return;
   const cursor=convertir(original.slice(0,campo.selectionStart)).length;
   campo.value=nuevo;
   campo.setSelectionRange(cursor,cursor);
 }
 let consultaRuc=null;
 let rucAnterior='';
 const contacto=['razon','telefono'];
 function mostrarErrorRuc(error){
   $('error-ruc').hidden=!error;
   $('ruc').setAttribute('aria-invalid',String(error));
 }
 $('ruc').onblur=()=>{
   if(modoProv==='nuevo')mostrarErrorRuc(!$('ruc').validity.valid);
 };
 $('ruc').oninput=async e=>{
   normalizarCampo(e.target,v=>v.replace(/\D/g,'').slice(0,11));
   const ruc=e.target.value;
   if(ruc.length===11)mostrarErrorRuc(false);
   if(ruc===rucAnterior)return;
   if(rucAnterior.length===11)contacto.forEach(k=>$(k).value='');
   rucAnterior=ruc;
   consultaRuc=null;
   if(ruc.length!==11){msg('Ingrese los 11 dígitos del RUC.');return;}
   const consulta={manual:new Set()};
   consultaRuc=consulta;
   msg('Buscando proveedor…');
   try{
     const datos=await rpc('proveedor_por_ruc',{expediente_id:idDb(exp),ruc_proveedor:ruc});
     if(consultaRuc!==consulta)return;
     if(!datos){msg('RUC sin registro en la entidad. Complete la razón social y el teléfono.');return;}
     for(const k of contacto){
       if(!consulta.manual.has(k)&&datos[k])$(k).value=datos[k];
     }
     msg('Proveedor encontrado. Verifique la razón social y el teléfono.');
   }catch{
     if(consultaRuc===consulta)msg('No se pudo consultar el RUC. Puede ingresar los datos manualmente.');
   }finally{
     if(consultaRuc===consulta)consultaRuc=null;
   }
 };
 contacto.forEach(k=>$(k).addEventListener('input',()=>consultaRuc?.manual.add(k)));
 $('razon').oninput=e=>normalizarCampo(e.target,v=>v.toUpperCase().slice(0,160));
 function advertirFaltantes(campo,detalle){
   $('aviso-faltantes').textContent='Complete todos los datos obligatorios. '+detalle;
   campo?.focus();
   $('faltantes').showModal();
 }
 $('proveedor-form').onkeydown=e=>{
   if(e.key!=='Enter'||e.isComposing||modoProv!=='nuevo'||ocupado)return;
   const i=claves.indexOf(e.target.id);
   if(i<0)return;
   e.preventDefault();
   if(e.target.id==='ruc'&&!e.target.validity.valid){mostrarErrorRuc(true);return;}
   const siguiente=i+1<claves.length?$(claves[i+1]):$('items').querySelector('input');
   siguiente?.focus();
   siguiente?.scrollIntoView({block:'nearest'});
 };
 $('proveedor-form').onsubmit=async e=>{
   e.preventDefault();if(!cuadro||!['nuevo','editar'].includes(modoProv)||ocupado)return;
   if(modoProv==='nuevo'&&cuadro.proveedores.some(p=>p.ruc===$('ruc').value)){
     $('aviso-faltantes').textContent='RUC ya se ingresó en esta cotización.';
     $('ruc').focus();
     $('ruc').select();
     $('faltantes').showModal();
     return;
   }
   if(consultaRuc){msg('Espere a que termine la consulta del RUC.');return;}
   const falta=borrador.findIndex(v=>!v||v==='.');
   if(falta>=0){
     return advertirFaltantes($('items').rows[falta].querySelector('input'),'Ingrese el precio unitario del ítem '+(falta+1)+'.');
   }
   if(soloPrecios&&claves.some(k=>!$(k).value.trim())){
     msg('Faltan datos del proveedor. Cancele y vuelva a registrar la cotización con los datos completos.');return;
   }
   const vacio=claves.find(k=>!$(k).value.trim());
   if(vacio)return advertirFaltantes($(vacio),'Falta completar '+$(vacio).parentElement.firstChild.textContent.trim().replace(/:$/, '')+'.');
   const invalido=$('proveedor-form').querySelector('input:invalid');
   if(invalido)return advertirFaltantes(invalido,invalido.id==='ruc'?'El RUC debe tener 11 dígitos.':'Revise el plazo.');
   const p={...(modoProv==='editar'?cuadro.proveedores[ip]:{}),...Object.fromEntries(claves.map(k=>[k,$(k).value.trim()]))};p.razon=p.razon.toUpperCase();
   if(!/^\d{11}$/.test(p.ruc)||!p.razon){msg('Ingrese un RUC de 11 dígitos y la razón social.');$('ruc').focus();return;}
   p.precios=borrador.map(v=>v===''||v==='.'?null:v.replace(/^\./,'0.').replace(/\.$/,''));
   const nueva=modoProv==='nuevo';
   const pregunta=nueva?'¿Desea agregar la cotización de ':'¿Desea actualizar la cotización de ';
   confirmar(pregunta+p.razon+' (RUC '+p.ruc+') por S/ '+total(p)+'?',async()=>{
     const proveedores=cuadro.proveedores.slice();
     if(nueva)proveedores.push(p);else proveedores[ip]=p;
     ocupado=true;
     const panel=document.querySelector('.cuadro-items');
     panel.inert=true;
     try{
       cuadro=await rpc('guardar_cuadro_cotizacion',{expediente_id:idDb(exp),datos:{proveedores}});
       ordenarOfertas(p.ruc);
       modoProv='consulta';borrador=null;ocupado=false;dibujar();
       $('proveedores').querySelector('.seleccionada')?.scrollIntoView({block:'nearest'});
       msg('Oferta '+(nueva?'agregada':'actualizada')+'. Pulse Nuevo para ingresar otra cotización.');
     }catch(err){msg(err.message);}
     finally{panel.inert=false;ocupado=false;}
   });
 };
 $('prov-eliminar').onclick=()=>{
   const proveedor=cuadro?.proveedores[ip];
   if(!proveedor||ocupado||modoProv!=='consulta'||cuadro.ganador)return;
   const expediente_id=idDb(exp);
   confirmar('¿Eliminar la cotización del expediente '+exp.expediente+'?\n\n'+proveedor.razon+'\nRUC '+proveedor.ruc+'\nTotal S/ '+total(proveedor)+'\n\nSe eliminarán esta oferta y sus precios. ' + (cuadro.proveedores.length===1?'Es la última oferta. El expediente volverá a COTIZADO.':'Las demás ofertas se conservarán.') + ' Esta acción no se puede deshacer.',async()=>{
     if(ocupado||proveedor!==cuadro?.proveedores[ip])return;
     ocupado=true;dibujar();
     try{
       const resultado=await rpc('cuadro_buena_pro',{expediente_id,seleccion:{accion:'eliminar_cotizacion',proveedor}});
       if(!resultado?.proveedores||resultado.proveedores.some(p=>p.ruc===proveedor.ruc))throw Error('No se pudo verificar la eliminación. Vuelva a abrir el cuadro.');
       cuadro=resultado;ordenarOfertas();msg('Cotización eliminada de '+proveedor.razon+'.'+(cuadro.proveedores.length?'':' El expediente volvió a COTIZADO.'));
     }catch(err){msg(err.message);}
     finally{ocupado=false;dibujar();}
   });
 };
 function anularBuenaPro(){
   const id=cuadro.buena_pro_id, ruc=cuadro.ganador, expediente_id=idDb(exp);
   const ganador=cuadro.proveedores.find(p=>p.ruc===ruc);
   if(!id||!ganador){msg('Vuelva a abrir el cuadro para verificar la buena pro.');return;}
   confirmar('¿Anular la buena pro del expediente '+exp.expediente+'?\n\n'+ganador.razon+'\nRUC '+ruc+'\nTotal S/ '+total(ganador)+'\n\nEl expediente volverá a CUADRO_C. Se conservarán las ofertas y podrá editarlas o elegir otro ganador.',async()=>{
     if(ocupado||cuadro?.buena_pro_id!==id)return;
     ocupado=true;dibujar();
     try{
       const resultado=await rpc('cuadro_buena_pro',{expediente_id,seleccion:{accion:'anular',id,ruc}});
       if(!resultado||resultado.ganador!==null)throw Error('No se pudo verificar la anulación. Vuelva a abrir el cuadro.');
       cuadro=resultado;ordenarOfertas(ruc);
       msg('Buena pro anulada. El expediente volvió a CUADRO_C. Puede editar las ofertas y elegir otro ganador.');
     }catch(err){msg(err.message);}
     finally{ocupado=false;dibujar();}
   });
 }
 $('otorgar').onclick=()=>{
   if(cuadro?.ganador&&!ocupado)return anularBuenaPro();
   if(!cuadro||ocupado||cuadro.ganador||modoProv!=='consulta')return;
   const opciones=menores();
   if(!opciones.length){msg('Complete los precios de todos los ítems de una oferta.');return;}
   if(opciones.length>1&&!opciones.includes(cuadro.proveedores[ip])){
     msg('Hay empate. Seleccione un postor con el menor total de S/ '+total(opciones[0])+'.');return;
   }
   const p=opciones.length===1?opciones[0]:cuadro.proveedores[ip];
   ip=cuadro.proveedores.indexOf(p);
   dibujar();
   $('proveedores').querySelector('.seleccionada')?.scrollIntoView({block:'nearest'});
   const expediente_id=idDb(exp);
   const seleccion={ruc:p.ruc,razon:p.razon,total:total(p).replaceAll(',','')};
   confirmar((opciones.length>1?'Empate en el menor precio. ':'Oferta de menor precio. ')+'¿Otorgar la buena pro del expediente '+exp.expediente+'?\n\n'+p.razon+'\nRUC '+p.ruc+'\nTotal S/ '+total(p)+'\n\nDespués de confirmar, las ofertas quedarán bloqueadas.',async()=>{
     if(ocupado||expediente_id!==idDb(exp)||p!==cuadro.proveedores[ip])return;
     ocupado=true;dibujar();
     try{
       const resultado=await rpc('cuadro_buena_pro',{expediente_id,seleccion});
       if(resultado?.ganador!==p.ruc)throw Error('No se pudo verificar la buena pro. Vuelva a abrir el cuadro.');
       cuadro=resultado;ordenarOfertas(p.ruc);
       msg('Buena pro otorgada a '+p.razon+' por S/ '+total(p)+'.');
     }catch(err){msg(err.message);}
     finally{
       ocupado=false;dibujar();
       $('proveedores').querySelector('.seleccionada')?.scrollIntoView({block:'nearest'});
     }
   });
 };
 function menores(){
   const completas=cuadro.proveedores.filter(p=>cuadro.items.length&&cuadro.items.every((_,i)=>p.precios[i]!=null&&p.precios[i]!==''));
   // El cuadro ya está ordenado por total ascendente.
   return completas.filter(p=>suma(p)===suma(completas[0]));
 }
 function montoLetras(c){
   const unidades='cero un dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiún veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve'.split(' ');
   const decenas='- - - treinta cuarenta cincuenta sesenta setenta ochenta noventa'.split(' ');
   const centenas='- ciento doscientos trescientos cuatrocientos quinientos seiscientos setecientos ochocientos novecientos'.split(' ');
   function grupo(n){
     if(n<30)return unidades[n];
     if(n<100)return decenas[Math.floor(n/10)]+(n%10?' y '+grupo(n%10):'');
     if(n===100)return 'cien';
     if(n<1000)return centenas[Math.floor(n/100)]+(n%100?' '+grupo(n%100):'');
     const miles=Math.floor(n/1000);
     return (miles===1?'':grupo(miles)+' ')+'mil'+(n%1000?' '+grupo(n%1000):'');
   }
   const soles=c/100n, partes=[], escalas=['','mill','bill','trill'];
   let n=soles;
   for(let i=0;n;i++,n/=1000000n){
     const g=Number(n%1000000n);
     if(g)partes.unshift(grupo(g)+(i?' '+escalas[i]+(g===1?'ón':'ones'):''));
   }
   const moneda=soles===1n?'sol':soles&&soles%1000000n===0n?'de soles':'soles';
   return ((partes.join(' ')||'cero')+' '+moneda+' con '+String(c%100n).padStart(2,'0')+'/100').toUpperCase();
 }
 function constancia(){
   if(!cuadro.ganador||!cuadro.fecha_bp||cuadro.monto_bp==null)return '';
   const monto=centimos(cuadro.monto_bp,1);
   const minimo=menores().some(p=>p.ruc===cuadro.ganador&&suma(p)===monto);
   const fecha=cuadro.fecha_bp.split('-').reverse().join('/');
   return `<footer class="constancia-cc"><p>Con fecha <b>${escapar(fecha)}</b>, se otorgó la buena pro al postor
     <b>${escapar(cuadro.ganador)} – ${escapar(cuadro.razon_bp)}</b>,
     ${minimo?'quien presentó la oferta de menor precio':'quien presentó su oferta'} por
     <b>S/ ${importe(monto)} (${montoLetras(monto)})</b>. Los responsables firman en señal de conformidad.</p>
     <div><span>RESPONSABLE DE COTIZACIONES</span><span>JEFE DE LA DEC</span></div></footer>`;
 }
 function hojaComparativa(ps,inicio){
   const clase=p=>p.ruc===cuadro.ganador?' class="adjudicada"':'';
   const columnas=fn=>ps.map(fn).join('');
   const dato=(titulo,k)=>'<tr><th colspan="4">'+titulo+'</th>'+columnas(p=>'<td colspan="2"'+clase(p)+'>'+escapar(p[k]||'—')+'</td>')+'</tr>';
   const fin=inicio+ps.length;
   const filas=cuadro.items.map((it,i)=>'<tr><td>'+(i+1)+'</td><td class="descripcion">'+escapar(it.descripcion)+'</td><td>'+escapar(it.unidad)+'</td><td>'+escapar(it.cantidad)+'</td>'+columnas(p=>{
     const pu=p.precios[i];
     const celda='<td'+clase(p)+'>';
     return celda+(pu==null?'—':formatoPU.format(pu))+'</td>'+celda+(pu==null?'—':importe(centimos(pu,it.cantidad)))+'</td>';
   })+'</tr>').join('');
   return `<article class="hoja-cc">
     <header><h1>CUADRO COMPARATIVO${cuadro.cc?' N.º '+escapar(cuadro.cc):''}</h1>
     <span>Ofertas ${inicio+1}–${fin} de ${cuadro.proveedores.length}</span></header>
     <div class="datos-cc"><b>Expediente ${escapar(exp.expediente)}</b> · ${escapar(exp.objeto)} · Importes en soles (S/)</div>
     <p>${escapar(exp.denominacion)}</p>
     <table><colgroup><col style="width:4%"><col style="width:26%"><col style="width:5%"><col style="width:6%"></colgroup>
     <thead><tr><th rowspan="2">N.º</th><th rowspan="2">Descripción</th><th rowspan="2">U.M.</th><th rowspan="2">Cant.</th>
     ${columnas(p=>'<th colspan="2"'+clase(p)+'>'+escapar(p.razon)+'<small>RUC '+escapar(p.ruc)+'</small>'+(p.ruc===cuadro.ganador?'<strong>✓ BUENA PRO</strong>':'')+'</th>')}</tr>
     <tr>${columnas(p=>'<th'+clase(p)+'>P.U.</th><th'+clase(p)+'>Subtotal</th>')}</tr></thead>
     <tbody class="precios-cc">${filas}</tbody>
     <tbody class="resumen-cc"><tr><th colspan="4">TOTAL S/</th>${columnas(p=>'<th colspan="2"'+clase(p)+'>'+total(p)+'</th>')}</tr>
     ${dato('Plazo','plazo')}${dato('Garantía','garantia')}${dato('Teléfono','telefono')}</tbody></table>${fin===cuadro.proveedores.length?constancia():""}</article>`;
 }
 const volverCC=()=>{
   $('impresion-cc').hidden=true;
   document.querySelector('main').hidden=false;
   $('imprimir').focus();
 };
 $('volver-cc').onclick=volverCC;
 $('pdf-cc').onclick=()=>window.print();
 $('impresion-cc').onkeydown=e=>{if(e.key==='Escape')volverCC();};
 $('imprimir').onclick=()=>{
   if(!cuadro?.proveedores.length||ocupado||modoProv!=='consulta')return;
   const hojas=[];
   for(let i=0;i<cuadro.proveedores.length;i+=3){
     hojas.push(hojaComparativa(cuadro.proveedores.slice(i,i+3),i));
   }
   $('hojas-cc').innerHTML=hojas.join('');
   document.querySelector('main').hidden=true;
   $('impresion-cc').hidden=false;
   window.scrollTo(0,0);
   $('pdf-cc').focus();
 };
 $('expediente').onchange=()=>cargar().catch(e=>msg(e.message));
 ['item-nuevo','item-editar','prov-eliminar','imprimir'].forEach(k=>$(k).type='button');
 try{
   ctx=await abrir('cotizaciones');if(!ctx)return;
   const exps=ctx.datos.expedientes.filter(e=>e.ctz&&ctx.permite(e.objeto));
   exps.forEach(e=>$('expediente').add(new Option(e.expediente,e.id)));
   const elegido=new URLSearchParams(location.search).get('exp');if(exps.some(e=>e.id===elegido))$('expediente').value=elegido;else if(exps.length===1)$('expediente').value=exps[0].id;
   if($('expediente').value)await cargar();else{dibujar();msg(exps.length?'Seleccione un expediente.':'Primero guarde una cotización.');}
 }catch(e){msg(e.message);}
})();