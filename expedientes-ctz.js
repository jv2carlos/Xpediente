(async()=>{
 const {$,normal,abrir}=DisenoDocumentos;
 let ctx,seleccionado;
 function mostrarAlertas({hoy,fechas,anios}){
   const noHabiles=new Set(fechas);
   const sinFecha=[],faltan=new Set();
   const conteos=new Map([[hoy,0]]);
   const dia=86400000;
   let cursor=Date.parse(hoy),dias=0;
   function transcurridos(fecha){
     const inicio=Date.parse(fecha);
     if(inicio>=Date.parse(hoy))return 0;
     while(cursor>inicio){
       const d=new Date(cursor),iso=d.toISOString().slice(0,10);
       if(!anios.includes(d.getUTCFullYear())){
         faltan.add(d.getUTCFullYear());return null;
       }
       if(d.getUTCDay()%6!==0&&!noHabiles.has(iso))dias++;
       cursor-=dia;
       conteos.set(new Date(cursor).toISOString().slice(0,10),dias);
     }
     return conteos.get(fecha);
   }
   const pendientes=[];
   for(const e of ctx.datos.expedientes){
     if(!ctx.permite(e.objeto))continue;
     const sinCtz=!e.ctz&&!e.fechaCtz;
     const sinCC=!e.cuadro&&!e.fechaCuadro;
     if(!sinCtz&&!sinCC)continue;
     const fecha=String(e.fecha||'').slice(0,10);
     if(!Number.isFinite(Date.parse(fecha))){sinFecha.push(e);continue;}
     const dias=transcurridos(fecha);
     if(dias!=null)pendientes.push({e,dias,sinCtz,sinCC});
   }
   pendientes.sort((a,b)=>b.dias-a.dias);
   for(const [id,clave,limite] of [['alerta-ctz','sinCtz',4],['alerta-cc','sinCC',9]]){
     const lista=pendientes.filter(p=>p[clave]&&p.dias>limite);
     const cuerpo=$(id);
     cuerpo.replaceChildren();
     $(id+'-total').textContent=lista.length;
     for(const {e,dias} of lista){
       const fila=cuerpo.insertRow();
       for(const v of [e.expediente,e.denominacion,e.objeto,DisenoDocumentos.corta(e.fecha),dias]){
         fila.insertCell().textContent=v;
       }
     }
     if(!lista.length){
       const td=cuerpo.insertRow().insertCell();
       td.colSpan=5;
       td.textContent=faltan.size||sinFecha.length?'Sin alertas entre los expedientes evaluados.':'Sin expedientes pendientes fuera del plazo.';
     }
   }
   $('corte').textContent='Al '+DisenoDocumentos.corta(hoy)+' · Días hábiles desde el día siguiente al registro. Se excluyen sábados, domingos y días no hábiles del calendario.'+
     (faltan.size?' Cálculo incompleto. Falta calendario de '+[...faltan].join(', ')+'.':'')+
     (sinFecha.length?' Expedientes sin fecha válida: '+sinFecha.length+'.':'');
 }
 async function consultarAlertas(){
   try{
     const {data,error}=await conectarSupabase().rpc('calendario_alertas_ctz',{token:sessionStorage.getItem('xped-perfil')});
     if(error||!data)throw Error();
     mostrarAlertas(data);
   }catch{
     $('corte').textContent='No se pudieron calcular las alertas. Vuelva a cargar la página para consultar el calendario.';
   }
 }
 function seleccionar(e,tr){
   seleccionado=e;
   $('mandar').disabled=!e;
   $('filas').querySelectorAll('tr[tabindex]').forEach(r=>{
     r.classList.toggle('seleccionada',r===tr);
     r.setAttribute('aria-selected',String(r===tr));
   });
   $('estado').textContent=e?'Expediente seleccionado: '+e.expediente:'No hay expedientes para mostrar.';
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
   seleccionar(elegida?rows[Array.from(b.children).indexOf(elegida)]:null,elegida);
   for(let i=rows.length;i<4;i++){const tr=document.createElement('tr');for(let j=0;j<14;j++)tr.append(document.createElement('td'));b.append(tr);}
   if(enfocar&&elegida)elegida.focus();
 }
 $('mandar').onclick=()=>{
   if(seleccionado)location.href='./cotizaciones.html?exp='+encodeURIComponent(seleccionado.id);
 };
 try{
   ctx=await abrir('cotizaciones');if(!ctx)return;
   const id=new URLSearchParams(location.search).get('exp');
   seleccionado=ctx.datos.expedientes.find(e=>e.id===id&&ctx.permite(e.objeto));
   $('buscar').oninput=()=>grilla();
   document.querySelectorAll('[name=criterio]').forEach(b=>b.onchange=()=>grilla());
   grilla(true);
   consultarAlertas();
 }catch(err){$('estado').textContent=err.message;}
})();
