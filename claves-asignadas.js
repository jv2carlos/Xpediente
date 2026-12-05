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
      for (const valor of [perfil.entidad,perfil.usuario,perfil.iniciales,fecha,perfil.asignada ? 'Asignada' : 'Sin asignar']) {
        fila.insertCell().textContent = valor ?? '';
      }
      filas.append(fila);
    }
    total += pagina.length;
    if (pagina.length < limite) break;
  }
  perfiles.replaceChildren(filas);
  aviso.textContent = total === 1 ? '1 usuario' : total + ' usuarios';
}
consultar().catch(() => {aviso.textContent = 'No se pudo consultar el listado con esta cuenta.';});
