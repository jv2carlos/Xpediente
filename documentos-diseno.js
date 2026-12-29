// Datos temporales de diseño, conservados únicamente en esta pestaña.
const DisenoDocumentos=(()=>{
  const $=id=>document.getElementById(id);
  const objetos=['BIEN','CONSULTORIA DE OBRA','CONSULTORIA EN GENERAL','OBRA','SERVICIO EN GENERAL'];
  const hoy=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const corta=v=>v?String(v).slice(0,10).split('-').reverse().join('-'):'';
  function iso(v){
    const m=/^(\d{2})-(\d{2})-(\d{4})$/.exec(String(v).trim());
    if(!m)return '';
    const s=m[3]+'-'+m[2]+'-'+m[1],d=new Date(s+'T12:00:00Z');
    return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===s?s:'';
  }
  const normal=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
  const dinero=v=>v==null||v===''?'':Number(v).toLocaleString('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2});
  const uid=()=>crypto.randomUUID();
  const escapar=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  function excel(nombre,hoja,filas){
    const rows=filas.map(f=>'<Row>'+f.map(v=>'<Cell><Data ss:Type="'+(typeof v==='number'&&Number.isFinite(v)?'Number':'String')+'">'+escapar(v)+'</Data></Cell>').join('')+'</Row>').join('');
    const xml='<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>'+
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="'+escapar(hoja)+'"><Table>'+rows+'</Table></Worksheet></Workbook>';
    const url=URL.createObjectURL(new Blob(['\ufeff',xml],{type:'application/vnd.ms-excel;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download=nombre+'.xls';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async function abrir(opcion){
    const token=sessionStorage.getItem('xped-perfil'),db=conectarSupabase();
    if(!token){location.replace('./index.html');return null;}
    if(!db)throw Error('No se pudo verificar la sesión. Recarga la página.');
    const {data,error}=await db.rpc('menu_documentos',{token});
    if(error)throw Error('No se pudo verificar la sesión. Recarga la página.');
    if(!data){location.replace('./index.html');return null;}
    if(!data.opciones.includes(opcion)){location.replace('./menu-documentos.html');return null;}
    const identidad=await db.rpc('identidad_documentos',{token});
    if(!identidad.error&&identidad.data?.iniciales)data.iniciales=identidad.data.iniciales;
    if(identidad.data?.nombre_entidad)data.nombreEntidad=identidad.data.nombre_entidad;
    const clave='xped-diseno-documentos-v1:'+data.entidad;
    let estado;
    try{estado=JSON.parse(sessionStorage.getItem(clave)||'null');}catch{}
    if(!estado||!Array.isArray(estado.expedientes))estado={expedientes:[],cotizaciones:[],cuadros:[]};
    estado.cotizaciones=estado.cotizaciones||[];estado.cuadros=estado.cuadros||[];
    const borradoresExpedientes=estado.expedientes;
    if(opcion==='cotizaciones'){
      const lista=await db.rpc('listar_expedientes_cotizaciones',{token});
      if(lista.error)throw Error('No se pudieron cargar los expedientes de Supabase.');
      estado.expedientes=(lista.data||[]).map(r=>({id:'db:'+r.Id,expediente:String(r.EXP),
        denominacion:r.DENOMINACION,objeto:r.OBJETO,fecha:r.FECHA_EXP,
        ctz:r.CTZ,fechaCtz:r.FECHA_CTZ,cuadro:r.CUADRO_C,fechaCuadro:r.FECHA_CC,
        estado:r.ESTADO,fechaEstado:r.FECHA_ESTADO,publicacion:r.FECHA_PUBLIC,
        fin:r.FECHA_FIN,hora:r.HORA_FIN,usuario:r.USER}));
    }
    const permite=obj=>data.alcance==='todos'||(data.alcance==='bienes'?['BIEN','BIENES'].includes(normal(obj)):!['BIEN','BIENES'].includes(normal(obj))&&!!obj);
    return {datos:estado,perfil:data,permite,guardar:()=>sessionStorage.setItem(clave,JSON.stringify(
      opcion==='cotizaciones'?{...estado,expedientes:borradoresExpedientes}:estado))};
  }
  return {$,objetos,hoy,corta,iso,normal,dinero,uid,escapar,excel,abrir};
})();