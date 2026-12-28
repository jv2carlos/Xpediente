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
  // Una navegación nueva recupera el HTML que referencia los recursos publicados.
  const seccion = new URLSearchParams(location.search).get('destino');
  const compacto = window.frameElement?.closest('#acceso-modal');
  const navegador = compacto ? window.parent : window;
  if (compacto) document.body.classList.add('acceso-compacto');
  function paginaPrincipal() {
    const pagina = seccion === 'documentos' ? 'menu-documentos' : seccion === 'procedimientos' ? 'principal' : 'index';
    const url = new URL('./' + pagina + '.html', location.href);
    url.searchParams.set('v', Date.now());
    if (seccion === 'segmentacion') url.hash = seccion;
    return url.href;
  }
  const retorno = new URLSearchParams(location.hash.slice(1));
  const recuperando = retorno.get('type') === 'recovery' || new URLSearchParams(location.search).has('recuperacion');
  const cliente = conectarSupabase();
  if (!cliente) {
    get('estado-bienvenida').textContent = 'No se pudo cargar Supabase. Recargue la página.';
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
      get('estado-bienvenida').textContent = 'El enlace de recuperación venció o es inválido. Solicite uno nuevo desde Gestionar entidades.';
      return;
    }
    get('control-titulo').textContent = 'Crear nueva contraseña de Xped-X';
    get('control-etiqueta').textContent = 'Nueva contraseña para jv2carlos@gmail.com';
    const clave = get('control-clave');
    clave.autocomplete = 'new-password';
    get('recuperar-control').hidden = true;
    get('cancelar-control').onclick = async () => {
      await cliente.auth.signOut({scope:'local'});
      if (compacto) compacto.close();
      else location.replace('./index.html');
    };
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
      const redirectTo = new URL('./bienvenida.html?recuperacion=1', location.href).href;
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
      sessionStorage.setItem('xped-ultima-actividad', String(Date.now()));
      navegador.location.assign('./'+destino+'.html?v=122');
    } catch {
      get('control-estado').textContent = 'No se pudo validar la clave del administrador.';
    } finally {
      get('control-clave').value = '';
      boton.disabled = false;
    }
  });
  const bienvenida = get('bienvenida');
  const ventana = get('ventana');
  const filtro = get('filtro-entidad');
  const aviso = get('estado-bienvenida');
  const rotulo = item => item.nombre_entidad + ' · ' + item.ruc;
  let catalogo = [];
  cliente.rpc('catalogo_entidades_acceso').then(({data,error}) => {
    if (error) throw error;
    catalogo = data || [];
    filtro.replaceChildren(new Option('', '', true, true), ...catalogo.map(item => new Option(rotulo(item), item.ruc)));
    filtro.disabled = get('aceptar-entidad').disabled = !catalogo.length;
    aviso.textContent = catalogo.length ? '' : 'Aún no hay entidades registradas.';
  }).catch(() => { aviso.textContent = 'No se pudo cargar el catálogo. Recargue la página.'; });
  filtro.oninput = () => filtro.setCustomValidity('');
  get('elegir-entidad').onsubmit = evento => {
    evento.preventDefault();
    const elegida = catalogo.find(item => String(item.ruc) === filtro.value);
    if (!elegida) {
      filtro.setCustomValidity('Seleccione una entidad de la lista.');
      filtro.reportValidity();
      return;
    }
    get('ruc').value = elegida.ruc;
    get('entidad-elegida').textContent = rotulo(elegida);
    bienvenida.hidden = true;
    ventana.hidden = false;
    get('cambiar-entidad').focus();
    filtrarDirectorio(elegida.ruc);
  };
  function volverABienvenida() {
    filtrarDirectorio('');
    ventana.hidden = true;
    bienvenida.hidden = false;
    get('ruc').value = '';
    filtro.value = '';
    filtro.setCustomValidity('');
    get('entidad-elegida').textContent = '';
    filtro.focus();
  }
  get('cambiar-entidad').onclick = volverABienvenida;
  window.addEventListener('pageshow', evento => {
    if (evento.persisted) volverABienvenida();
  });
  const usuarioEntrada = get('correo');
  let filaActiva = null;
  function quitarSeleccion() {
    filaActiva?.classList.remove('perfil-elegido');
    filaActiva = null;
  }
  usuarioEntrada.addEventListener('input', quitarSeleccion);

  function moverSeleccion(evento) {
    if (evento.key !== 'ArrowDown' && evento.key !== 'ArrowUp') return;
    const desdeClave = evento.currentTarget === get('clave');
    if (desdeClave && (!filaActiva || evento.currentTarget.value)) return;
    const fila = desdeClave ? filaActiva : evento.target.closest('tr');
    if (!fila) return;
    evento.preventDefault();
    const siguiente = evento.key === 'ArrowDown' ? fila.nextElementSibling : fila.previousElementSibling;
    if (siguiente) {
      siguiente.click();
      siguiente.querySelector('button').focus({preventScroll:true});
      siguiente.scrollIntoView({block:'nearest'});
    }
  }
  filas.addEventListener('keydown', moverSeleccion);
  get('clave').addEventListener('keydown', moverSeleccion);

  async function filtrarDirectorio(ruc) {
    usuarioEntrada.value = '';
    get('clave').value = '';
    estado.textContent = '';
    quitarSeleccion();
    const solicitud = ++revision;
    filas.replaceChildren();
    estadoUsuarios.textContent = ruc ? 'Consultando usuarios…' : 'Seleccione una entidad para ver sus usuarios.';
    if (!ruc) return;
    try {
      const consulta = ['procedimientos','segmentacion'].includes(seccion)
        ? 'perfiles_procedimientos_segmentacion'
        : seccion === 'documentos' ? 'perfiles_documentos' : 'perfiles_para_ingreso';
      const {data,error} = await cliente.rpc(consulta, {entidad:ruc});
      if (solicitud !== revision) return;
      if (error) throw error;
      for (const usuario of data) {
        const fila = filas.insertRow();
        const boton = document.createElement('button');
        boton.type = 'button';
        fila.dataset.perfil = String(usuario.id);
        boton.className = 'perfil-nombre';
        boton.textContent = usuario.nombre;
        boton.title = usuario.nombre;
        fila.classList.add('perfil-acceso');
        fila.addEventListener('click', () => {
          if (filaActiva !== fila) get('clave').value = '';
          quitarSeleccion();
          filaActiva = fila;
          fila.classList.add('perfil-elegido');
          usuarioEntrada.value = usuario.nombre;
          estado.textContent = '';
          get('clave').focus({preventScroll:true});
        });
        fila.insertCell().append(boton);
        fila.insertCell().textContent = usuario.iniciales ?? '';
        fila.insertCell().textContent = fechaCorta(usuario.fecha);
      }
      estadoUsuarios.textContent = data.length ? '' : 'Esta entidad aún no tiene usuarios asignados.';
    } catch {
      if (solicitud === revision) estadoUsuarios.textContent = 'No se pudo cargar el directorio.';
    }
  }

  acceso.addEventListener('reset', evento => {
    evento.preventDefault();
    filtrarDirectorio(get('ruc').value);
  });

  const cambio = get('cambio-inicial');
  const formCambio = get('form-cambio');
  function mostrarVigencia(titulo, texto) {
    const cuadro = get('aviso-vigencia');
    get('titulo-vigencia').textContent = titulo;
    get('texto-vigencia').textContent = texto;
    // El cuadro debe cubrir también la ventana principal, incluido el cierre de bienvenida.
    const externo = compacto && seccion === 'procedimientos';
    if (externo) navegador.document.body.append(cuadro);
    return new Promise(resolve => {
      cuadro.oncancel = cuadro.querySelector('form').onsubmit = evento => {
        evento.preventDefault();
        cuadro.close();
        if (externo) document.body.append(cuadro);
        resolve();
      };
      cuadro.showModal();
    });
  }
  async function avisarCaducidad(error) {
    if (error?.message !== 'USUARIO_CADUCADO') return false;
    if (cambio.open) cambio.close();
    const aviso = 'Su acceso ha caducado. Comuníquese con el administrador para renovar su acceso.';
    estado.textContent = aviso;
    await mostrarVigencia('Acceso vencido', aviso);
    return true;
  }
  let pendiente = null;
  const abrirPrincipal = async ({token, dias, fecha}) => {
    if ([0, 1, 2].includes(dias)) {
      const plazo = ['hoy', 'mañana', 'en 2 días'][dias];
      await mostrarVigencia('Advertencia de caducidad', 'Su acceso caduca ' + plazo + ' (' + fechaCorta(fecha) + '). Comuníquese con el administrador para renovarlo.');
    }
    sessionStorage.setItem('xped-ultima-actividad', String(Date.now()));
    sessionStorage.setItem('xped-perfil', token);
    volverABienvenida();
    navegador.location.assign(paginaPrincipal());
  };
  cambio.onclose = () => { pendiente = null; formCambio.reset(); };
  cambio.oncancel = evento => { if (get('guardar-cambio').disabled) evento.preventDefault(); };
  get('cancelar-cambio').onclick = () => cambio.close();
  formCambio.onsubmit = async evento => {
    evento.preventDefault();
    const guardar = get('guardar-cambio'), aviso = get('aviso-cambio');
    if (!pendiente || guardar.disabled) return;
    const nueva = get('nueva-clave').value;
    if (!nueva.trim() || nueva.trim() === pendiente.clave || new TextEncoder().encode(nueva).length > 72) {
      aviso.textContent = 'Elige una clave diferente de tu DNI, de hasta 72 bytes.'; return;
    }
    if (nueva !== get('repetir-clave').value) { aviso.textContent = 'Las claves no coinciden.'; return; }
    guardar.disabled = get('cancelar-cambio').disabled = true;
    try {
      const {data,error} = await cliente.rpc('ingreso_con_vigencia',{...pendiente,nueva});
      if (await avisarCaducidad(error)) return;
      if (error || !data?.token || data.token === 'CAMBIO_REQUERIDO') throw new Error();
      cambio.close();
      await abrirPrincipal(data);
    } catch {
      aviso.textContent = 'No se pudo confirmar el cambio. Cancela y vuelve a iniciar sesión.';
    } finally { guardar.disabled = get('cancelar-cambio').disabled = false; }
  };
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
      const {data,error} = await cliente.rpc('ingreso_con_vigencia', {
        entidad:ruc, perfil:Number(filaActiva.dataset.perfil), clave:clave.value
      });
      if (await avisarCaducidad(error)) return;
      if (error) throw error;
      const token = data?.token;
      if (!token) {
        estado.textContent = 'Revise su clave. Después de cinco intentos, espere 15 minutos.';
        return;
      }
      if (token === 'CAMBIO_REQUERIDO') {
        pendiente = {entidad:ruc,perfil:Number(filaActiva.dataset.perfil),clave:clave.value};
        estado.textContent = '';
        get('aviso-cambio').textContent = '';
        cambio.showModal();
        get('nueva-clave').focus();
        return;
      }
      await abrirPrincipal(data);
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
    navegador.location.replace('./index.html');
  });
  try {
    const previo = await cliente.auth.getSession();
    if (previo.error) throw previo.error;
    if (previo.data.session) {
      const {error} = await cliente.auth.signOut({scope:'local'});
      if (error) throw error;
    }
    if (['entidades','usuarios','claves-asignadas'].includes(destino)) {
      pedirClave(destino);
    }
    else estado.textContent = '';
    ingresar.disabled = false;
  } catch {
    get('estado-bienvenida').textContent = 'No se pudo iniciar el formulario. Recargue la página.';
  }
}
iniciar();
