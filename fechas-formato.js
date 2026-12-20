// Las fechas de expediente son días de calendario; no se desplazan al huso del navegador.
function fechaCorta(valor) {
  const texto = String(valor ?? '').trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/.exec(texto);
  const local = iso ? null : /^(\d{1,2})([-/])(\d{1,2})\2(\d{4})$/.exec(texto);
  if (!iso && !local) return '';
  const [anio, mes, dia] = iso ? iso.slice(1) : [local[4], local[3], local[1]];
  const y = Number(anio), m = Number(mes), d = Number(dia);
  const bisiesto = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  const diasPorMes = [31, bisiesto ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (!y || m < 1 || m > 12 || d < 1 || d > diasPorMes[m - 1]) return '';
  return dia.padStart(2, '0') + '-' + mes.padStart(2, '0') + '-' + anio;
}

function fechaCortaHoy(instante = new Date()) {
  const partes = new Intl.DateTimeFormat('es-PE', {
    timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(instante);
  const valor = tipo => partes.find(parte => parte.type === tipo).value;
  return valor('day') + '-' + valor('month') + '-' + valor('year');
}

function campoFechaImpresion(etiqueta, valor = '') {
  return '<input type="text" data-fecha-impresa aria-label="' + etiqueta +
    '" title="DD-MM-AAAA" value="' + fechaCorta(valor) +
    '" style="width:100%;height:auto;border:0;background:transparent;color:inherit;font:inherit;text-align:inherit;padding:0">';
}

function validarFechasImpresion(doc) {
  for (const campo of doc.querySelectorAll('[data-fecha-impresa]')) {
    const texto = campo.value.trim();
    const fecha = fechaCorta(texto);
    campo.setCustomValidity(texto && !fecha ? 'Ingrese una fecha válida en formato DD-MM-AAAA.' : '');
    if (!campo.reportValidity()) return false;
    campo.value = fecha;
  }
  return true;
}

// Cada vista puede abrirse en otra pestaña como documento independiente.
function scriptFechasImpresion() {
  return '<script>' + fechaCorta.toString() + `
    document.addEventListener('input', event => {
      const campo = event.target;
      if (!campo.matches('[data-fecha-impresa]')) return;
      const invalida = campo.value.trim() && !fechaCorta(campo.value);
      campo.setCustomValidity(invalida ? 'Ingrese una fecha válida en formato DD-MM-AAAA.' : '');
    });
    document.addEventListener('focusout', event => {
      const campo = event.target;
      if (!campo.matches('[data-fecha-impresa]')) return;
      if (campo.validity.valid) campo.value = fechaCorta(campo.value);
    });
    window.addEventListener('beforeprint', () => {
      for (const campo of document.querySelectorAll('[data-fecha-impresa]')) {
        if (campo.validity.valid) campo.value = fechaCorta(campo.value);
      }
    });
  </script>`;
}
