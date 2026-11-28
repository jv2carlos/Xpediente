async function ofrecerAccesoGestion(cliente, tipo) {
  const enlace = document.getElementById('entrar-gestion');
  enlace.hidden = false;
  const token = sessionStorage.getItem('xped-perfil');
  if (!token) return;
  const {data,error} = await cliente.rpc('consultar_sesion_directorio',{token});
  const perfil = data?.[0];
  if (error || !(tipo === 'usuarios' ? perfil?.gestion_usuarios : perfil?.gestion_entidades)) return;
  const form = document.getElementById('confirmar-gestion');
  const clave = document.getElementById('clave-gestion');
  enlace.hidden = true;
  form.hidden = false;
  clave.focus();
  form.onsubmit = async event => {
    event.preventDefault();
    const boton = form.querySelector('button');
    if (boton.disabled) return;
    boton.disabled = true;
    const aviso = document.getElementById('aviso-gestion');
    try {
      const {data,error} = await cliente.functions.invoke('ingreso-perfil',{
        body:{entidad:perfil.entidad,perfil:perfil.perfil,clave:clave.value}
      });
      if (error) throw error;
      const sesion = await cliente.auth.setSession(data);
      if (sesion.error) throw sesion.error;
      location.reload();
    } catch {
      aviso.textContent = 'No se pudo verificar la contraseña de administración. Vuelva a intentarlo.';
    } finally {
      clave.value = '';
      boton.disabled = false;
    }
  };
}
