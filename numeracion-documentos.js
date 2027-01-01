async function consultarNumeracionDocumento(registro) {
  const {data,error} = await db.rpc('numeros_documento_expediente',{token,registro});
  if (error) throw error;
  return data || {};
}
function numeroDocumento(numeros,codigo,respaldo='') {
  const numero = numeros?.[codigo]?.numero;
  return numero == null ? String(respaldo ?? '') : String(numero).padStart(3,'0');
}
function rotuloDocumento(numeros,codigo,respaldo='DOCUMENTO') {
  const tipo = String(numeros?.[codigo]?.tipo || respaldo).trim().toLocaleUpperCase('es-PE');
  return (/^[A-ZÁÉÍÓÚÑ ]+$/.test(tipo) ? tipo : respaldo) + ' N°';
}
