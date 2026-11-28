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
let actual = null;
let modo = 'nuevo';
let ocupado = false;

function actualizarControles() {
  ruc.readOnly = modo !== 'nuevo';
  nombre.readOnly = modo === 'consulta';
  siglas.readOnly = modo === 'consulta';
  nuevo.disabled = ocupado;
  agregar.disabled = ocupado || modo !== 'nuevo';
  editar.disabled = ocupado || !actual;
  eliminar.disabled = ocupado || modo !== 'consulta';
  editar.textContent = modo === 'editar' ? 'Guardar cambios' : 'Editar';
  for (const fila of filas.rows) {
    fila.classList.toggle('seleccionada', fila.dataset.ruc === actual?.ruc);
  }
}

function seleccionar(entidad, enfocar = true) {
  actual = entidad;
  modo = entidad ? 'consulta' : 'nuevo';
  ruc.value = entidad?.ruc ?? '';
  nombre.value = entidad?.nombre_entidad ?? '';
  siglas.value = entidad?.siglas ?? '';
  actualizarControles();
  if (!entidad && enfocar) nombre.focus();
}

async function listar() {
  const { data, error } = await cliente.from('entidad').select('ruc,nombre_entidad,siglas')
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
    boton.addEventListener('click', () => {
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
  if (error.code === '23505') return 'Ya existe una entidad con ese RUC.';
  if (error.code === '23503') return 'La entidad tiene usuarios asignados. Retire las asignaciones antes de eliminarla.';
  if (error.code === '42501') return 'Su cuenta no tiene permiso para esa operación.';
  return 'No se pudo completar la operación.';
}

async function guardar(operacion) {
  if (ocupado) return;
  let consulta;
  if (operacion === 'eliminar') {
    if (!actual || !window.confirm('¿Eliminar la entidad ' + actual.nombre_entidad + ' (' + actual.ruc + ')?')) return;
    consulta = cliente.from('entidad').delete();
  } else {
    const datos = datosFormulario();
    if (!datos) return;
    const {ruc: identificador, ...cambios} = datos;
    consulta = operacion === 'agregar'
      ? cliente.from('entidad').insert({ruc: identificador, ...cambios})
      : cliente.from('entidad').update(cambios);
  }

  ocupado = true;
  actualizarControles();
  try {
    if (operacion !== 'agregar') {
      consulta = consulta.eq('ruc', actual.ruc).eq('nombre_entidad', actual.nombre_entidad).eq('siglas', actual.siglas);
    }
    const { data, error } = await consulta.select('ruc,nombre_entidad,siglas').maybeSingle();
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
    if (evento === 'SIGNED_OUT') {
      formulario.hidden = true;
      obtener('lista').hidden = true;
      filas.replaceChildren();
      seleccionar(null, false);
      mensaje.textContent = 'Inicie sesión con una cuenta administradora.';
    }
  });
  try {
    const { data } = await cliente.auth.getUser();
    if (!administraEntidades(data.user)) {
      formulario.hidden = false;
      document.getElementById('entrar-gestion').hidden = false;
      mensaje.textContent = 'Inicie sesión con una cuenta administradora.';
      return;
    }
    await listar();
    document.getElementById('campos-gestion').disabled = false;
    formulario.hidden = false;
    obtener('lista').hidden = false;
    mensaje.textContent = 'Seleccione una entidad para editarla o eliminarla.';
  } catch {
    mensaje.textContent = 'No se pudo cargar la lista de entidades. Recargue la página.';
  }
}

nuevo.addEventListener('click', () => {
  seleccionar(null);
  mensaje.textContent = '';
});
formulario.addEventListener('submit', (event) => {
  event.preventDefault();
  if (modo === 'nuevo') void guardar('agregar');
  if (modo === 'editar') void guardar('editar');
});
editar.addEventListener('click', () => {
  if (modo === 'editar') {
    void guardar('editar');
    return;
  }
  modo = 'editar';
  actualizarControles();
  nombre.focus();
});
eliminar.addEventListener('click', () => { void guardar('eliminar'); });
iniciarGestion();
