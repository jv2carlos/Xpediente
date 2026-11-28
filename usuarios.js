const qs = (id) => document.getElementById(id);
const cliente = conectarSupabase();
const panel = qs('panel-usuarios');
const form = qs('usuario-form');
const filtro = qs('filtro');
const entidad = qs('usuario-entidad');
const filas = qs('usuarios-filas');
const mensaje = qs('usuarios-mensaje');
const dni = qs('usuario-dni');
const nombre = qs('usuario-nombre');
const iniciales = qs('usuario-iniciales');
const campos = 'id,nro_dni,nombre_usuario,iniciales,ruc';
let actual = null;
let ocupado = false;
let autorizado = false;
let revision = 0;

function controles() {
  qs('guardar-usuario').disabled = ocupado || Boolean(actual);
  qs('actualizar-usuario').disabled = ocupado || !actual;
  qs('eliminar-usuario').disabled = ocupado || !actual;
  qs('nuevo-usuario').disabled = ocupado;
  filtro.disabled = ocupado;
  for (const fila of filas.rows) fila.classList.toggle('seleccionada', fila.dataset.id === String(actual?.id));
}

function seleccionar(usuario) {
  actual = usuario;
  qs('usuario-clave').value = '';
  dni.value = usuario?.nro_dni ?? '';
  nombre.value = usuario?.nombre_usuario ?? '';
  iniciales.value = usuario?.iniciales ?? '';
  entidad.value = usuario?.ruc ?? filtro.value;
  controles();
}

async function obtenerPaginas(crearConsulta) {
  const registros = [];
  const pagina = 100;
  for (let inicio = 0; ; inicio += pagina) {
    const { data, error } = await crearConsulta().range(inicio, inicio + pagina - 1);
    if (error) throw error;
    registros.push(...data);
    if (data.length < pagina) return registros;
  }
}

async function listarUsuarios() {
  const solicitud = ++revision;
  const ruc = filtro.value;
  filas.replaceChildren();
  qs('total-usuarios').textContent = 'Cargando…';
  const usuarios = await obtenerPaginas(() => {
    const consulta = cliente.from('usuarios').select(campos).order('nombre_usuario').order('id');
    return ruc ? consulta.eq('ruc', ruc) : consulta;
  });
  if (solicitud !== revision || !autorizado) return;
  for (const usuario of usuarios) {
    const fila = filas.insertRow();
    fila.dataset.id = usuario.id;
    fila.insertCell().textContent = usuario.nro_dni ?? '';
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.textContent = usuario.nombre_usuario ?? 'Usuario sin nombre';
    boton.addEventListener('click', () => { if (!ocupado) seleccionar(usuario); });
    fila.insertCell().append(boton);
    fila.insertCell().textContent = usuario.iniciales ?? '';
  }
  qs('total-usuarios').textContent = usuarios.length + (usuarios.length === 1 ? ' usuario' : ' usuarios');
  controles();
}

async function modificar(eliminar = false) {
  if (ocupado || !autorizado) return;
  if (eliminar && (!actual || !window.confirm('¿Eliminar el perfil de ' + actual.nombre_usuario + '?'))) return;
  const datos = {nro_dni:dni.value, nombre_usuario:nombre.value.trim(), iniciales:iniciales.value.trim(), ruc:entidad.value};
  if (!eliminar && (!form.reportValidity() || !datos.nombre_usuario || !datos.iniciales)) {
    mensaje.textContent = 'Complete los campos del usuario.';
    return;
  }
  const clave = eliminar ? '' : qs('usuario-clave').value;
  ocupado = true;
  controles();
  try {
    const tabla = cliente.from('usuarios');
    let consulta = eliminar ? tabla.delete() : actual ? tabla.update(datos) : tabla.insert(datos);
    if (actual) consulta = consulta.eq('id', actual.id);
    const { data, error } = await consulta.select(campos).maybeSingle();
    if (error) throw error;
    if (!data) {
      seleccionar(null);
      await listarUsuarios();
      mensaje.textContent = 'El perfil dejó de estar disponible.';
      return;
    }
    if (!autorizado) return;
    if (!eliminar) filtro.value = data.ruc;
    seleccionar(eliminar ? null : data);
    let resultadoClave = '';
    if (clave) {
      try {
        const {error} = await cliente.functions.invoke('asignar-clave-perfil', {body:{perfil:data.id, clave}});
        if (error) {
          let detalle = 'Vuelva a introducir la contraseña e intente actualizar.';
          try { detalle = (await error.context.json()).mensaje || detalle; } catch {}
          resultadoClave = 'Perfil guardado. No se confirmó la asignación de la clave. ' + detalle;
        } else {
          resultadoClave = 'Perfil guardado y contraseña asignada.';
        }
      } catch {
        resultadoClave = 'Perfil guardado. No se pudo confirmar la contraseña.';
      }
    }
    try {
      await listarUsuarios();
      mensaje.textContent = resultadoClave || (eliminar ? 'Perfil eliminado.' : 'Perfil guardado en la entidad seleccionada.');
    } catch {
      mensaje.textContent = (resultadoClave || 'Perfil guardado.') + ' Recargue la lista.';
    }
  } catch (error) {
    mensaje.textContent = error.code === '42501' ? 'La sesión no tiene permiso para modificar perfiles.'
      : error.code === '23503' ? 'La entidad ya no está disponible o el perfil tiene referencias activas.'
      : 'No se pudo completar la operación.';
  } finally {
    ocupado = false;
    controles();
  }
}

async function iniciarUsuarios() {
  if (!cliente) {
    mensaje.textContent = 'No se pudo cargar Supabase.';
    return;
  }
  cliente.auth.onAuthStateChange((evento) => {
    if (evento !== 'SIGNED_OUT') return;
    autorizado = false;
    revision += 1;
    panel.hidden = true;
    filas.replaceChildren();
    seleccionar(null);
    mensaje.textContent = 'Inicie sesión con una cuenta autorizada para gestionar usuarios.';
  });
  try {
    const { data } = await cliente.auth.getUser();
    autorizado = administraUsuarios(data.user);
    if (!autorizado) {
      panel.hidden = false;
      document.getElementById('entrar-gestion').hidden = false;
      mensaje.textContent = 'Inicie sesión con una cuenta autorizada para gestionar usuarios.';
      return;
    }
    const entidades = await obtenerPaginas(() => cliente.from('entidad')
      .select('ruc,nombre_entidad').order('nombre_entidad').order('ruc'));
    if (!autorizado) return;
    const opciones = () => entidades.map(({ruc,nombre_entidad}) => new Option(nombre_entidad + ' · ' + ruc, ruc));
    filtro.replaceChildren(new Option('Todas las entidades', ''), ...opciones());
    entidad.replaceChildren(new Option('Seleccione una entidad', ''), ...opciones());
    if (entidades.length === 1) filtro.value = entidades[0].ruc;
    seleccionar(null);
    await listarUsuarios();
    if (!autorizado) return;
    document.getElementById('campos-gestion').disabled = false;
    panel.hidden = false;
    mensaje.textContent = entidades.length ? '' : 'Registre una entidad antes de agregar usuarios.';
  } catch {
    mensaje.textContent = 'No se pudo cargar el formulario.';
  }
}

filtro.addEventListener('change', async () => {
  seleccionar(null);
  try { await listarUsuarios(); } catch { mensaje.textContent = 'No se pudo cargar el filtro.'; }
});
qs('nuevo-usuario').addEventListener('click', () => { seleccionar(null); dni.focus(); });
qs('eliminar-usuario').addEventListener('click', () => { void modificar(true); });
form.addEventListener('submit', (event) => { event.preventDefault(); void modificar(); });
iniciarUsuarios();
