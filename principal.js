const $ = id => document.getElementById(id);
const db = conectarSupabase();
const token = sessionStorage.getItem('xped-perfil');
const form = $('ficha');
const inputs = Array.from(form.querySelectorAll('input,textarea,select'));
const columnas = ['tipo_procedimiento_abr','nro_procedimiento','convocatoria','denominacion','cuantia','objeto_contractual','nro_rq','meta'];
let panel, actual, modo='consulta', solicitud, ocupado=false;
const moneda=new Intl.NumberFormat('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2});
const importe=form.elements.cuantia;
function numeroCuantia(texto) {
  const valor=texto.trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(valor)) return null;
  const numero=Number(valor.replaceAll(',',''));
  return Number.isFinite(numero) ? numero : null;
}
importe.addEventListener('focus',()=>{if(modo!=='consulta')importe.value=importe.value.replaceAll(',','');});
importe.addEventListener('input',()=>importe.setCustomValidity(''));
importe.addEventListener('blur',()=>{
  const numero=numeroCuantia(importe.value);
  if(numero!==null) importe.value=moneda.format(numero);
  importe.setCustomValidity(!importe.value || numero!==null?'':'Ingrese una cuantía válida, por ejemplo 72,553.00.');
});
function salir() {
  sessionStorage.removeItem('xped-perfil');
  location.replace('./index.html');
}
function controles() {
  const lectura=modo==='consulta';
  form.className=modo;
  inputs.forEach(input => {
    if(input.tagName==='SELECT') input.disabled=lectura || ocupado;
    else input.readOnly=lectura || ocupado || ['etapa_seleccion','fecha_estado'].includes(input.name);
  });
  $('guardar').disabled=lectura || ocupado;
  $('editar').disabled=!lectura || !actual || ocupado;
  $('nuevo').disabled=!panel || !lectura || ocupado;
  $('cancelar').hidden=lectura;
  $('cancelar').disabled=ocupado;
}
function mostrar(r) {
  for(const input of inputs) {
    const valor=r?.[input.name] ?? '';
    if (input.tagName==='SELECT') {
      input.querySelector('option[data-historico]')?.remove();
      if(valor && !Array.from(input.options).some(o=>o.value===valor)) {
        const historico=new Option(valor,valor);
        historico.dataset.historico='1';input.add(historico);
      }
    }
    input.value=input===importe ? (valor===''?(modo==='nuevo'?'0.00':''):moneda.format(valor)) : input.type==='date'?String(valor).slice(0,10):valor;
  }
  importe.setCustomValidity('');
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
    for(const campo of columnas) tr.insertCell().textContent=campo==='cuantia' && r[campo]!=null ? moneda.format(r[campo]) : r[campo]??'';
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
  const listas={tipos:data.orden_tipos,objetos:data.objetos,fuentes:data.fuentes,nomenclaturas:data.nomenclaturas,convocatorias:data.convocatorias,pac:data.pac};
  for(const [lista,items] of Object.entries(listas)) {
    $(lista).replaceChildren(new Option('Seleccione…',''),...(items||[]).filter(Boolean).map(x=>new Option(x,x)));
  }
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
  const ficha=Object.fromEntries(inputs.filter(x=>!x.readOnly).map(x=>[x.name,x.value.trim()||null]));
  ficha.cuantia=numeroCuantia(importe.value);
  if(ficha.cuantia===null){importe.setCustomValidity('Ingrese una cuantía con hasta dos decimales.');importe.reportValidity();return;}
  ficha.tipo_procedimiento_abr=panel.tipos?.[ficha.tipo_procedimiento] || (actual?.tipo_procedimiento===ficha.tipo_procedimiento?actual.tipo_procedimiento_abr:null);
  ocupado=true;controles();let guardado=false;
  try {
    const {data,error}=await db.rpc('guardar_procedimiento',{token,ficha,registro:modo==='editar'?actual.id:null,version_leida:modo==='editar'?actual.version_ficha:null,solicitud:modo==='nuevo'?solicitud:null});
    if(error)throw error;
    guardado=true;modo='consulta';$('consulta').value='';
    await cargar(data);
    $('estado').textContent='Expediente guardado.';
  } catch(error) {
    $('estado').textContent=guardado?'Expediente guardado. Recargue la página para verlo.':error.code==='P0002'?'La sesión terminó. Vuelva a ingresar.':error.code==='22023'?'Complete todos los campos con valores válidos.':'No se pudo guardar. Revise los valores o recargue si el registro cambió.';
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