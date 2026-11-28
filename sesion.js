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

async function iniciar() {
  const cliente = conectarSupabase();
  if (!cliente) {
    estado.textContent = 'No se pudo cargar Supabase. Recargue la página.';
    return;
  }
  cliente.auth.onAuthStateChange((evento) => {
    if (evento === 'SIGNED_OUT') mostrarAcceso();
  });

  let perfilSesion;
  const verificacion = get('verificacion');
  let destino = new URLSearchParams(location.search).get('abrir');
  const control = get('control-gestion');
  function pedirClave(tipo) {
    destino = tipo;
    get('control-titulo').textContent = tipo === 'usuarios' ? 'Gestionar usuarios' : 'Gestionar entidades';
    get('control-etiqueta').textContent = tipo === 'entidades' ? 'Contraseña de administración de CARLOS VARGAS (Supabase)' : 'Clave de CARLOS VARGAS';
    get('control-clave').value = '';
    get('control-estado').textContent = '';
    control.showModal();
    get('control-clave').focus();
  }
  get('buscar-entidad').addEventListener('click', () => pedirClave('entidades'));
  get('buscar-usuario').addEventListener('click', () => pedirClave('usuarios'));
  get('cancelar-control').onclick = () => control.close();
  control.addEventListener('close', () => {get('control-clave').value = '';});
  get('control-form').addEventListener('submit',async event => {
    event.preventDefault();
    const boton = event.submitter;
    if (boton.disabled) return;
    boton.disabled = true;
    try {
      if (destino === 'entidades') {
        const {data,error} = await cliente.functions.invoke('ingreso-perfil',{
          body:{entidad:'20172474501',perfil:59,clave:get('control-clave').value}
        });
        if (error) {
          const status = error.context?.status;
          get('control-estado').textContent = status === 401 ? 'Use la contraseña de su cuenta de administración de Supabase.' : status === 429 ? 'Demasiados intentos. Vuelva a intentar más tarde.' : 'No se pudo contactar con el servicio de acceso.';
          return;
        }
        if (!control.open) return;
        const resultado = await cliente.auth.setSession(data);
        if (resultado.error || !administraEntidades(resultado.data.user)) throw new Error();
        location.assign('./entidades.html?v=11');
        return;
      }
      const {data:token,error} = await cliente.rpc('abrir_sesion_directorio',{
        entidad:'20172474501', perfil:59, clave:get('control-clave').value
      });
      if (error || !token) throw new Error();
      if (!control.open) { await cliente.rpc('cerrar_sesion_directorio',{token}); return; }
      sessionStorage.setItem('xped-perfil',token);
      control.close();
      location.assign('./usuarios.html');
    } catch {
      get('control-estado').textContent = 'No se pudo validar la clave del administrador.';
    } finally {
      get('control-clave').value = '';
      boton.disabled = false;
    }
  });
  cliente.rpc('catalogo_entidades_acceso').then(({data,error}) => {
    const selector = get('ruc');
    if (error) {
      selector.options[0].textContent = 'No se pudo cargar el catálogo. Recargue la página';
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
      if (!filaActiva) {
        estado.textContent = 'Seleccione su nombre en la tabla.';
        return;
      }
      const {data:token,error} = await cliente.rpc('abrir_sesion_directorio', {
        entidad:ruc, perfil:Number(filaActiva.dataset.perfil), clave:clave.value
      });
      if (error) throw error;
      if (!token) {
        estado.textContent = 'Revise su clave. Después de cinco intentos, espere 15 minutos.';
        return;
      }
      sessionStorage.setItem('xped-perfil',token);
      location.assign('./principal.html');
    } catch {
      estado.textContent = 'No se pudo completar la solicitud. Inténtelo de nuevo.';
    } finally {
      clave.value = '';
      ingresar.disabled = false;
    }
  });

  function prepararGestion(tipo) {
    const permitido = tipo === 'usuarios' ? perfilSesion.gestion_usuarios : perfilSesion.gestion_entidades;
    if (!permitido) {
      estado.textContent = 'Este perfil no tiene permiso para administrar.';
      return;
    }
    destino = tipo;
    verificacion.hidden = false;
    get('clave-admin').focus();
  }
  async function restaurar(token) {
    const {data,error} = await cliente.rpc('consultar_sesion_directorio',{token});
    if (error) throw error;
    perfilSesion = data?.[0];
    if (!perfilSesion) {
      sessionStorage.removeItem('xped-perfil');
      mostrarAcceso();
      estado.textContent = 'Su sesión terminó. Seleccione su nombre para ingresar.';
      return;
    }
    acceso.hidden = true;
    seleccion.hidden = true;
    sesion.hidden = false;
    get('titulo-sesion').textContent = 'Sesión iniciada · ' + perfilSesion.nombre;
    entidadActiva.textContent = 'RUC ' + perfilSesion.entidad;
    entidadActiva.hidden = false;
    get('administrar').hidden = !perfilSesion.gestion_entidades;
    get('gestionar-usuarios').hidden = !perfilSesion.gestion_usuarios;
    const directorio = await cliente.rpc('perfiles_para_ingreso',{entidad:perfilSesion.entidad});
    filas.replaceChildren();
    for (const usuario of directorio.data || []) {
      const fila = filas.insertRow();
      fila.insertCell().textContent = usuario.nombre;
      fila.insertCell().textContent = usuario.iniciales || '';
    }
    estadoUsuarios.textContent = directorio.error ? 'No se pudo cargar el directorio.' : '';
    estado.textContent = '';
    if (['usuarios','entidades'].includes(destino)) prepararGestion(destino);
  }
  for (const [id,tipo] of [['administrar','entidades'],['gestionar-usuarios','usuarios']]) {
    get(id).addEventListener('click',event => {event.preventDefault(); prepararGestion(tipo);});
  }
  verificacion.addEventListener('submit',async event => {
    event.preventDefault();
    const boton = verificacion.querySelector('button');
    if (boton.disabled || !perfilSesion) return;
    boton.disabled = true;
    try {
      const {data,error} = await cliente.functions.invoke('ingreso-perfil',{
        body:{entidad:perfilSesion.entidad,perfil:perfilSesion.perfil,clave:get('clave-admin').value}
      });
      if (error) throw error;
      const ses = await cliente.auth.setSession(data);
      if (ses.error) throw ses.error;
      location.assign('./' + destino + '.html');
    } catch {
      estado.textContent = 'No se pudo verificar la contraseña de administración.';
    } finally {
      get('clave-admin').value = '';
      boton.disabled = false;
    }
  });
  salir.addEventListener('click',async () => {
    const token = sessionStorage.getItem('xped-perfil');
    if (token) {
      const {error} = await cliente.rpc('cerrar_sesion_directorio',{token});
      if (error) {estado.textContent='No se pudo cerrar la sesión. Vuelva a intentar.';return;}
    }
    sessionStorage.removeItem('xped-perfil');
    location.replace('./index.html');
  });
  try {
    const previo = await cliente.auth.getSession();
    if (previo.error) throw previo.error;
    if (destino === 'entidades' && previo.data.session) {
      const {data} = await cliente.auth.getUser();
      if (administraEntidades(data.user)) {location.replace('./entidades.html?v=11');return;}
    }
    if (previo.data.session) {
      const {error} = await cliente.auth.signOut({scope:'local'});
      if (error) throw error;
    }
    const token = sessionStorage.getItem('xped-perfil');
    if (destino === 'entidades') pedirClave(destino);
    else if (token && destino === 'usuarios') await restaurar(token);
    else if (token) location.replace('./principal.html');
    else estado.textContent = '';
    ingresar.disabled = false;
  } catch {
    estado.textContent = 'No se pudo iniciar el formulario. Recargue la página.';
  }
}
iniciar();
