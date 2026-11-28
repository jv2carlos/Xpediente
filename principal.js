const cliente = conectarSupabase();
const campo = id => document.getElementById(id);
const token = sessionStorage.getItem('xped-perfil');
function volver() {
  sessionStorage.removeItem('xped-perfil');
  location.replace('./index.html');
}
async function cargar() {
  if (!token) return volver();
  const {data,error} = await cliente.rpc('consultar_sesion_directorio',{token});
  if (error) throw error;
  const perfil = data?.[0];
  if (!perfil) return volver();
  campo('nombre').textContent = perfil.nombre;
  campo('entidad').textContent = 'RUC ' + perfil.entidad;
  campo('usuarios').hidden = !perfil.gestion_usuarios;
  campo('entidades').hidden = !perfil.gestion_entidades;
  campo('acciones').hidden = false;
  campo('estado').textContent = '';
}
campo('salir').onclick = async () => {
  const {error} = await cliente.rpc('cerrar_sesion_directorio',{token});
  if (error) {campo('estado').textContent = 'No se pudo cerrar la sesión. Intente nuevamente.';return;}
  volver();
};
cargar().catch(() => {campo('estado').textContent='No se pudo comprobar la sesión. Recargue la página.';});