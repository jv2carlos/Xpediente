const obtener = (id) => document.getElementById(id);
const formulario = obtener('entidad-form');
const nombre = obtener('nombre');
const ruc = obtener('ruc');
const siglas = obtener('siglas');
const mensaje = obtener('mensaje');
const nuevo = obtener('nuevo');
const agregar = obtener('agregar');
const editar = obtener('editar');
const eliminar = obtener('eliminar');
const filas = obtener('filas');
const cliente = conectarSupabase();
let tokenAlta = sessionStorage.getItem('xped-alta-entidad');
let actual = null;
let modo = 'consulta';
let ocupado = false;

function actualizarControles() {
  ruc.disabled = ocupado || modo !== 'nuevo';
  nombre.disabled = siglas.disabled = ocupado || !['nuevo','editar'].includes(modo);
  nuevo.disabled = ocupado;
  agregar.disabled = ocupado || modo !== 'nuevo';
  editar.disabled = ocupado || !actual || !['consulta','editar'].includes(modo);
  editar.textContent = modo === 'editar' ? 'Actualizar' : 'Editar';
  eliminar.disabled = ocupado || !actual || modo !== 'consulta';
  for (const fila of filas.rows) {
    fila.classList.toggle('seleccionada', fila.dataset.ruc === actual?.ruc);
  }
}

function seleccionar(entidad, enfocar = true) {
  actual = entidad;
  modo = !entidad && enfocar ? 'nuevo' : 'consulta';
  ruc.value = entidad?.ruc ?? '';
  nombre.value = (entidad?.nombre_entidad ?? '').toLocaleUpperCase('es');
  siglas.value = (entidad?.siglas ?? '').toLocaleUpperCase('es');
  actualizarControles();
  if (!entidad && enfocar) nombre.focus();
}

async function listar() {
  const { data, error } = tokenAlta ? await cliente.rpc('listar_entidades_para_alta',{token:tokenAlta}) : await cliente.from('entidad').select('ruc,nombre_entidad,siglas')
    .order('nombre_entidad').order('ruc');
  if (error) throw error;
  filas.replaceChildren();
  for (const entidad of data) {
    const fila = filas.insertRow();
    fila.dataset.ruc = entidad.ruc;
    fila.insertCell().textContent = entidad.ruc;
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.textContent = entidad.nombre_entidad;
    fila.addEventListener('click', () => {
      if (ocupado) return;
      seleccionar(entidad);
      mensaje.textContent = '';
    });
    fila.insertCell().append(boton);
    fila.insertCell().textContent = entidad.siglas;
  }
  actualizarControles();
}

function datosFormulario() {
  if (!formulario.reportValidity()) return null;
  const datos = {ruc: ruc.value, nombre_entidad: nombre.value.trim(), siglas: siglas.value.trim()};
  if (!datos.nombre_entidad || !datos.siglas) {
    mensaje.textContent = 'Complete el nombre y las siglas.';
    return null;
  }
  return datos;
}

function errorOperacion(error) {
  if (error.message === 'ENTIDAD_CON_DATOS') return 'No se puede eliminar la entidad porque tiene información en la tabla Datos.';
  if (error.message === 'SIGLA_HISTORICA_AMBIGUA') return 'Revise la entidad de los datos históricos antes de cambiar estas siglas.';
  if (error.code === '23505') return 'Ya existe una entidad con ese RUC.';
  if (error.code === '23503') return 'La entidad tiene usuarios asignados. Retire las asignaciones antes de eliminarla.';
  if (error.code === '42501') return 'Su cuenta no tiene permiso para esa operación.';
  return 'No se pudo completar la operación.';
}

function verificarAdministrador() {
  const dialogo=obtener('permiso-edicion');
  const clave=obtener('clave-edicion');
  const aviso=obtener('aviso-edicion');
  const confirmar=obtener('confirmar-edicion');
  const form=obtener('autenticar-edicion');
  aviso.textContent='';
  clave.value='';
  dialogo.returnValue='';
  dialogo.showModal();
  clave.focus();
  return new Promise(resolve=>{
    dialogo.addEventListener('close',()=>{clave.value='';resolve(dialogo.returnValue==='ok');},{once:true});
    obtener('cancelar-edicion').onclick=()=>dialogo.close();
    form.onsubmit=async e=>{
      e.preventDefault();
      if(confirmar.disabled)return;
      confirmar.disabled=true;
      try {
        const {data,error}=await cliente.functions.invoke('ingreso-perfil',{body:{entidad:'20172474501',perfil:59,clave:clave.value}});
        if(error)throw error;
        if(!dialogo.open)return;
        const sesion=await cliente.auth.setSession(data);
        if(sesion.error || !administraEntidades(sesion.data.user))throw new Error();
        dialogo.close('ok');
      } catch {aviso.textContent='No se pudo verificar la contraseña administrativa.';}
      finally {clave.value='';confirmar.disabled=false;}
    };
  });
}

async function guardar(operacion) {
  if (ocupado) return;
  if (operacion !== 'agregar' && !actual) return;
  const datos = operacion === 'eliminar' ? null : datosFormulario();
  if (operacion !== 'eliminar' && !datos) return;
  ocupado = true;
  actualizarControles();
  try {
    let consulta;
    if (operacion === 'eliminar') {
      const chequeo = await cliente.rpc('entidad_con_datos',{token:tokenAlta,identificador:actual.ruc});
      if (chequeo.error) throw chequeo.error;
      if (chequeo.data) {mensaje.textContent='No se puede eliminar la entidad porque tiene información en la tabla Datos.';return;}
      if (!window.confirm('¿Eliminar la entidad '+actual.nombre_entidad+' ('+actual.ruc+')?')) return;
    }
    if (operacion !== 'agregar' && tokenAlta) {
      if (!await verificarAdministrador()) return;
      tokenAlta = null;
    }
    if (operacion === 'eliminar') consulta = cliente.from('entidad').delete();
    else if (operacion === 'editar') consulta = cliente.from('entidad').update({nombre_entidad:datos.nombre_entidad,siglas:datos.siglas});
    else consulta = tokenAlta ? cliente.rpc('registrar_entidad_por_perfil',{
      token:tokenAlta, identificador:datos.ruc,nombre:datos.nombre_entidad,abreviatura:datos.siglas
    }) : cliente.from('entidad').insert(datos);
    if (operacion !== 'agregar') {
      consulta = consulta.eq('ruc', actual.ruc).eq('nombre_entidad', actual.nombre_entidad).eq('siglas', actual.siglas);
    }
    const { data, error } = await (tokenAlta ? consulta : consulta.select('ruc,nombre_entidad,siglas').maybeSingle());
    if (error) throw error;
    if (!data) {
      seleccionar(null, false);
      await listar();
      mensaje.textContent = 'La entidad cambió o dejó de estar disponible. Vuelva a seleccionarla.';
      return;
    }
    seleccionar(operacion === 'eliminar' ? null : data, false);
    try {
      await listar();
      mensaje.textContent = operacion === 'eliminar' ? 'Entidad eliminada.' : 'Entidad guardada.';
    } catch {
      mensaje.textContent = 'El cambio se guardó. Recargue la página para actualizar la lista.';
    }
  } catch (error) {
    mensaje.textContent = errorOperacion(error);
  } finally {
    ocupado = false;
    actualizarControles();
  }
}

async function iniciarGestion() {
  if (!cliente) {
    mensaje.textContent = 'No se pudo cargar Supabase. Recargue la página.';
    return;
  }
  cliente.auth.onAuthStateChange((evento) => {
    if (evento === 'SIGNED_OUT' && !tokenAlta) {
      obtener('campos-gestion').disabled = true;
      formulario.hidden = true;
      obtener('lista').hidden = true;
      filas.replaceChildren();
      seleccionar(null, false);
      mensaje.textContent = 'Inicie sesión con una cuenta administradora.';
    }
  });
  try {
    const { data } = await cliente.auth.getUser();
    if (administraEntidades(data.user)) tokenAlta = null;
    else if (!tokenAlta) {
      location.replace('./index.html?abrir=entidades&v=12');
      return;
    }
    await listar();
    seleccionar(null, false);
    document.getElementById('campos-gestion').disabled = false;
    formulario.hidden = false;
    obtener('lista').hidden = false;
    mensaje.textContent = 'Pulse Nuevo para registrar una entidad o seleccione una de la lista para editarla.';
  } catch (error) {
    if (error.code === '42501') {sessionStorage.removeItem('xped-alta-entidad');location.replace('./index.html?abrir=entidades&v=12');return;}
    mensaje.textContent = 'No se pudo cargar la lista de entidades. Recargue la página.';
  }
}

for (const campo of [nombre,siglas]) {
  campo.addEventListener('input',()=>{
    const posicion=campo.selectionStart;
    campo.value=campo.value.toLocaleUpperCase('es');
    campo.setSelectionRange(posicion,posicion);
  });
}
ruc.addEventListener('input',()=>{ruc.value=ruc.value.replace(/[^0-9]/g,'').slice(0,11);});
nuevo.addEventListener('click', () => {
  seleccionar(null);
  mensaje.textContent = '';
});
formulario.addEventListener('submit', (event) => {
  event.preventDefault();
  if (modo === 'nuevo') void guardar('agregar');
  else if (modo === 'editar') void guardar('editar');
});
editar.addEventListener('click', () => {
  if (modo === 'editar') {void guardar('editar');return;}
  modo = 'editar';
  actualizarControles();
  nombre.focus();
});
eliminar.addEventListener('click', () => { void guardar('eliminar'); });
document.querySelector('header a').addEventListener('click',async event => {
  const token=sessionStorage.getItem('xped-alta-entidad');
  if (!token) return;
  event.preventDefault();
  sessionStorage.removeItem('xped-alta-entidad');
  try {await cliente.rpc('cerrar_sesion_directorio',{token});}
  finally {location.assign('./index.html');}
});
iniciarGestion();
