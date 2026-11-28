const get = (id) => document.getElementById(id);
const acceso = get('acceso');
const sesion = get('sesion');
const seleccion = get('seleccion');
const entidades = get('entidades');
const entidadActiva = get('entidad-activa');
const estado = get('estado');
const estadoUsuarios = get('estado-usuarios');
const filas = get('filas-usuarios');
const ingresar = get('ingresar');
const salir = get('salir');
let revision = 0;

function mostrarAcceso() {
  revision += 1;
  get('dni-grid').hidden = true;
  entidades.replaceChildren();
  filas.replaceChildren();
  entidadActiva.hidden = true;
  seleccion.hidden = true;
  sesion.hidden = true;
  acceso.hidden = false;
  estado.textContent = '';
  estadoUsuarios.textContent = 'Seleccione una entidad para ver sus usuarios.';
}

async function cargarUsuarios(cliente, ruc) {
  const solicitud = ++revision;
  filas.replaceChildren();
  const opcion = entidades.selectedOptions[0];
  entidadActiva.textContent = opcion.textContent;
  entidadActiva.hidden = false;
  estadoUsuarios.textContent = 'Consultando usuarios…';

  const usuarios = [];
  const pagina = 100;
  for (let desde = 0; ; desde += pagina) {
    const { data, error } = await cliente.from('usuario_entidad')
      .select('usuario:usuarios(nro_dni,nombre_usuario,iniciales)')
      .eq('entidad_ruc', ruc).order('usuario_id').range(desde, desde + pagina - 1);

    if (solicitud !== revision) return;
    if (error) {
      estadoUsuarios.textContent = 'No se pudo consultar el directorio. Vuelva a filtrar.';
      return;
    }
    usuarios.push(...data.map((fila) => fila.usuario).filter(Boolean));
    if (data.length < pagina) break;
  }
  usuarios.sort((a, b) => (a.nombre_usuario ?? '').localeCompare(b.nombre_usuario ?? '', 'es'));

  for (const usuario of usuarios) {
    const fila = filas.insertRow();
    for (const campo of ['nro_dni', 'nombre_usuario', 'iniciales']) {
      fila.insertCell().textContent = usuario[campo] ?? '';
    }
  }
  estadoUsuarios.textContent = usuarios.length === 0 ? 'Esta entidad aún no tiene usuarios asignados.' : '';
}

async function mostrarSesion(cliente, usuario, ruc) {
  const solicitud = ++revision;
  filas.replaceChildren();
  get('dni-grid').hidden = false;
  acceso.hidden = true;
  sesion.hidden = false;
  get('administrar').hidden = !administraEntidades(usuario);
  get('gestionar-usuarios').hidden = !administraUsuarios(usuario);
  get('titulo-sesion').focus();
  estado.textContent = '';

  const asignadas = usuario?.app_metadata?.entidades_ruc;
  if (!Array.isArray(asignadas) || asignadas.length === 0) {
    estadoUsuarios.textContent = 'Su cuenta aún no tiene una entidad asignada.';
    return;
  }

  const { data, error } = await cliente.from('entidad')
    .select('ruc,nombre_entidad,siglas').in('ruc', asignadas).order('nombre_entidad');

  if (solicitud !== revision) return;
  if (error || data.length === 0) {
    estadoUsuarios.textContent = error ? 'No se pudo consultar sus entidades.' : 'Su cuenta aún no tiene una entidad disponible.';
    return;
  }

  entidades.replaceChildren(
    new Option('Seleccione una entidad', ''),
    ...data.map((item) => new Option(item.nombre_entidad + ' (' + item.siglas + ') · ' + item.ruc, item.ruc))
  );
  entidades.value = '';
  seleccion.hidden = false;
  const elegida = ruc ? data.find((item) => item.ruc === ruc) : data.length === 1 ? data[0] : null;
  if (elegida) {
    entidades.value = elegida.ruc;
    await cargarUsuarios(cliente, elegida.ruc);
  } else {
    if (ruc) estado.textContent = 'El RUC indicado no está disponible para su cuenta.';
    estadoUsuarios.textContent = 'Seleccione una entidad para consultar su directorio.';
  }
}

async function iniciar() {
  const cliente = conectarSupabase();
  if (!cliente) {
    estado.textContent = 'No se pudo cargar Supabase. Recargue la página.';
    return;
  }
  cliente.auth.onAuthStateChange((evento) => {
    if (evento === 'SIGNED_OUT') mostrarAcceso();
  });

  const destino = new URLSearchParams(location.search).get('abrir');
  get('buscar-entidad').addEventListener('click', () => location.assign('./entidades.html'));
  get('buscar-usuario').addEventListener('click', () => location.assign('./usuarios.html'));
  cliente.rpc('catalogo_entidades_acceso').then(({data,error}) => {
    const selector = get('ruc');
    if (error) {
      selector.options[0].textContent = 'Elegir después de iniciar sesión';
      return;
    }
    for (const item of data) selector.add(new Option(item.nombre_entidad + ' · ' + item.ruc, item.ruc));
  });
  const usuarioEntrada = get('correo');
  let filaActiva = null;
  function quitarSeleccion() {
    filaActiva?.classList.remove('perfil-elegido');
    filaActiva = null;
  }
  usuarioEntrada.addEventListener('input', quitarSeleccion);

  async function filtrarDirectorio(ruc) {
    if (filaActiva) {
      usuarioEntrada.value = '';
      get('clave').value = '';
      quitarSeleccion();
    }
    const solicitud = ++revision;
    filas.replaceChildren();
    estadoUsuarios.textContent = ruc ? 'Consultando usuarios…' : 'Seleccione una entidad para ver sus usuarios.';
    if (!ruc) return;
    try {
      const {data,error} = await cliente.rpc('perfiles_para_ingreso', {entidad:ruc});
      if (solicitud !== revision) return;
      if (error) throw error;
      for (const usuario of data) {
        const fila = filas.insertRow();
        const boton = document.createElement('button');
        boton.type = 'button';
        fila.dataset.perfil = String(usuario.id);
        boton.className = 'perfil-nombre';
        boton.textContent = usuario.nombre;
        fila.classList.add('perfil-acceso');
        fila.addEventListener('click', () => {
          if (filaActiva !== fila) get('clave').value = '';
          quitarSeleccion();
          filaActiva = fila;
          fila.classList.add('perfil-elegido');
          usuarioEntrada.value = usuario.nombre;
          estado.textContent = '';
          get('clave').focus();
        });
        fila.insertCell().append(boton);
        fila.insertCell().textContent = usuario.iniciales ?? '';
      }
      estadoUsuarios.textContent = data.length ? '' : 'Esta entidad aún no tiene usuarios asignados.';
    } catch {
      if (solicitud === revision) estadoUsuarios.textContent = 'No se pudo cargar el directorio.';
    }
  }
  get('ruc').addEventListener('change', () => filtrarDirectorio(get('ruc').value));
  acceso.addEventListener('reset', () => {
    estado.textContent = '';
    void filtrarDirectorio('');
  });

  acceso.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (ingresar.disabled || !acceso.reportValidity()) return;
    ingresar.disabled = true;
    estado.textContent = 'Verificando credenciales…';
    const clave = get('clave');
    const ruc = get('ruc').value;
    try {
      let respuesta;
      if (filaActiva) {
        const intercambio = await cliente.functions.invoke('ingreso-perfil', {
          body: { entidad: ruc, perfil: Number(filaActiva.dataset.perfil), clave: clave.value }
        });
        if (intercambio.error) {
          const status = intercambio.error.context?.status;
          estado.textContent = status === 429 ? 'Demasiados intentos. Espere un momento.'
            : status === 401 ? 'Revise la clave o confirme que el perfil tiene una cuenta vinculada.'
            : 'No se pudo contactar con el servicio de acceso.';
          return;
        }
        respuesta = await cliente.auth.setSession(intercambio.data);
      } else {
        respuesta = await cliente.auth.signInWithPassword({email: usuarioEntrada.value.trim(), password: clave.value});
      }
      const {data, error} = respuesta;
      if (error) {
        estado.textContent = error.status === 429 ? 'Demasiados intentos. Espere un momento.'
          : error.status === 400 || error.status === 401 ? 'Revise el correo y la clave, o confirme que su cuenta está activa.'
          : 'No pudimos iniciar sesión. Inténtelo de nuevo.';
        return;
      }
      await mostrarSesion(cliente, data.user, ruc);
      if (destino === 'usuarios' || destino === 'entidades') {
        const permitido = destino === 'usuarios' ? administraUsuarios(data.user) : administraEntidades(data.user);
        if (permitido) window.location.assign('./' + destino + '.html');
        else estado.textContent = 'Su cuenta no tiene permiso para gestionar ' + destino + '.';
      }
    } catch {
      estado.textContent = 'No se pudo completar la solicitud. Inténtelo de nuevo.';
    } finally {
      clave.value = '';
      ingresar.disabled = false;
    }
  });

  async function filtrar() {
    estado.textContent = '';
    if (!entidades.value) {
      revision += 1;
      filas.replaceChildren();
      entidadActiva.hidden = true;
      estadoUsuarios.textContent = 'Seleccione una entidad para consultar su directorio.';
      return;
    }
    try {
      await cargarUsuarios(cliente, entidades.value);
    } catch {
      estadoUsuarios.textContent = 'No se pudo consultar el directorio. Vuelva a filtrar.';
    }
  }

  entidades.addEventListener('change', filtrar);
  seleccion.addEventListener('submit', (event) => {
    event.preventDefault();
    void filtrar();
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
    if (data.session) await mostrarSesion(cliente, data.session.user, '');
    else estado.textContent = '';
  } catch {
    estado.textContent = 'No se pudo recuperar la sesión. Puede volver a ingresar.';
  } finally {
    ingresar.disabled = false;
  }
}

iniciar();

