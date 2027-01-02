const $ = id => document.getElementById(id);
const db = conectarSupabase();
const token = sessionStorage.getItem('xped-perfil');
const form = $('ficha');
const inputs = Array.from(form.querySelectorAll('input,textarea,select'));
const columnas = ['tipo_procedimiento_abr','nro_procedimiento','convocatoria','denominacion','cuantia','objeto_contractual','nro_rq','meta','etapa_seleccion'];
let panel, actual, modo='consulta', solicitud, ocupado=false;
const moneda=new Intl.NumberFormat('es-PE',{minimumFractionDigits:2,maximumFractionDigits:2});
const importe=form.elements.cuantia;
const referenciaPac=form.elements.nro_ref_pac;
function mayusculasReferenciaPac() {
  const valor=referenciaPac.value;
  const mayusculas=valor.toLocaleUpperCase('es-PE');
  if(valor===mayusculas) return;
  const inicio=referenciaPac.selectionStart, fin=referenciaPac.selectionEnd;
  referenciaPac.value=mayusculas;
  if(inicio!==null) referenciaPac.setSelectionRange(inicio,fin);
}
referenciaPac.addEventListener('input',e=>{if(!e.isComposing) mayusculasReferenciaPac();});
referenciaPac.addEventListener('compositionend',mayusculasReferenciaPac);
function numeroCuantia(texto) {
  const valor=texto.trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(valor)) return null;
  const numero=Number(valor.replaceAll(',',''));
  return Number.isFinite(numero) ? numero : null;
}
let importeAnterior = '';
function importeEditable(valor) {
  return /^\d*(?:\.\d{0,2})?$/.test(valor) || /^\d{1,3}(?:,\d{3})+(?:\.\d{0,2})?$/.test(valor);
}
importe.addEventListener('focus', () => {
  if (!importe.readOnly) {
    importe.value = importe.value.replaceAll(',', '');
    importeAnterior = importe.value;
  }
  importe.select();
});
importe.addEventListener('click', () => {
  importe.select();
});
importe.addEventListener('beforeinput', evento => {
  if (evento.data == null || !evento.inputType.startsWith('insert')) return;
  const valor = importe.value.slice(0, importe.selectionStart) + evento.data + importe.value.slice(importe.selectionEnd);
  if (!importeEditable(valor)) evento.preventDefault();
});
importe.addEventListener('input', () => {
  if (importeEditable(importe.value)) importeAnterior = importe.value;
  else importe.value = importeAnterior;
  importe.setCustomValidity('');
});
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
  $('reporte-principal').disabled = !panel || !lectura || ocupado;
  form.className=modo;
  $('abrir-tipos').disabled = $('abrir-nomen').disabled = lectura || ocupado;
  $('abrir-derivar-desierto').disabled = $('abrir-informe-desierto').disabled = $('abrir-contrato-publicado').disabled = $('abrir-derivacion').disabled = $('abrir-no-objecion').disabled = $('abrir-pliego').disabled = $('abrir-bases').disabled = $('abrir-aprobacion').disabled = $('abrir-evaluadores').disabled = $('abrir-cert').disabled = !lectura || !actual || ocupado;
  inputs.forEach(input => {
    if(input.tagName==='SELECT') input.disabled=lectura || ocupado;
    else input.readOnly=lectura || ocupado || ['etapa_seleccion','fecha_estado','DerivadoDe','DerivadoA'].includes(input.name);
  });
  $('guardar').disabled=lectura || ocupado;
  $('editar').textContent = modo === 'nuevo' ? 'Cancelar' : 'Editar';
  $('editar').disabled = ocupado || (modo !== 'nuevo' && (!lectura || !actual));
  $('nuevo').textContent=modo === 'editar' ? 'Cancelar' : 'Nuevo';
  $('nuevo').disabled=!panel || ocupado || modo === 'nuevo';
  $('guardar').textContent = modo === 'editar' ? 'Actualizar' : 'Guardar';
}
function numeroConvocatoria(r) {
  const convocatorias = ['PRIMERA', 'SEGUNDA', 'TERCERA', 'CUARTA', 'QUINTA', 'SEXTA', 'SETIMA', 'OCTAVA', 'NOVENA', 'DECIMA'];
  const nombre = String(r.convocatoria ?? '').trim().toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace('SEPTIMA', 'SETIMA');
  const orden = convocatorias.indexOf(nombre) + 1;
  return orden || r.convocatoria;
}
function codigoExpediente(r) {
  const numero = r.nro_procedimiento == null ? '' : String(r.nro_procedimiento).padStart(3, '0');
  const anio = r.anio_expediente ?? fechaCorta(r.fecha_recepcion).slice(-4);
  const tipo = String(r.tipo_evaluadores ?? '').trim().toLocaleUpperCase('es-PE');
  const sigla = tipo === 'OFICIAL DE COMPRAS' ? 'OC' : ['COMITÉ','COMITE'].includes(tipo) ? 'C' : '';
  const prefijo = sigla && String(r.nomenclatura ?? '').split('-')[0] !== sigla ? sigla : '';
  return [r.tipo_procedimiento_abr, numero, anio, prefijo, r.nomenclatura, numeroConvocatoria(r)]
    .filter(valor => valor != null && valor !== '').join('-') || 'Expediente ' + r.id;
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
    input.value=input===importe ? (valor===''?(modo==='nuevo'?'0.00':''):moneda.format(valor)) : input===referenciaPac ? String(valor).toLocaleUpperCase('es-PE') : input.type==='date'?String(valor).slice(0,10):valor;
  }
  importe.setCustomValidity('');
  $('codigo').textContent=r ? codigoExpediente(r) : modo==='nuevo'?'Nuevo expediente':'Seleccione un procedimiento';
  controles();
}
// Ajusta las columnas numéricas al contenido visible sin ampliar el grid.
const medirColumnas = document.createElement('canvas').getContext('2d');
const tablaProcedimientos = document.querySelector('.procedimientos-grid');
const contenedorProcedimientos = tablaProcedimientos.closest('.tabla');
let ajustePendiente = false;
function ajustarColumnasProcedimientos() {
  if (!medirColumnas || !contenedorProcedimientos.clientWidth) return;
  const columnasHtml = [...tablaProcedimientos.querySelectorAll('col')];
  const indices = [1, 4, 6, 7];
  function anchoCelda(celda) {
    const estilo = getComputedStyle(celda);
    const texto = celda.firstElementChild || celda;
    const fuente = getComputedStyle(texto);
    medirColumnas.font = [fuente.fontWeight, fuente.fontSize, fuente.fontFamily].join(' ');
    return Math.ceil(medirColumnas.measureText(celda.textContent).width +
      parseFloat(estilo.paddingLeft) + parseFloat(estilo.paddingRight) +
      parseFloat(estilo.borderLeftWidth) + parseFloat(estilo.borderRightWidth) + 2);
  }
  const cabeceras = indices.map(i => anchoCelda(tablaProcedimientos.tHead.rows[0].cells[i]));
  const anchos = indices.map((i, posicion) => Math.max(cabeceras[posicion],
    ...[...$('filas').rows].map(fila => anchoCelda(fila.cells[i]))));
  // Reserva espacio para Denominación y las demás columnas.
  const limite = contenedorProcedimientos.clientWidth * 0.42;
  const base = cabeceras.reduce((a,b) => a+b, 0);
  const total = anchos.reduce((a,b) => a+b, 0);
  const factor = total <= limite ? 1 : Math.max(0, (limite - base) / Math.max(1, total - base));
  indices.forEach((i, posicion) => {
    columnasHtml[i].style.width = Math.ceil(cabeceras[posicion] + (anchos[posicion] - cabeceras[posicion]) * factor) + 'px';
  });
}
function programarAjusteColumnas() {
  if (ajustePendiente) return;
  ajustePendiente = true;
  requestAnimationFrame(() => { ajustePendiente = false; ajustarColumnasProcedimientos(); });
}
if (typeof ResizeObserver !== 'undefined') {
  let anchoAnterior = 0;
  new ResizeObserver(() => {
    const ancho = contenedorProcedimientos.clientWidth;
    if (ancho !== anchoAnterior) { anchoAnterior = ancho; programarAjusteColumnas(); }
  }).observe(contenedorProcedimientos);
} else window.addEventListener('resize', programarAjusteColumnas);
function listar(preferido) {
  if(!panel || modo!=='consulta') return;
  const buscar=document.querySelector('[name=buscar]:checked').value;
  const texto=$('consulta').value.trim().toLocaleLowerCase('es');
  const filas=panel.registros.filter(r=>String(r[buscar]??'').toLocaleLowerCase('es').includes(texto));
  $('total-registros').textContent = filas.length;
  actual=filas.find(r=>r.id===preferido) || filas[0] || null;
  $('filas').replaceChildren();
  for(const r of filas) {
    const tr=$('filas').insertRow();tr.tabIndex=r===actual?0:-1;tr.classList.toggle('elegida',r===actual);
    for (const campo of columnas) {
      const celda = tr.insertCell();
      const valor = r[campo];
      if (campo === 'denominacion' || campo === 'etapa_seleccion') celda.title = String(valor ?? '');
      if (campo === 'tipo_procedimiento_abr' || campo === 'cuantia') {
        const texto = document.createElement('span');
        texto.className = 'valor-destacado';
        texto.textContent = campo === 'cuantia' && valor != null ? moneda.format(valor) : valor ?? '';
        celda.append(texto);
      } else {
        celda.textContent = valor ?? '';
      }
    }
    tr.onclick = () => {
      if (modo !== 'consulta' || ocupado) return;
      const previa = $('filas').querySelector('.elegida');
      if (previa) {
        previa.classList.remove('elegida');
        previa.tabIndex = -1;
      }
      actual = r;
      tr.classList.add('elegida');
      tr.tabIndex = 0;
      tr.focus({preventScroll:true});
      mostrar(r);
    };
    tr.onkeydown = evento => {
      if (modo !== 'consulta' || ocupado) return;
      if (evento.key === 'Enter') return tr.click();
      if (evento.key !== 'ArrowDown' && evento.key !== 'ArrowUp') return;
      evento.preventDefault();
      const siguiente = evento.key === 'ArrowDown' ? tr.nextElementSibling : tr.previousElementSibling;
      if (siguiente) {
        siguiente.click();
        siguiente.scrollIntoView({block:'nearest', inline:'nearest'});
      }
    };
  }
  programarAjusteColumnas();
  mostrar(actual);
  $('estado').textContent=filas.length?'':texto?'Sin coincidencias.':'Aún no tiene procedimientos registrados.';
}
async function cargar(preferido) {
  if(!token) return salir();
  const {data,error}=await db.rpc('panel_procedimientos',{token});
  if(error){if(error.code==='P0002')return salir();throw error;}
  panel=data;
  $('identidad').textContent=[data.nombre,data.iniciales,data.entidad].map(v=>String(v ?? '').trim().toUpperCase()).filter(Boolean).join('-');
  const listas={tipos:data.orden_tipos,objetos:data.objetos,fuentes:data.fuentes,nomenclaturas:data.nomenclaturas,convocatorias:data.convocatorias,pac:data.pac};
  for(const [lista,items] of Object.entries(listas)) {
    $(lista).replaceChildren(new Option('Seleccione…',''),...(items||[]).filter(Boolean).map(x=>new Option(x,x)));
  }
  listar(preferido);
}
$('consulta').oninput=()=>listar(actual?.id);
document.querySelectorAll('[name=buscar]').forEach(el=>el.onchange=()=>listar(actual?.id));
$('nuevo').onclick=()=>{
  if (ocupado || !panel) return;
  if (modo === 'editar') {
    modo='consulta';
    listar(actual?.id);
    $('editar').focus();
    return;
  }
  if (modo !== 'consulta') return;
  modo='nuevo';solicitud=crypto.randomUUID();mostrar(null);form.elements.tipo_procedimiento.focus();
};
$('editar').onclick = () => {
  if (ocupado) return;
  if (modo === 'nuevo') {
    modo = 'consulta';
    solicitud = null;
    listar(actual?.id);
    $('nuevo').focus();
    return;
  }
  if (modo !== 'consulta' || !actual) return;
  modo = 'editar';
  mostrar(actual);
  form.elements.denominacion.focus();
};
form.onsubmit=async event=>{
  event.preventDefault();
  if(ocupado||modo==='consulta'||!form.reportValidity())return;
  const ficha=Object.fromEntries(inputs.filter(x=>!x.readOnly).map(x=>[x.name,x.value.trim()||null]));
  ficha.denominacion = form.elements.denominacion.value.trim().toLocaleUpperCase('es-PE');
  ficha.nro_ref_pac = referenciaPac.value.trim().toLocaleUpperCase('es-PE') || null;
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
cargar().then(() => {
  $('filas').querySelector('.elegida')?.focus({preventScroll:true});
}).catch(()=>{$('estado').textContent='No se pudo cargar el formulario. Recargue la página.';});
const altaNomen = $('alta-nomen');
const entidadNomen = $('entidad-nomen');
const nombreNomen = $('nombre-nomen');
const avisoNomen = $('aviso-nomen');
let gestionTipos = false;
let fichaNomen = null, accionNomen = 'consulta', cargandoNomen = false;

function controlesNomen() {
  const lectura = accionNomen === 'consulta';
  $('contador-tipo').disabled = $('abr-tipo').disabled = !gestionTipos || cargandoNomen || lectura;
  nombreNomen.disabled = cargandoNomen || lectura;
  entidadNomen.disabled = $('volver-nomen').disabled = cargandoNomen;
  $('nomen-nuevo').disabled = cargandoNomen || !entidadNomen.value;
  $('nomen-guardar').disabled = cargandoNomen || accionNomen !== 'crear';
  $('nomen-editar').disabled = cargandoNomen || !fichaNomen || accionNomen === 'crear';
  $('nomen-editar').textContent = accionNomen === 'editar' ? 'Actualizar' : 'Editar';
  $('nomen-eliminar').disabled = cargandoNomen || !lectura || !fichaNomen;
}
function numeroCorrelativo(item) {
  return Math.max(0, Number(item.correlativo) - 1);
}
$('contador-tipo').oninput = event => {
  const campo = event.target;
  campo.value = campo.value.replace(/[^0-9]/g, '');
};
function seleccionarNomen(item) {
  fichaNomen = item;
  accionNomen = 'consulta';
  $('abr-tipo').value = item?.abr ?? '';
  $('contador-tipo').value = gestionTipos && item ? numeroCorrelativo(item) : '';
  nombreNomen.value = item?.nombre ?? '';
  for (const fila of $('nomen-filas').rows) fila.setAttribute('aria-selected',String(fila.dataset.id === String(item?.id)));
  controlesNomen();
}
function dibujarNomen(filas,id) {
  const cuerpo = $('nomen-filas');
  cuerpo.replaceChildren();
  for (const item of filas) {
    const fila = cuerpo.insertRow();
    fila.dataset.id = item.id;
    const boton = document.createElement('button');
    boton.type = 'button'; boton.textContent = item.nombre;
    boton.onclick = () => { if (!cargandoNomen) { avisoNomen.textContent=''; seleccionarNomen(item); } };
    fila.insertCell().append(boton);
    if (gestionTipos) {
      for (const valor of [item.abr,numeroCorrelativo(item)]) {
        const celda = fila.insertCell();
        celda.className = 'tipo-detalle';
        celda.textContent = valor;
        celda.onclick = boton.onclick;
      }
    }
  }
  $('nomen-total').textContent = filas.length + (gestionTipos ? (filas.length === 1 ? ' tipo' : ' tipos') : (filas.length === 1 ? ' nomenclatura' : ' nomenclaturas'));
  seleccionarNomen(filas.find(i=>i.id === id) ?? null);
}
async function gestionarNomen(accion) {
  if (cargandoNomen) return;
  const entidad = entidadNomen.value || panel.ruc;
  const previa = fichaNomen;
  const valor = nombreNomen.value.trim();
  if (['crear','editar'].includes(accion) && !valor) { avisoNomen.textContent = 'Ingrese el nombre.'; return; }
  cargandoNomen = true; controlesNomen(); avisoNomen.textContent = '';
  try {
    const argumentos = {token,entidad,accion,registro:previa?.id ?? null,anterior:previa?.nombre ?? null,valor};
    if (gestionTipos) {
      argumentos.correlativo_actual = $('contador-tipo').value;
      argumentos.contador_leido = previa?.correlativo ?? null;
      argumentos.abreviatura = $('abr-tipo').value.trim();
      argumentos.abreviatura_anterior = previa?.abr ?? null;
    }
    const {data,error} = await db.rpc(gestionTipos ? 'gestionar_tipos_procedimiento' : 'gestionar_nomenclaturas_procedimiento',argumentos);
    if (error) throw error;
    entidadNomen.replaceChildren(...data.entidades.map(e=>new Option(e.nombre + ' · ' + e.ruc,e.ruc)));
    entidadNomen.value = entidad;
    if (entidad === panel.ruc) {
      const combo = $(gestionTipos ? 'tipos' : 'nomenclaturas');
      const elegida = combo.value;
      const nombres = data.filas.map(i=>i.nombre);
      if (gestionTipos) {
        panel.orden_tipos = nombres;
        panel.tipos = Object.fromEntries(data.filas.map(i=>[i.nombre,i.abr]));
      } else panel.nomenclaturas = nombres;
      combo.replaceChildren(new Option('Seleccione…',''), ...nombres.map(n=>new Option(n,n)));
      const modificada = data.filas.find(i=>i.id === data.id);
      const seleccionar = accion === 'crear' || (accion === 'editar' && elegida === previa.nombre);
      combo.value = seleccionar ? modificada.nombre : elegida;
      if (accion === 'editar' && (modificada.nombre !== previa.nombre || modificada.abr !== previa.abr)) {
        for (const r of panel.registros) {
          if (gestionTipos && (r.tipo_procedimiento === previa.nombre || r.tipo_procedimiento_abr === previa.abr)) {
            r.tipo_procedimiento = modificada.nombre;
            r.tipo_procedimiento_abr = modificada.abr;
            r.version_ficha++;
          } else if (!gestionTipos && r.nomenclatura?.trim().toUpperCase() === previa.nombre.trim().toUpperCase()) {
            r.nomenclatura = modificada.nombre;
            r.version_ficha++;
          }
        }
      }
    }
    dibujarNomen(data.filas,data.id);
    avisoNomen.textContent = {listar:'',crear:'Registro guardado.',editar:'Registro actualizado.',eliminar:'Registro eliminado.'}[accion];
  } catch (error) {
    avisoNomen.textContent = error.code === '23503' && accion === 'eliminar' ? 'No se puede eliminar: el registro ya se usa en Datos.' :
      error.code === '23514' ? 'El correlativo debe ser igual o mayor que el último número registrado.' :
      error.code === '22023' && gestionTipos ? 'Revise los campos. Ingrese un correlativo entre 0 y 2147483645.' :
      error.code === '23505' ? 'El nombre o la abreviatura ya existe en esta entidad.' :
      error.code === '40001' ? 'El registro cambió. Vuelva a abrir la lista.' : 'No se pudo completar la operación.';
  } finally { cargandoNomen = false; controlesNomen(); }
}
function abrirCatalogo(tipos) {
  if (!['nuevo','editar'].includes(modo) || ocupado || !panel) return;
  gestionTipos = tipos;
  const titulo = tipos ? 'Tipos de procedimiento' : 'Nomenclaturas';
  altaNomen.querySelector('.nomen-barra').textContent = titulo;
  $('titulo-nomen').textContent = 'Relación de ' + titulo.toLowerCase();
  const etiqueta = tipos ? 'Tipo de procedimiento' : 'Nomenclatura';
  altaNomen.querySelector('label[for="nombre-nomen"]').textContent = etiqueta;
  nombreNomen.maxLength = tipos ? 255 : 150;
  $('extras-tipo').hidden = !tipos;
  const tabla = altaNomen.querySelector('table');
  tabla.setAttribute('aria-label',titulo + ' de la entidad');
  const cabecera = tabla.tHead.rows[0];
  cabecera.replaceChildren();
  for (const texto of (tipos ? [etiqueta,'Abreviatura','Correlativo'] : [etiqueta])) {
    const th = document.createElement('th');
    th.scope = 'col'; th.textContent = texto; cabecera.append(th);
  }
  avisoNomen.textContent = '';
  entidadNomen.replaceChildren(new Option(panel.entidad + ' · ' + panel.ruc,panel.ruc));
  dibujarNomen([],null); altaNomen.showModal(); gestionarNomen('listar');
}
$('abrir-nomen').onclick = () => abrirCatalogo(false);
$('abrir-tipos').onclick = () => abrirCatalogo(true);
entidadNomen.onchange = () => { dibujarNomen([],null); gestionarNomen('listar'); };
$('nomen-nuevo').onclick = () => { seleccionarNomen(null); accionNomen='crear'; if (gestionTipos) $('contador-tipo').value = '0'; avisoNomen.textContent=''; controlesNomen(); nombreNomen.focus(); };
$('nomen-editar').onclick = () => {
  if (accionNomen === 'editar') { $('form-nomen').requestSubmit(); return; }
  accionNomen='editar'; controlesNomen(); nombreNomen.focus();
};
$('form-nomen').onsubmit = e => { e.preventDefault(); if (accionNomen !== 'consulta') gestionarNomen(accionNomen); };
  $('nomen-eliminar').onclick = async () => {
    const registro = fichaNomen;
    if (registro && await confirmarEliminacion(registro.nombre) && fichaNomen === registro) gestionarNomen('eliminar');
  };
$('volver-nomen').onclick = () => altaNomen.close();
altaNomen.oncancel = e => { if (cargandoNomen) e.preventDefault(); };
