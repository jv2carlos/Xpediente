(() => {
  const $ = id => document.getElementById(id);
  const ventana = $('herramientas'), pregunta = $('ht-pregunta');
  const mensaje = texto => $('ht-estado').textContent = texto;
  let cliente, copia, ocupado = false, reloj, urlRespaldo;
  function bloqueo(valor) {
    ocupado = valor;
    for (const boton of ventana.querySelectorAll('button')) boton.disabled = valor;
  }
  function salir() {
    clearTimeout(reloj);
    copia = null;
    if (urlRespaldo) URL.revokeObjectURL(urlRespaldo);
    urlRespaldo = null;
    $('ht-descarga').hidden = true;
    $('ht-descarga').removeAttribute('href');
    const anterior = cliente;
    cliente = null;
    if (anterior) void anterior.auth.signOut({scope:'local'}).catch(() => {});
    $('ht-panel').hidden = true;
    $('ht-acceso').hidden = false;
    $('ht-acceso').reset();
    $('ht-archivo').value = '';
    $('ht-respaldo').value = '';
    if (pregunta.open) pregunta.close();
  }
  async function ejecutar(operacion) {
    if (ocupado) return;
    bloqueo(true);
    try { await operacion(); }
    catch (error) {
      if (error.code === '42501' || error.code === 'PGRST303') {
        salir();
        mensaje('Acceso denegado o vencido. Ingrese la contraseña del propietario.');
      } else if (error.message === 'REVISAR_TABLAS_LIMPIEZA') {
        mensaje('La estructura de la base cambió. Revise las tablas antes de limpiar.');
      } else if (error.message === 'DATOS_CAMBIARON') {
        copia = null;
        mensaje('Los registros operativos cambiaron. Pulse Limpiar DB otra vez para revisar la confirmación actualizada.');
      } else if (error.message === 'USUARIO_CON_DATOS' || error.message === 'ENTIDAD_CON_DATOS') {
        mensaje('La limpieza fue rechazada por registros vinculados. No se completó la operación.');
      } else if (error.code === '55P03' || error.code === '57014') {
        mensaje('La base está ocupada. La operación fue cancelada; vuelva a consultar antes de intentar de nuevo.');
      } else if (error.code === '21000') {
        mensaje('Supabase rechazó la operación por una condición de borrado. Actualice la página y vuelva a intentar.');
      } else if (error.message === 'DESTINO_OCUPADO') {
        mensaje('Restauración cancelada. La base ya contiene datos operativos o contadores activos.');
      } else if (error.message === 'CATALOGOS_DISTINTOS') {
        mensaje('Los catálogos o las entidades actuales difieren del ZIP. No se reemplazaron.');
      } else if (['RESPALDO_INVALIDO','ESQUEMA_DISTINTO'].includes(error.message) || /^(22|23)/.test(error.code)) {
        mensaje('El respaldo está incompleto, alterado o es incompatible con esta base. No se restauró ningún registro.');
      } else mensaje('No se pudo confirmar el resultado. Vuelva a consultar los registros.'+(error.code ? ' Código: '+error.code : ''));
    } finally { bloqueo(false); }
  }
  async function consultar(accion, revision='', confirmacion='') {
    const {data,error} = await cliente.rpc('herramientas_xped',{accion,revision,confirmacion});
    if (error) throw error;
    return data;
  }
  function cifras(info) {
    const t = info.tablas;
    $('ht-cifras').textContent = t['public.entidad']+' entidades · '+t['public.usuarios']+' usuarios · '+t['public.datos']+' expedientes · '+info.contadores+' contadores de procesos por reiniciar';
  }
  $('abrir-herramientas').onclick = () => {
    mensaje('');
    ventana.showModal();
    $('ht-clave').focus();
  };
  ventana.oncancel = e => { if (ocupado) e.preventDefault(); };
  ventana.onclose = salir;
  $('ht-cerrar').onclick = () => ventana.close();
  $('ht-acceso').onsubmit = e => {
    e.preventDefault();
    ejecutar(async () => {
      const clave = $('ht-clave').value;
      salir();
      mensaje('Verificando acceso…');
      cliente = window.supabase.createClient('https://nctnqitbjxbxlufcltzn.supabase.co','sb_publishable_vXaf87WuzVPemRbwltMgBQ_SAo6Dv30',
        {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'xped-herramientas'}});
      const {error} = await cliente.auth.signInWithPassword({email:'jv2carlos@gmail.com',password:clave});
      if (error) { salir(); mensaje('No se pudo validar la contraseña del propietario.'); return; }
      cifras(await consultar('resumen'));
      $('ht-acceso').hidden = true;
      $('ht-panel').hidden = false;
      mensaje('Acceso temporal de 10 minutos. Guarde el ZIP en un lugar privado.');
      reloj = setTimeout(function expirar() {
        if (pregunta.open) pregunta.close('no');
        if (ocupado) { reloj = setTimeout(expirar,1000); return; }
        salir();
        mensaje('Sesión vencida. Vuelva a ingresar la contraseña.');
      },600000);
    });
  };

  function sqlRestauracion(datos,secuencias) {
    const tablas = Object.keys(datos);
    const sql = ['-- Ejecutar como propietario únicamente en una base vacía con el mismo esquema.',
      'begin;', 'set local standard_conforming_strings = on;'];
    for (const tabla of tablas) {
      sql.push('lock table '+tabla+' in access exclusive mode;',
        'do $$ begin if exists(select from '+tabla+') then raise exception \'Destino con datos\'; end if; end $$;',
        'alter table '+tabla+' disable trigger user;');
    }
    for (const tabla of tablas) {
      if (datos[tabla] === '[]') continue;
      sql.push('insert into '+tabla+' overriding system value select * from jsonb_populate_recordset(null::'+tabla+", '"+datos[tabla].replaceAll("'","''")+"'::jsonb);");
    }
    for (const tabla of tablas) sql.push('alter table '+tabla+' enable trigger user;');
    sql.push(secuencias || '', 'commit;');
    return sql.join('\n');
  }
  async function huella(archivo) {
    const bytes = await crypto.subtle.digest('SHA-256',await archivo.arrayBuffer());
    return Array.from(new Uint8Array(bytes)).join('-');
  }
  $('ht-backup').onclick = () => ejecutar(async () => {
    if (!cliente) return;
    cifras(await consultar('resumen'));
    mensaje('Descargando el asistente para Windows…');
    try {
      const respuesta = await fetch('./respaldo/Backup-Xpediente.cmd', {cache:'no-store'});
      if (!respuesta.ok) throw Error();
      const contenido = await respuesta.text();
      if (!contenido.startsWith('@echo off') || !contenido.includes('pg_dump.exe')) throw Error();
      const url = URL.createObjectURL(new Blob([contenido.replace(/\r?\n/g,'\r\n')],{type:'application/octet-stream'}));
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = 'Backup-Xpediente.cmd';
      enlace.click();
      setTimeout(() => URL.revokeObjectURL(url),60000);
      mensaje('Abra Backup-Xpediente.cmd desde Descargas. Espere «Respaldo listo y verificado» en la ventana local. El ZIP se guarda en esa misma carpeta.');
    } catch { mensaje('No se pudo descargar el asistente. Revise la conexión y vuelva a intentarlo.'); }
  });
  $('ht-parcial').onclick = () => ejecutar(async () => {
    mensaje('Preparando respaldo…');
    let etapa = 'consultar la base';
    try {
    const {datos,migraciones,secuencias,...info} = await consultar('respaldo');
    etapa = 'crear el archivo ZIP';
    cifras(info);
    const zip = new JSZip();
    const fecha = new Date().toISOString();
    zip.file('resumen.json',JSON.stringify({fecha,...info},null,2));
    for (const [tabla,contenido] of Object.entries(datos)) zip.file('datos/'+tabla.replaceAll('"','')+'.json',contenido);
    for (const m of migraciones) zip.file('migraciones/'+m.version+'_'+m.nombre.replace(/[^a-z0-9_-]/gi,'_')+'.sql',m.sql+';\n');
    zip.file('restaurar_datos.sql',sqlRestauracion(datos,secuencias));
    zip.file('LEEME.txt',[
      'Xpediente · Respaldo lógico de las tablas de la aplicación · '+fecha,
      'Contiene datos personales. No lo publique ni lo comparta con una IA.',
      'El historial de migraciones es de referencia. Puede contener cargas iniciales y no incluye cambios manuales.',
      'En Herramientas, seleccione Restaurar DB y elija este ZIP. La base debe tener la misma estructura y estar vacía o recién limpiada.',
      'Revise las migraciones y las referencias a cuentas de Supabase Auth antes de ejecutar restaurar_datos.sql como propietario.',
      'Se excluyen sesiones, claves de acceso, cuentas de Auth, configuración del servicio y archivos de Storage.',
      'Debe volver a asignar las contraseñas de los usuarios restaurados. Este archivo no reemplaza un respaldo completo de Supabase.'
    ].join('\n'));
    etapa = 'comprimir el archivo ZIP';
    const blob = await zip.generateAsync({type:'blob',compression:'DEFLATE'});
    // Comprueba la integridad y el número de registros antes de iniciar la descarga.
    etapa = 'comprobar el archivo ZIP';
    await JSZip.loadAsync(await blob.arrayBuffer(),{checkCRC32:true});
    await leerRespaldo(blob,Object.keys(info.tablas),true);
    copia = {revision:info.revision,hash:await huella(blob),size:blob.size};
    if (urlRespaldo) URL.revokeObjectURL(urlRespaldo);
    urlRespaldo = URL.createObjectURL(blob);
    const enlace = $('ht-descarga');
    enlace.download = 'Xpediente_'+fecha.replace(/[:.]/g,'-')+'.zip';
    enlace.href = urlRespaldo;
    enlace.hidden = false;
    mensaje('ZIP generado y comprobado. Si la descarga no inicia, pulse Guardar ZIP manualmente.');
    enlace.click();
    } catch (error) {
      if (error.code === '42501' || error.code === 'PGRST303') throw error;
      mensaje('No se pudo '+etapa+'. '+(error.code ? 'Código: '+error.code+'. ' : '')+'Intente nuevamente.');
    }
  });
  async function preguntar(palabra, titulo, detalle) {
    $('ht-alerta').textContent = titulo;
    $('ht-detalle').textContent = detalle;
    $('ht-instruccion').textContent = 'Escriba '+palabra+' y confirme con Sí.';
    const frase = $('ht-frase');
    frase.value = '';
    $('ht-si').disabled = true;
    frase.oninput = () => $('ht-si').disabled = frase.value !== palabra;
    return new Promise(resolve => {
      pregunta.onclose = () => { if (!pregunta.open) resolve(false); };
      pregunta.oncancel = () => resolve(false);
      $('ht-no').onclick = () => { pregunta.close(); resolve(false); };
      $('ht-confirmar').onsubmit = e => {
        e.preventDefault();
        if (frase.value === palabra) { pregunta.close(); resolve(true); }
      };
      pregunta.showModal();
    });
  }
  async function confirmarLimpieza() {
    const info = await consultar('previsualizar_limpieza');
    cifras(info);
    const t = info.tablas;
    const palabra = 'LIMPIAR';
    const detalle =
      'Se eliminarán los datos de TODAS las entidades. Esta acción es irreversible. Guarde un respaldo completo antes de continuar.\n\n'+
      'Se borrarán '+t['public.datos']+' procedimientos, '+t['public."Expedientes"']+' expedientes de contratación, sus cotizaciones, contactos, ofertas, cuadros comparativos y buenas pro.\n\n'+
      'También se eliminarán certificaciones, evaluadores, adjudicaciones, segmentaciones PAC, dependencias, nomenclaturas, días no hábiles particulares, '+t['public.usuarios']+' usuarios de Xpediente con sus claves, sesiones y vínculos, y '+(t['public.entidad']-info.conservar)+' entidades sin tipos.\n\n'+
      'Los contadores de procesos, documentos, cotizaciones (CTZ) y cuadros comparativos (CC) volverán a cero.\n\n'+
      'Se conservarán los tipos de documento de las entidades retenidas, tipo_procedimientos, ModalidadPago, Segmentacion, f_financ, objeto_conv, '+info.conservar+' entidades vinculadas, el calendario general y el acceso del propietario de Supabase.';
    const acepta = await preguntar(palabra,'Advertencia de eliminación permanente',detalle);
    if (!acepta || !cliente) { mensaje('Operación cancelada.'); return; }
    mensaje('Procesando…');
    await consultar('limpiar',info.revision,palabra);
    copia = null;
    sessionStorage.removeItem('xped-perfil');
    const resultado = 'Limpieza completada. Contadores de procesos, documentos, CTZ y CC en cero.';
    mensaje(resultado);
    try { cifras(await consultar('resumen')); } catch { mensaje(resultado+' Vuelva a abrir Herramientas para actualizar las cifras.'); }
  }
  async function leerRespaldo(archivo, tablas, generado=false) {
    if ((!generado && !/\.zip$/i.test(archivo.name)) || archivo.size > 64*1024*1024) throw Error('RESPALDO_INVALIDO');
    const zip = await JSZip.loadAsync(await archivo.arrayBuffer(),{checkCRC32:true});
    let disponibles = 64*1024*1024;
    async function leer(ruta) {
      const entrada = zip.file(ruta);
      if (!entrada || entrada._data.uncompressedSize > disponibles) throw Error('RESPALDO_INVALIDO');
      const bytes = await entrada.async('uint8array');
      disponibles -= bytes.length;
      if (disponibles < 0) throw Error('RESPALDO_INVALIDO');
      return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
    }
    const resumen = JSON.parse(await leer('resumen.json'));
    if (!/^[a-f0-9]{64}$/.test(resumen.revision) ||
        Object.keys(resumen.tablas).length !== tablas.length) throw Error('RESPALDO_INVALIDO');
    const datos = {};
    for (const tabla of tablas) {
      const texto = await leer('datos/'+tabla.replaceAll('"','')+'.json');
      const filas = JSON.parse(texto);
      if (!Array.isArray(filas) || filas.length !== resumen.tablas[tabla]) throw Error('RESPALDO_INVALIDO');
      // Conservar los números decimales y los identificadores tal como se exportaron.
      datos[tabla] = texto;
    }
    return {datos,resumen};
  }
  async function prepararCompleto(archivo,zip) {
    const dumps = Object.keys(zip.files).filter(n=>/^BD\/Xpediente(?:-93)?\.dump$/.test(n));
    if(dumps.length!==1 || !zip.file('WEB/index.html') || !zip.file('LEEME-Migracion.html')) throw Error();
    const manifest=zip.file('SHA256SUMS.txt');
    const dump=zip.file(dumps[0]);
    if(!manifest || manifest._data.uncompressedSize>4*1024*1024 || dump._data.uncompressedSize>512*1024*1024) throw Error();
    const filas=(await manifest.async('string')).split(/\r?\n/).filter(x=>x.slice(66)===dumps[0]);
    const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
    const bytes=await dump.async('uint8array');
    if(filas.length!==1 || String.fromCharCode(...bytes.slice(0,5))!=='PGDMP' ||
       await digest(bytes)!==filas[0].slice(0,64).toLowerCase()) throw Error();
    const hash=await digest(await archivo.arrayBuffer());
    const acepta=await preguntar('RESTAURAR','Advertencia de restauración completa',
      archivo.name+'\n\nSe recuperarán los datos de todas las entidades, usuarios, claves, expedientes, cotizaciones y contadores en la base de Xpediente. El destino debe estar vacío o recién limpiado y tener la misma estructura. Se conservarán las cuentas de Supabase Auth. No se reactivarán sesiones.\n\nUtilice únicamente copias propias de confianza. ¿Desea descargar el asistente de restauración para Windows?');
    if(!acepta || !cliente){ mensaje('Restauración cancelada.');return; }
    const respuesta=await fetch('./respaldo/Restaurar-Xpediente.cmd',{cache:'no-store'});
    if(!respuesta.ok) throw Error();
    const plantilla=await respuesta.text();
    if(!plantilla.startsWith('@echo off') || !plantilla.includes('__ZIP_SHA256__')) throw Error();
    const url=URL.createObjectURL(new Blob([plantilla.replace('__ZIP_SHA256__',hash).replace(/\r?\n/g,'\r\n')],{type:'application/octet-stream'}));
    const enlace=document.createElement('a');
    enlace.href=url;
    enlace.download='Restaurar-Xpediente.cmd';
    enlace.click();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
    mensaje('Abra Restaurar-Xpediente.cmd en Descargas y elija el mismo ZIP. Confirme el destino en la ventana local. La descarga no modifica la base.');
  }
  $('ht-restaurar').onclick = () => {
    $('ht-respaldo').value = '';
    $('ht-respaldo').click();
  };
  $('ht-respaldo').onchange = () => ejecutar(async () => {
    const archivo = $('ht-respaldo').files[0];
    if (!archivo) return;
    $('ht-respaldo').value = '';
    mensaje('Comprobando el ZIP y la base de destino…');
    const info = await consultar('resumen');
    cifras(info);
    try {
      const zip=await JSZip.loadAsync(archivo);
      if(zip.file('SHA256SUMS.txt') || Object.keys(zip.files).some(n=>n.endsWith('.dump'))){
        mensaje('Verificando el respaldo completo en este equipo…');
        await prepararCompleto(archivo,zip);
        return;
      }
    } catch {mensaje('No se pudo validar el ZIP o descargar el asistente. Compruebe el archivo y la conexión. La base sigue intacta.');return;}
    let respaldo;
    try { respaldo = await leerRespaldo(archivo,Object.keys(info.tablas)); }
    catch { mensaje('Seleccione un ZIP válido de Xpediente, completo y de hasta 64 MB de datos.'); return; }
    const {datos,resumen} = respaldo, t = resumen.tablas;
    const detalle = archivo.name+'\n\nSe recuperarán los registros de todas las entidades, incluidos '+
      t['public.usuarios']+' usuarios, '+t['public.usuario_entidad']+' vínculos y '+t['public.datos']+
      ' expedientes. Se restablecerán los contadores del respaldo.\n\nLa base debe estar vacía o recién limpiada. Las claves y sesiones no están en el ZIP. Deberá asignar nuevas claves en Relación de usuarios.\n\n¿Desea restaurar la base de datos?';
    const acepta = await preguntar('RESTAURAR','Advertencia de restauración',detalle);
    if (!acepta || !cliente) { mensaje('Restauración cancelada.'); return; }
    mensaje('Restaurando registros…');
    const {data,error} = await cliente.rpc('restaurar_xped',{
      datos, sello:resumen.revision, revision:info.revision, confirmacion:'RESTAURAR'
    });
    if (error) throw error;
    copia = null;
    cifras(data);
    mensaje('Restauración completada. Asigne las claves de los usuarios antes de iniciar sesión.');
  });
  $('ht-limpiar').onclick = () => {
    ejecutar(confirmarLimpieza);
  };
  $('ht-verificar').onclick = () => {
    $('ht-archivo').value = '';
    $('ht-archivo').click();
  };
  $('ht-archivo').onchange = () => ejecutar(async () => {
    const archivo = $('ht-archivo').files[0];
    if (!archivo) return;
    try {
      if (!copia || archivo.size !== copia.size || await huella(archivo) !== copia.hash) {
        mensaje('El archivo no coincide con el último ZIP generado en esta sesión.'); return;
      }
      await JSZip.loadAsync(await archivo.arrayBuffer(),{checkCRC32:true});
      mensaje('ZIP descargado verificado correctamente.');
    } catch { mensaje('No se pudo verificar el ZIP descargado.'); }
  });
})();
