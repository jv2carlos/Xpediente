const qs = (id) => document.getElementById(id);
const cliente = conectarSupabase();
const panel = qs('panel-usuarios');
const form = qs('usuario-form');
const filtro = qs('filtro');
const entidad = qs('usuario-entidad');
const tipoUsuario = qs('usuario-tipo');
const filas = qs('usuarios-filas');
const mensaje = qs('usuarios-mensaje');
const dni = qs('usuario-dni');
const nombre = qs('usuario-nombre');
const iniciales = qs('usuario-iniciales');
const caduca = qs('usuario-caduca');
const campos = 'id,nro_dni,nombre_usuario,iniciales,ruc,TipoUser,FechaCaduca';
const tokenAlta = null;
let altaLimitada = false;
let actual = null;
let modo = 'consulta';
let ocupado = false;
let autorizado = false;
let revision = 0;

function controles() {
  const bloqueado = ocupado || modo === 'consulta';
  for (const campo of [dni,nombre,iniciales,entidad,tipoUsuario,caduca]) campo.disabled = bloqueado;
  qs('usuario-clave').disabled = bloqueado || (altaLimitada && modo === 'editar');
  qs('guardar-usuario').disabled = ocupado || modo !== 'nuevo';
  qs('actualizar-usuario').textContent = modo === 'editar' ? 'Actualizar' : 'Editar';
  qs('actualizar-usuario').disabled = ocupado || !actual;
  qs('eliminar-usuario').disabled = ocupado || !actual || modo !== 'consulta';
  qs('nuevo-usuario').disabled = ocupado;
  for (const fila of filas.rows) fila.classList.toggle('seleccionada', fila.dataset.id === String(actual?.id));
}

function seleccionar(usuario, nuevoModo = 'consulta') {
  modo = nuevoModo;
  actual = usuario;
  qs('usuario-clave').value = '';
  dni.value = usuario?.nro_dni ?? '';
  dni.required = true;
  const clave = qs('usuario-clave');
  clave.required = !usuario;
  qs('ayuda-clave').textContent = usuario ? 'La clave actual se conserva.' : 'Clave de ingreso del nuevo usuario.';
  nombre.value = usuario?.nombre_usuario ?? '';
  iniciales.value = usuario?.iniciales ?? '';
  entidad.value = usuario?.ruc ?? (nuevoModo === 'nuevo' ? filtro.value : '');
  caduca.value = usuario?.FechaCaduca ?? '';
  tipoUsuario.value = usuario?.TipoUser === 'Invitado' ? 'Invitado1' : (!usuario?.TipoUser || usuario.TipoUser === 'User' ? 'User1' : usuario.TipoUser);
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
  let usuarios;
  if (altaLimitada) {
    if (!ruc) {qs('total-usuarios').textContent='Seleccione una entidad.';return;}
    const {data,error}=await cliente.rpc('perfiles_para_ingreso',{entidad:ruc});
    if(error) throw error;
    usuarios=data.map(item=>({id:item.id,nombre_usuario:item.nombre,iniciales:item.iniciales,ruc}));
  } else {
    usuarios=await obtenerPaginas(()=>{
      const consulta=cliente.from('usuarios').select(campos).order('nombre_usuario').order('id');
      return ruc ? consulta.eq('ruc',ruc) : consulta;
    });
  }
  if (solicitud !== revision || !autorizado) return;
  for (const usuario of usuarios) {
    const fila = filas.insertRow();
    fila.dataset.id = usuario.id;
    const celdaDni=fila.insertCell();
    celdaDni.hidden=altaLimitada;
    celdaDni.textContent=usuario.nro_dni ?? '';
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.textContent = usuario.nombre_usuario ?? 'Usuario sin nombre';
    fila.addEventListener('click', async () => {
      if (ocupado) return;
      seleccionar(usuario);
      if (!altaLimitada) return;
      const solicitudDni=++revision;
      qs('actualizar-usuario').disabled=true;
      try {
        const {data,error}=await cliente.rpc('dni_ficha_usuario',{token:tokenAlta,perfil:usuario.id,entidad:usuario.ruc});
        if(solicitudDni!==revision || actual!==usuario || modo!=='consulta') return;
        if(error) throw error;
        dni.value=data ?? '';
        controles();
      } catch {
        if(actual===usuario) mensaje.textContent='No se pudo consultar el DNI. Seleccione la fila nuevamente.';
      }
    });
    fila.insertCell().append(boton);
    fila.insertCell().textContent = usuario.iniciales ?? '';
    fila.insertCell().textContent = usuario.TipoUser === 'Invitado' ? 'Invitado1' : (!usuario.TipoUser || usuario.TipoUser === 'User' ? 'User1' : usuario.TipoUser);
    fila.insertCell().textContent = fechaCorta(usuario.FechaCaduca) || '—';
  }
  qs('total-usuarios').textContent = usuarios.length + (usuarios.length === 1 ? ' usuario' : ' usuarios');
  controles();
}

async function modificar(eliminar = false) {
  if (ocupado || !autorizado) return;
  if (eliminar && (!actual || modo !== 'consulta')) return;
  if (!eliminar && modo === 'consulta') return;
  const datos = {nro_dni:dni.value, nombre_usuario:nombre.value.trim().toLocaleUpperCase('es'), iniciales:iniciales.value.trim().toLocaleUpperCase('es'), ruc:entidad.value, TipoUser:tipoUsuario.value, FechaCaduca:caduca.value || null};
  if (!eliminar && (!form.reportValidity() || !datos.nombre_usuario || !datos.iniciales)) {
    mensaje.textContent = 'Complete los campos del usuario.';
    return;
  }
  const clave = eliminar ? '' : qs('usuario-clave').value;
  ocupado = true;
  controles();
  try {
    if (eliminar) {
      const chequeo=await cliente.rpc('usuario_con_datos',{token:tokenAlta,perfil:actual.id});
      if (chequeo.error) throw chequeo.error;
      if (chequeo.data) {mensaje.textContent='No se puede eliminar al usuario porque tiene registros en la tabla Datos.';return;}
      if (!await confirmarEliminacion(actual.nombre_usuario)) return;
    }
    if (altaLimitada && actual) {
      const {error}=await cliente.rpc('modificar_ficha_usuario',{
        token:tokenAlta,perfil:actual.id,accion:eliminar?'eliminar':'editar',
        anterior_nombre:actual.nombre_usuario,anterior_ini:actual.iniciales,anterior_ruc:actual.ruc,
        documento:datos.nro_dni||null,nombre:datos.nombre_usuario,inicial:datos.iniciales,entidad:datos.ruc
      });
      if(error) throw error;
      if (!eliminar) filtro.value=datos.ruc;
      seleccionar(null);
      mensaje.textContent=eliminar?'Usuario eliminado.':'Usuario actualizado.';
      try {await listarUsuarios();} catch {mensaje.textContent+=' Recargue para actualizar la lista.';}
      return;
    }
    if (!actual && !eliminar) {
      const {error}=await cliente.rpc('registrar_usuario_con_caducidad',{
        caducidad:datos.FechaCaduca, tipo_usuario:datos.TipoUser, documento:datos.nro_dni, nombre:datos.nombre_usuario,
        inicial:datos.iniciales, entidad:datos.ruc, clave
      });
      if (error) throw error;
      seleccionar(null);
      mensaje.textContent='Usuario guardado con el RUC '+datos.ruc+'.';
      try {await listarUsuarios();} catch {mensaje.textContent+=' Recargue para actualizar la lista.';}
      return;
    }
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
    seleccionar(eliminar || (filtro.value && filtro.value !== data.ruc) ? null : data);
    let resultadoClave = '';
    if (clave) {
      try {
        const {error} = await cliente.rpc('asignar_clave_directorio', {perfil:data.id, clave});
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
    mensaje.textContent = error.message === 'USUARIO_CON_DATOS' ? 'No se puede eliminar al usuario porque tiene registros en la tabla Datos.'
      : error.message === 'ADMIN_ACTIVO' ? 'Este perfil administra la aplicación.'
      : error.message === 'ENTIDAD_VINCULADA' ? 'El usuario tiene documentos o una cuenta vinculada a su entidad.'
      : error.message === 'INICIALES_HISTORICAS' ? 'Hay documentos históricos pendientes de asignar con estas iniciales.'
      : error.message === 'FICHA_CAMBIO' || error.code === 'P0002' ? 'El usuario cambió o dejó de estar disponible. Vuelva a cargar la lista.'
      : error.code === '23505' ? 'Ya existe un usuario con ese DNI o nombre en la entidad.'
      : error.code === '22023' ? 'Revise el DNI, la entidad, las iniciales y la clave (de 1 a 72 bytes).'
      : error.code === '42501' ? 'La sesión no tiene permiso para modificar perfiles.'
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
    if (evento !== 'SIGNED_OUT' || altaLimitada) return;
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
    let entidades;

    if (!autorizado) {
      sessionStorage.removeItem('xped-alta-usuario');
      location.replace('./index.html?abrir=usuarios&v=13');
      return;
    }
    if (altaLimitada) {
      const {data,error}=await cliente.rpc('catalogo_entidades_acceso');
      if (error) throw error;
      entidades=data;
      qs('usuario-clave').required=true;
      qs('ayuda-clave').textContent='Clave de ingreso del nuevo usuario.';
      filas.closest('table').querySelector('th').hidden=true;
    } else {
      entidades=await obtenerPaginas(() => cliente.from('entidad').select('ruc,nombre_entidad').order('nombre_entidad').order('ruc'));
    }
    if (!autorizado) return;
    const opciones = () => entidades.map(({ruc,nombre_entidad}) => new Option(nombre_entidad + ' · ' + ruc, ruc));
    filtro.replaceChildren(new Option(altaLimitada ? 'Seleccione una entidad' : 'Todas las entidades', ''), ...opciones());
    entidad.replaceChildren(new Option('Seleccione una entidad', ''), ...opciones());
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

dni.addEventListener('input',()=>{dni.value=dni.value.replace(/[^0-9]/g,'').slice(0,8);});
for(const campo of [nombre,iniciales]) campo.addEventListener('blur',()=>{campo.value=campo.value.toLocaleUpperCase('es');});
filtro.addEventListener('change', async () => {
  if (!ocupado && modo === 'consulta') seleccionar(null);
  try { await listarUsuarios(); } catch { mensaje.textContent = 'No se pudo cargar el filtro.'; }
});
qs('nuevo-usuario').addEventListener('click', () => { seleccionar(null, 'nuevo'); dni.focus(); });
qs('actualizar-usuario').addEventListener('click', () => {
  if (ocupado || !actual) return;
  if (modo === 'editar') { form.requestSubmit(); return; }
  modo = 'editar';
  controles();
  nombre.focus();
});
qs('eliminar-usuario').addEventListener('click', () => { void modificar(true); });
form.addEventListener('submit', (event) => { event.preventDefault(); void modificar(); });
document.querySelector('header a').addEventListener('click',async event=>{
  if (!sessionStorage.getItem('xped-alta-usuario')) return;
  event.preventDefault();
  sessionStorage.removeItem('xped-alta-usuario');
  try {await cliente.rpc('cerrar_sesion_directorio',{token:tokenAlta});}
  finally {location.assign('./index.html');}
});
iniciarUsuarios();

(() => {
  const grid = document.getElementById('grid-usuarios');
  const ayuda = document.getElementById('ayuda-tipos-usuarios');
  if (!grid || !ayuda) return;
  let puntero = false, teclado = false;
  function colocar() {
    if (ayuda.hidden) return;
    const g = grid.getBoundingClientRect(), a = ayuda.getBoundingClientRect();
    const margen = 12, espacio = 10;
    const ancho = document.documentElement.clientWidth;
    const alto = document.documentElement.clientHeight;
    let x = g.left, y = g.bottom + espacio;
    if (g.right + espacio + a.width <= ancho - margen) {
      x = g.right + espacio; y = g.top;
    } else if (y + a.height > alto - margen && g.top - espacio - a.height >= margen) {
      y = g.top - espacio - a.height;
    }
    ayuda.style.left = Math.max(margen, Math.min(x, ancho - a.width - margen)) + 'px';
    ayuda.style.top = Math.max(margen, Math.min(y, alto - a.height - margen)) + 'px';
  }
  function mostrar() { ayuda.hidden = false; colocar(); }
  function ocultar() { ayuda.hidden = true; }
  grid.addEventListener('pointerenter', e => {
    if (e.pointerType !== 'mouse') return;
    puntero = true; mostrar();
  });
  grid.addEventListener('pointerleave', () => { puntero = false; if (!teclado) ocultar(); });
  grid.addEventListener('pointerdown', () => { puntero = false; teclado = false; ocultar(); });
  grid.addEventListener('focusin', e => {
    teclado = e.target.matches(':focus-visible');
    if (teclado) mostrar();
  });
  grid.addEventListener('focusout', e => {
    if (!grid.contains(e.relatedTarget)) { teclado = false; if (!puntero) ocultar(); }
  });
  grid.addEventListener('keydown', e => {
    if (e.key === 'Escape') { puntero = false; teclado = false; ocultar(); }
  });
  window.addEventListener('resize', colocar);
  window.addEventListener('scroll', colocar, true);
  ayuda.querySelector('img').addEventListener('load', colocar);
})();
