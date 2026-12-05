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
  const retorno = new URLSearchParams(location.hash.slice(1));
  const recuperando = retorno.get('type') === 'recovery' || new URLSearchParams(location.search).has('recuperacion');
  const cliente = conectarSupabase();
  if (!cliente) {
    estado.textContent = 'No se pudo cargar Supabase. Recargue la página.';
    return;
  }
  cliente.auth.onAuthStateChange((evento) => {
    if (evento === 'SIGNED_OUT') mostrarAcceso();
  });

  let destino = new URLSearchParams(location.search).get('abrir');
  const control = get('control-gestion');
  if (recuperando) {
    const {data,error} = await cliente.auth.getUser();
    if (error || !data.user || retorno.get('type') !== 'recovery' || data.user.email?.toLowerCase() !== 'jv2carlos@gmail.com') {
      estado.textContent = 'El enlace de recuperación venció o es inválido. Solicite uno nuevo desde Gestionar entidades.';
      return;
    }
    get('control-titulo').textContent = 'Crear nueva contraseña de Xped-X';
    get('control-etiqueta').textContent = 'Nueva contraseña para jv2carlos@gmail.com';
    const clave = get('control-clave');
    clave.autocomplete = 'new-password';
    get('recuperar-control').hidden = true;
    get('cancelar-control').onclick = async () => { await cliente.auth.signOut({scope:'local'}); location.replace('./index.html'); };
    control.showModal();
    get('control-form').onsubmit = async event => {
      event.preventDefault();
      const boton = event.submitter;
      boton.disabled = true;
      try {
        const respuesta = await cliente.auth.updateUser({password:clave.value});
        if (respuesta.error) {get('control-estado').textContent = respuesta.error.message;return;}
        clave.value = '';
        await cliente.auth.signOut({scope:'local'});
        location.replace('./index.html?abrir=entidades&v=69');
      } finally {boton.disabled = false;}
    };
    return;
  }
  get('recuperar-control').onclick = async event => {
    const boton = event.currentTarget;
    boton.disabled = true;
    try {
      const redirectTo = new URL('./index.html?recuperacion=1', location.href).href;
      const {error} = await cliente.auth.resetPasswordForEmail('jv2carlos@gmail.com',{redirectTo});
      get('control-estado').textContent = error ? 'No se pudo enviar el enlace. Espere unos minutos y vuelva a intentar.' : 'Revise el correo de jv2carlos@gmail.com y abra el enlace de recuperación.';
    } catch {get('control-estado').textContent = 'No se pudo conectar con Supabase.';}
    finally {boton.disabled = false;}
  };
  function pedirClave(tipo) {
    destino = tipo;
    get('control-titulo').textContent = {usuarios:'Gestionar usuarios', entidades:'Gestionar entidades', 'claves-asignadas':'Consultar claves asignadas'}[tipo];
    get('control-etiqueta').textContent = 'Contraseña de jv2carlos@gmail.com en Supabase Auth';
    get('control-clave').value = '';
    get('control-estado').textContent = '';
    control.showModal();
    get('control-clave').focus();
  }
  get('consultar-claves').onclick = () => pedirClave('claves-asignadas');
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
      const {data,error} = await cliente.auth.signInWithPassword({email:'jv2carlos@gmail.com',password:get('control-clave').value});
      if (error) throw error;
      if (!control.open || !(destino === 'entidades' ? administraEntidades(data.user) : administraUsuarios(data.user))) {
        await cliente.auth.signOut({scope:'local'});
        throw new Error();
      }
      location.assign('./'+destino+'.html?v=68');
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
        fila.insertCell().textContent = usuario.fecha ? usuario.fecha.split('-').reverse().join('/') : '';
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
      location.assign('./principal.html?v=64');
    } catch {
      estado.textContent = 'No se pudo completar la solicitud. Inténtelo de nuevo.';
    } finally {
      clave.value = '';
      ingresar.disabled = false;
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
    if (previo.data.session) {
      const {error} = await cliente.auth.signOut({scope:'local'});
      if (error) throw error;
    }
    const token = sessionStorage.getItem('xped-perfil');
    if (['entidades','usuarios','claves-asignadas'].includes(destino)) {
      pedirClave(destino);
    }
    else if (token) location.replace('./principal.html?v=64');
    else estado.textContent = '';
    ingresar.disabled = false;
  } catch {
    estado.textContent = 'No se pudo iniciar el formulario. Recargue la página.';
  }
}
iniciar();
