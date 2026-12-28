const consultarAlertasPlazo=(()=>{
 const {$}=DisenoDocumentos;
 let turno=0;
 function mostrarAlertas(expedientes,{hoy,fechas,anios}){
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
   for(const e of expedientes){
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
       for(const v of [e.expediente,e.denominacion,e.objeto,DisenoDocumentos.corta(e.fecha),dias,e.usuario||"—"]){
         const celda=fila.insertCell();
         celda.textContent=v;
         celda.title=celda.textContent;
       }
     }
     if(!lista.length){
       const td=cuerpo.insertRow().insertCell();
       td.colSpan=6;
       td.textContent=faltan.size||sinFecha.length?'Sin alertas entre los expedientes evaluados.':'Sin expedientes pendientes fuera del plazo.';
     }
   }
   $('corte').textContent='Al '+DisenoDocumentos.corta(hoy)+' · Días hábiles desde el día siguiente al registro. Se excluyen sábados, domingos y días no hábiles del calendario.'+
     (faltan.size?' Cálculo incompleto. Falta calendario de '+[...faltan].join(', ')+'.':'')+
     (sinFecha.length?' Expedientes sin fecha válida: '+sinFecha.length+'.':'');
 }
 return async function(expedientes){
   const actual=++turno;
   $('alertas-plazo').innerHTML=`<p id="corte" role="status">Calculando días hábiles…</p>
<section class="alerta-plazo ctz">
<h2 id="titulo-ctz">SIN COTIZACIÓN · DESDE 5 DÍAS HÁBILES SIN ATENDER <span id="alerta-ctz-total">—</span></h2>
<div class="scroll"><table class="grilla" aria-labelledby="titulo-ctz">
<thead><tr><th>EXP</th><th>DENOMINACIÓN</th><th>Objeto</th><th>FECHA EXP.</th><th>DÍAS HÁBILES</th><th>USER</th></tr></thead>
<tbody id="alerta-ctz"></tbody></table></div>
</section>
<section class="alerta-plazo cc">
<h2 id="titulo-cc">SIN CUADRO COMPARATIVO · DESDE 10 DÍAS HÁBILES SIN ATENDER <span id="alerta-cc-total">—</span></h2>
<div class="scroll"><table class="grilla" aria-labelledby="titulo-cc">
<thead><tr><th>EXP</th><th>DENOMINACIÓN</th><th>Objeto</th><th>FECHA EXP.</th><th>DÍAS HÁBILES</th><th>USER</th></tr></thead>
<tbody id="alerta-cc"></tbody></table></div>
</section>
`;
   try{
     const {data,error}=await conectarSupabase().rpc('calendario_alertas_ctz',{token:sessionStorage.getItem('xped-perfil')});
     if(turno!==actual)return;
     if(error||!data)throw Error();
     mostrarAlertas(expedientes,data);
   }catch{
     if(turno!==actual)return;
     $('corte').textContent='No se pudieron calcular las alertas. Vuelva a cargar la página para consultar el calendario.';
   }
 }
})();
