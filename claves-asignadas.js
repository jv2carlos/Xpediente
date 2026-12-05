const cliente = conectarSupabase();
const perfiles = document.getElementById('perfiles');
const aviso = document.getElementById('aviso');
document.getElementById('cerrar').onclick = async () => {
  perfiles.replaceChildren();
  try { await cliente?.auth.signOut({scope:'local'}); }
  finally { location.replace('./index.html?v=71'); }
};
async function consultar() {
  const {data,error} = await cliente.auth.getUser();
  if (error || !administraUsuarios(data.user)) {
    location.replace('./index.html?abrir=claves-asignadas&v=71');
    return;
  }
  const filas = document.createDocumentFragment();
  let total = 0;
  const limite = 100;
  for (;;) {
    const {data:pagina,error} = await cliente.rpc('consultar_claves_asignadas')
      .order('entidad').order('usuario').order('id').range(total,total+limite-1);
    if (error) throw error;
    for (const perfil of pagina) {
      const fila = document.createElement('tr');
      const fecha = perfil.fecha ? perfil.fecha.split('-').reverse().join('/') : '';
      for (const valor of [perfil.entidad,perfil.usuario,perfil.iniciales,fecha,perfil.asignada ? 'Asignada' : 'Sin asignar',perfil.dni]) {
        fila.insertCell().textContent = valor ?? '';
      }
      const nombre = document.createElement('button');
      nombre.type = 'button';
      nombre.textContent = perfil.usuario;
      nombre.setAttribute('aria-pressed','false');
      fila.cells[1].replaceChildren(nombre);
      fila.onclick = () => {
        seleccionado?.fila.classList.remove('elegido');
        seleccionado?.nombre.setAttribute('aria-pressed','false');
        seleccionado = {perfil,fila,nombre};
        fila.classList.add('elegido');
        nombre.setAttribute('aria-pressed','true');
        restablecer.disabled = false;
        aviso.textContent = 'Seleccionado: ' + perfil.usuario;
      };
      filas.append(fila);
    }
    total += pagina.length;
    if (pagina.length < limite) break;
  }
  perfiles.replaceChildren(filas);
  aviso.textContent = total === 1 ? '1 usuario' : total + ' usuarios';
}
const restablecer = document.getElementById('restablecer');
const editor = document.getElementById('editor');
const nueva = document.getElementById('nueva');
const resultado = document.getElementById('resultado');
const guardar = document.getElementById('guardar');
const cancelar = document.getElementById('cancelar');
let seleccionado = null;
restablecer.onclick = () => {
  if (!seleccionado) return;
  document.getElementById('destinatario').textContent = seleccionado.perfil.usuario + ' · ' + seleccionado.perfil.entidad;
  resultado.textContent = '';
  editor.showModal();
  nueva.focus();
};
cancelar.onclick = () => editor.close();
editor.oncancel = evento => { if (guardar.disabled) evento.preventDefault(); };
editor.onclose = () => { nueva.value = ''; };
document.getElementById('form-clave').onsubmit = async evento => {
  evento.preventDefault();
  if (guardar.disabled || !seleccionado) return;
  if (new TextEncoder().encode(nueva.value).length > 72) {
    resultado.textContent = 'La clave supera el máximo de 72 bytes.';
    return;
  }
  guardar.disabled = cancelar.disabled = nueva.disabled = true;
  try {
    const {error} = await cliente.rpc('asignar_clave_directorio',{perfil:seleccionado.perfil.id,clave:nueva.value});
    if (error) throw error;
    seleccionado.fila.cells[4].textContent = 'Asignada';
    aviso.textContent = 'Clave restablecida para ' + seleccionado.perfil.usuario + '.';
    editor.close();
  } catch (error) {
    resultado.textContent = error.code === '42501' ? 'Tu sesión no está autorizada para este usuario.' : 'No se pudo confirmar el guardado. Vuelve a intentarlo.';
  } finally {
    guardar.disabled = cancelar.disabled = nueva.disabled = false;
  }
};
consultar().catch(() => {aviso.textContent = 'No se pudo consultar el listado con esta cuenta.';});
