const url = 'https://nctnqitbjxbxlufcltzn.supabase.co';
const publishableKey = 'sb_publishable_vXaf87WuzVPemRbwltMgBQ_SAo6Dv30';
const get = (id) => document.getElementById(id);
const acceso = get('acceso');
const sesion = get('sesion');
const seleccion = get('seleccion');
const entidades = get('entidades');
const entidadActiva = get('entidad-activa');
const estado = get('estado');
const ingresar = get('ingresar');
const salir = get('salir');
let autorizadas = [];
let revision = 0;

function mostrarAcceso() {
  revision += 1;
  autorizadas = [];
  entidades.replaceChildren();
  entidadActiva.textContent = '';
  entidadActiva.hidden = true;
  seleccion.hidden = true;
  sesion.hidden = true;
  acceso.hidden = false;
  estado.textContent = '';
}

function seleccionarEntidad(entidad) {
  seleccion.hidden = true;
  get('titulo-sesion').textContent = 'Sesión iniciada';
  entidadActiva.textContent = entidad.nombre_entidad + ' (' + entidad.siglas + ') · RUC ' + entidad.ruc;
  entidadActiva.hidden = false;
  estado.textContent = '';
  get('titulo-sesion').focus();
}

async function mostrarEntidades(cliente, ruc) {
  const solicitud = ++revision;
  acceso.hidden = true;
  sesion.hidden = false;
  get('titulo-sesion').textContent = 'Seleccione su entidad';
  get('titulo-sesion').focus();
  estado.textContent = 'Consultando entidades autorizadas…';

  const { data, error } = await cliente.from('entidad').select('ruc,nombre_entidad,siglas').order('nombre_entidad');
  if (solicitud !== revision) return;
  if (error) {
    estado.textContent = 'No pudimos consultar sus entidades. Cierre sesión e inténtelo de nuevo.';
    return;
  }

  autorizadas = data;
  if (autorizadas.length === 0) {
    estado.textContent = 'Su cuenta todavía no tiene una entidad asignada.';
    return;
  }

  const entidad = ruc ? autorizadas.find((item) => item.ruc === ruc) : null;
  if (entidad || (!ruc && autorizadas.length === 1)) {
    seleccionarEntidad(entidad ?? autorizadas[0]);
    return;
  }

  entidades.replaceChildren(...autorizadas.map((item) => new Option(
    item.nombre_entidad + ' (' + item.siglas + ') · ' + item.ruc, item.ruc
  )));
  seleccion.hidden = false;
  estado.textContent = ruc ? 'El RUC indicado no está disponible para su cuenta.' : '';
}

async function iniciar() {
  if (!window.supabase) {
    estado.textContent = 'No se pudo cargar la conexión. Recargue la página para intentarlo de nuevo.';
    return;
  }

  const cliente = window.supabase.createClient(url, publishableKey);
  cliente.auth.onAuthStateChange((evento) => {
    if (evento === 'SIGNED_OUT') mostrarAcceso();
  });

  acceso.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (ingresar.disabled || !acceso.reportValidity()) return;
    ingresar.disabled = true;
    estado.textContent = 'Verificando credenciales…';
    const clave = get('clave');
    const ruc = get('ruc').value;
    try {
      const { error } = await cliente.auth.signInWithPassword({
        email: get('correo').value.trim(),
        password: clave.value,
      });
      if (error) {
        estado.textContent = error.status === 429
          ? 'Demasiados intentos. Espere un momento y vuelva a intentarlo.'
          : error.status === 400 || error.status === 401
            ? 'Revise el correo y la clave, o confirme que su cuenta está activa.'
            : 'No pudimos iniciar sesión. Inténtelo de nuevo.';
        return;
      }
      await mostrarEntidades(cliente, ruc);
    } catch {
      estado.textContent = 'No se pudo completar la solicitud. Inténtelo de nuevo.';
    } finally {
      clave.value = '';
      ingresar.disabled = false;
    }
  });

  acceso.addEventListener('reset', () => { estado.textContent = ''; });
  seleccion.addEventListener('submit', (event) => {
    event.preventDefault();
    const entidad = autorizadas.find((item) => item.ruc === entidades.value);
    if (entidad) seleccionarEntidad(entidad);
  });

  salir.addEventListener('click', async () => {
    salir.disabled = true;
    try {
      const { error } = await cliente.auth.signOut({ scope: 'local' });
      if (error) throw error;
      mostrarAcceso();
      acceso.reset();
      get('correo').focus();
    } catch {
      estado.textContent = 'No se pudo cerrar la sesión. Inténtelo de nuevo.';
    } finally {
      salir.disabled = false;
    }
  });

  try {
    const { data, error } = await cliente.auth.getSession();
    if (error) throw error;
    if (data.session) await mostrarEntidades(cliente, '');
    else estado.textContent = '';
  } catch {
    estado.textContent = 'No se pudo recuperar la sesión. Puede volver a ingresar.';
  } finally {
    ingresar.disabled = false;
  }
}

iniciar();
