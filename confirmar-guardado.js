const preguntarRegistro = (() => {
  const dialogo = document.createElement('dialog');
  dialogo.id = 'confirmar-guardado';
  dialogo.setAttribute('aria-labelledby', 'pregunta-guardado');
  dialogo.innerHTML = '<span class="signo-pregunta" aria-hidden="true">?</span><h3 id="pregunta-guardado"></h3><form method="dialog"><button type="submit" value="si">Sí</button><button type="submit" value="no" autofocus>No</button></form>';
  document.body.append(dialogo);

  let resolver;
  function terminar(aceptado) {
    dialogo.close();
    resolver(aceptado);
    resolver = null;
  }
  dialogo.oncancel = evento => { evento.preventDefault(); terminar(false); };
  dialogo.querySelector('form').onsubmit = evento => {
    evento.preventDefault();
    terminar(evento.submitter?.value === 'si');
  };
  return pregunta => {
    if (dialogo.open) return Promise.resolve(false);
    dialogo.querySelector('h3').textContent = pregunta;
    return new Promise(resolve => { resolver = resolve; dialogo.showModal(); });
  };
})();

function confirmarEliminacion(registro) {
  return preguntarRegistro('¿Está seguro de eliminar este registro? ' + registro);
}

(() => {
  let autorizado = null;
  document.addEventListener('submit', async evento => {
    const formulario = evento.target;
    if (!formulario.hasAttribute('data-confirmar-guardado') || autorizado === formulario) return;
    evento.preventDefault();
    evento.stopImmediatePropagation();
    const boton = evento.submitter;
    if (!await preguntarRegistro('¿Está seguro de guardar el expediente?')) return;
    if (!formulario.isConnected || boton?.disabled) return;
    autorizado = formulario;
    try {
      if (boton) formulario.requestSubmit(boton);
      else formulario.requestSubmit();
    } finally { autorizado = null; }
  }, true);
})();
