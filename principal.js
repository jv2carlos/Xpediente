const $ = id => document.getElementById(id);
const db = conectarSupabase();
const token = sessionStorage.getItem('xped-perfil');
const form = $('ficha');
const inputs = Array.from(form.querySelectorAll('input,textarea'));
const columnas = ['tipo_procedimiento_abr','nro_procedimiento','convocatoria','denominacion','cuantia','objeto_contractual','nro_rq','meta'];
let panel, actual, modo='consulta', solicitud, ocupado=false;
function salir() {
  sessionStorage.removeItem('xped-perfil');
  location.replace('./index.html');
}
function controles() {
  const lectura=modo==='consulta';
  form.className=modo;
  inputs.forEach(input => {input.readOnly=lectura || ocupado;});
  $('guardar').disabled=lectura || ocupado;
  $('editar').disabled=!lectura || !actual || ocupado;
  $('nuevo').disabled=!panel || !lectura || ocupado;
  $('cancelar').hidden=lectura;
  $('cancelar').disabled=ocupado;
}
function mostrar(r) {
  for(const input of inputs) {
    const valor=r?.[input.name] ?? '';
    input.value=input.type==='date'?String(valor).slice(0,10):valor;
  }
  $('registro').value=r?.id ?? '';
  $('codigo').textContent=r ? [r.tipo_procedimiento_abr,r.nro_procedimiento,String(r.fecha_recepcion||'').slice(0,4),r.nomenclatura,r.objeto_contractual].filter(Boolean).join('-') || 'Expediente '+r.id : modo==='nuevo'?'Nuevo expediente':'Seleccione un procedimiento';
  controles();
}
function listar(preferido) {
  if(!panel || modo!=='consulta') return;
  const buscar=document.querySelector('[name=buscar]:checked').value;
  const texto=$('consulta').value.trim().toLocaleLowerCase('es');
  const filas=panel.registros.filter(r=>String(r[buscar]??'').toLocaleLowerCase('es').includes(texto));
  actual=filas.find(r=>r.id===preferido) || filas[0] || null;
  $('filas').replaceChildren();
  for(const r of filas) {
    const tr=$('filas').insertRow();tr.tabIndex=0;tr.classList.toggle('elegida',r===actual);
    for(const campo of columnas) tr.insertCell().textContent=r[campo]??'';
    const elegir=()=>{if(modo!=='consulta'||ocupado)return;actual=r;for(const row of $('filas').rows)row.classList.toggle('elegida',row===tr);mostrar(r);};
    tr.onclick=elegir;tr.onkeydown=e=>{if(e.key==='Enter')elegir();};
  }
  mostrar(actual);
  $('estado').textContent=filas.length?'':texto?'Sin coincidencias.':'Aún no tiene procedimientos registrados.';
}
async function cargar(preferido) {
  if(!token) return salir();
  const {data,error}=await db.rpc('panel_procedimientos',{token});
  if(error){if(error.code==='P0002')return salir();throw error;}
  panel=data;
  $('identidad').textContent=data.nombre+'\n'+data.iniciales+' · '+data.entidad;
  const listas={tipos:Object.keys(data.tipos||{}),objetos:data.objetos,fuentes:data.fuentes,nomenclaturas:data.nomenclaturas,convocatorias:['PRIMERA','SEGUNDA','TERCERA','CUARTA'],pac:['SI','NO']};
  for(const [lista,items] of Object.entries(listas)) $(lista).replaceChildren(...(items||[]).filter(Boolean).map(x=>new Option(x,x)));
  listar(preferido);
}
$('consulta').oninput=()=>listar(actual?.id);
document.querySelectorAll('[name=buscar]').forEach(el=>el.onchange=()=>listar(actual?.id));
$('nuevo').onclick=()=>{modo='nuevo';solicitud=crypto.randomUUID();mostrar(null);form.elements.tipo_procedimiento.focus();};
$('editar').onclick=()=>{modo='editar';mostrar(actual);form.elements.denominacion.focus();};
$('cancelar').onclick=()=>{modo='consulta';listar(actual?.id);};
form.onsubmit=async event=>{
  event.preventDefault();
  if(ocupado||modo==='consulta'||!form.reportValidity())return;
  const ficha=Object.fromEntries(inputs.map(x=>[x.name,x.value.trim()||null]));
  ficha.tipo_procedimiento_abr=panel.tipos?.[ficha.tipo_procedimiento] || (actual?.tipo_procedimiento===ficha.tipo_procedimiento?actual.tipo_procedimiento_abr:null);
  ocupado=true;controles();let guardado=false;
  try {
    const {data,error}=await db.rpc('guardar_procedimiento',{token,ficha,registro:modo==='editar'?actual.id:null,version_leida:modo==='editar'?actual.version_ficha:null,solicitud:modo==='nuevo'?solicitud:null});
    if(error)throw error;
    guardado=true;modo='consulta';$('consulta').value='';
    await cargar(data);
    $('estado').textContent='Expediente guardado.';
  } catch(error) {
    $('estado').textContent=guardado?'Expediente guardado. Recargue la página para verlo.':error.code==='P0002'?'La sesión terminó. Vuelva a ingresar.':'No se pudo guardar. Revise los valores o recargue si el registro cambió.';
  } finally {ocupado=false;controles();}
};
$('salir').onclick=async()=>{
  if(ocupado || (modo!=='consulta'&&!confirm('¿Salir y descartar los cambios pendientes?')))return;
  const {error}=await db.rpc('cerrar_sesion_directorio',{token});
  if(error){$('estado').textContent='No se pudo cerrar la sesión.';return;}
  salir();
};
controles();
cargar().catch(()=>{$('estado').textContent='No se pudo cargar el formulario. Recargue la página.';});