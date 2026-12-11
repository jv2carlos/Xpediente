const $ = id => document.getElementById(id);
const expedientes = [
  {entidad:'Universidad de ejemplo',codigo:'LP-ABR-002',nombre:'Adquisición de equipos de laboratorio',monto:'S/ 325,658.00',evaluador:'Comité'},
  {entidad:'Universidad de ejemplo',codigo:'LP-001',nombre:'Adquisición de equipos informáticos',monto:'S/ 105,458.00',evaluador:'Oficial de Compras'},
  {entidad:'Municipalidad de ejemplo',codigo:'CP-001',nombre:'Servicio de mantenimiento del parque municipal',monto:'S/ 212,500.00',evaluador:'Comité'}
];
let actual, instalacion;
function elegir(registro,fila) {
  actual = registro;
  for (const otra of $('filas').rows) {
    otra.classList.toggle('activa',otra === fila);
    otra.tabIndex = otra === fila ? 0 : -1;
  }
  $('detalle').hidden = !actual;
  if (!actual) return;
  $('codigo').textContent = actual.codigo;
  $('descripcion').textContent = actual.nombre;
  $('cuantia').textContent = actual.monto;
  $('evaluador').textContent = actual.evaluador;
}
function listar() {
  const texto = $('buscar').value.trim().toLocaleLowerCase('es');
  const disponibles = expedientes.filter(r => r.entidad === $('entidad').value && (r.codigo+' '+r.nombre).toLocaleLowerCase('es').includes(texto));
  $('filas').replaceChildren();
  for (const r of disponibles) {
    const fila = $('filas').insertRow();
    fila.insertCell().textContent = r.codigo;
    fila.insertCell().textContent = r.nombre;
    fila.onclick = () => { elegir(r,fila); fila.focus({preventScroll:true}); };
    fila.onkeydown = evento => {
      if (!['ArrowUp','ArrowDown'].includes(evento.key)) return;
      evento.preventDefault();
      (evento.key === 'ArrowUp' ? fila.previousElementSibling : fila.nextElementSibling)?.click();
    };
  }
  elegir(disponibles[0],$('filas').rows[0]);
  $('vacio').hidden = disponibles.length > 0;
}
$('ingreso').onsubmit = evento => {
  evento.preventDefault();
  $('nombre-entidad').textContent = $('entidad').value;
  $('inicio').hidden = true;
  $('panel').hidden = false;
  listar();
  $('filas').rows[0]?.focus({preventScroll:true});
};
$('buscar').oninput = listar;
$('salir').onclick = () => {
  $('panel').hidden = true;
  $('inicio').hidden = false;
  $('entidad').value = $('buscar').value = '';
  $('entidad').focus();
};
$('abrir').onclick = () => {
  $('referencia').textContent = actual.codigo+' · '+actual.evaluador;
  $('fecha').value = actual.fecha || '';
  $('precisiones').value = actual.precisiones ?? 'Adjunto el pliego de absolución de consultas y observaciones.';
  $('solicitud').returnValue = '';
  $('solicitud').showModal();
};
$('solicitud').addEventListener('close', () => {
  if ($('solicitud').returnValue === 'guardar') {
    actual.fecha = $('fecha').value;
    actual.precisiones = $('precisiones').value;
  }
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>{});
function instalada() {
  return matchMedia('(display-mode: standalone)').matches || navigator.standalone;
}
$('instalar').hidden = Boolean(instalada());
window.addEventListener('beforeinstallprompt', evento => { evento.preventDefault(); instalacion = evento; });
window.addEventListener('appinstalled', () => { $('instalar').hidden = $('ayuda').hidden = true; instalacion = null; });
$('instalar').onclick = async () => {
  if (instalacion) {
    const solicitud = instalacion;
    instalacion = null;
    await solicitud.prompt();
    return;
  }
  $('ayuda').textContent = 'En Android, abre el menú de Chrome y elige Instalar aplicación o Agregar a la pantalla principal. En iPhone, abre esta página en Safari y usa Compartir → Agregar a inicio.';
  $('ayuda').hidden = false;
};
