(() => {
  const titulos = ['Tipo','Usuario','Meta','N.º RQ','FuenteFinan','CCP','Monto','Número y nomenclatura','Denominación','Cuantía','Objeto contractual','Ítem','RUC destino','Razón social','Monto adjudicado','N.º documento perfeccionado','Fecha de contrato','Plazo','Fecha de estado','Estado'];
  const anchos = [3,2.4,2,4,3,4,5,7,23,5,5,3,5,7,5,6,3.6,1.8,4.5,6];
  const totalAnchos = anchos.reduce((total, ancho) => total + ancho, 0);
  const comparar = new Intl.Collator('es', {numeric:true,sensitivity:'base'});
  function ordenarProcedimientos(a,b) {
    return comparar.compare(b.tipo_procedimiento_abr ?? '',a.tipo_procedimiento_abr ?? '') ||
      comparar.compare(a.nro_procedimiento ?? '',b.nro_procedimiento ?? '') ||
      comparar.compare(codigoExpediente(a),codigoExpediente(b)) || a.id-b.id;
  }
  const grupos = [['Tipo de procedimiento',2,'#ffcc48'],['Requerimiento y certificación',5,'#f1b486'],['Procedimiento de selección',3,'#dfb3dc'],['Objeto',1,'#dfb3dc'],['Postor adjudicado',4,'#ffd46a'],['Contrato · O/C · O/S',3,'#dda3ce'],['Actividades',1,'#afd3ed'],['Procedimiento',1,'#afd3ed']];
  const montos = new Set([6,9,14]);
  const paleta = ['#ffe4a2','#cde6fc','#d8f0cf','#e8d7fa','#ffcfc9','#bcebe7','#ffd6ec','#e8e1bc','#c7d5fa','#ebd2b8','#d3eee0'];
  const limpiar = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const esc = v => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  let expedientes=[], visibles=[], colores=new Map(), cargando=false, cargado=false;
  function filas(r) {
    const cert = r.certificaciones || [[r.fuente_f,r.nro_ccp_siaf,null]];
    const post = r.adjudicaciones || [['',r.ruc_destino,r.razon_social,r.monto_adjudicado_s,r.nro_documento_perfeccionado,r.fecha_contrato]];
    return Array.from({length:Math.max(1,cert.length,post.length)}, (_,i)=>{
      const c=cert[i] || [], p=post[i] || [];
      return [r.tipo_procedimiento_abr,r.ini,r.meta,r.nro_rq,c[0],c[1],c[2],codigoExpediente(r),r.denominacion,r.cuantia,r.objeto_contractual,p[0],p[1],p[2],p[3],p[4],fechaCorta(p[5]),p[6] ?? r.plazo_entrega,fechaCorta(r.fecha_estado),r.etapa_seleccion];
    });
  }
  const detalle = i => [4,5,6,11,12,13,14,15,16,17].includes(i);
  function claseEstado(valor) {
    const estado=limpiar(valor);
    if(estado.includes('desierto')) return 'rep-desierto';
    if(estado.includes('contratado')) return 'rep-contratado';
    if(estado.includes('consent')) return 'rep-consentir';
    if(estado.includes('integrar') || estado.includes('integraci')) return 'rep-integrar';
    if(estado.includes('buena pro')) return 'rep-buena-pro';
    return '';
  }
  function tabla() {
    const repeticiones=new Map();
    for(const r of visibles) for(const linea of filas(r)) {
      const ccp=limpiar(linea[5]);
      if(ccp) repeticiones.set(ccp,(repeticiones.get(ccp) || 0)+1);
    }
    const cab1=grupos.map(([t,n,color])=>'<th colspan="'+n+'" style="background:'+color+'">'+t+'</th>').join('');
    const cab2=titulos.map(t=>'<th>'+t+'</th>').join('');
    const cuerpo=visibles.map(r=>{
      const lineas=filas(r);
      return lineas.map((linea,k)=>'<tr>'+linea.map((v,i)=>{
        if(k && !detalle(i)) return '';
        return '<td'+(!detalle(i)?' rowspan="'+lineas.length+'"':'')+([0,7].includes(i)?' style="background:'+colores.get(r.tipo_procedimiento_abr)+'"':'')+' class="'+[i===8?'rep-denominacion':'',montos.has(i)?'rep-monto':'',[3,4,17].includes(i)?'rep-centro':'',[16,18].includes(i)?'rep-derecha':'',i===5 && limpiar(v) && repeticiones.get(limpiar(v))>1?'rep-duplicado':'',i===19?claseEstado(v):''].filter(Boolean).join(' ')+'"'+'>'+esc(montos.has(i)&&v!=null&&v!==''?moneda.format(v):v)+'</td>';
      }).join('')+'</tr>').join('');
    }).join('');
    return '<table><colgroup>'+anchos.map((n,i)=>{
      const base=n*100/totalAnchos+'%';
      const ancho=base;
      return '<col style="width:'+ancho+'">';
    }).join('')+'</colgroup><thead><tr>'+cab1+'</tr><tr style="background:#e6eff5">'+cab2+'</tr></thead><tbody>'+cuerpo+'</tbody></table>';
  }
  function filtrar() {
    const campo=$('rep-opciones').querySelector(':checked').value, texto=limpiar($('rep-buscar').value);
    visibles=expedientes.filter(r=>{
      const opciones={tipo:[r.tipo_procedimiento_abr,r.tipo_procedimiento],numero:[r.nro_procedimiento,codigoExpediente(r)],descripcion:[r.denominacion],rq:[r.nro_rq],meta:[r.meta],usuario:puedeBuscar?[r.ini,r.nombre_usuario]:[]};
      return opciones[campo].some(v=>limpiar(v).includes(texto));
    });
    $('rep-grid').innerHTML=tabla();
    $('rep-previa').disabled=$('rep-excel').disabled=!visibles.length;
    if(cargado) $('rep-estado').textContent='N.º de procedimientos: '+visibles.length;
  }
  let clientePropietario=null, entidadElegida=null, revision=0, puedeBuscar=false;
  async function cargarReporte(ruc=null) {
    const turno=++revision;
    cargando=true; cargado=false; expedientes=[]; visibles=[]; $('rep-grid').replaceChildren();
    $('rep-previa').disabled=$('rep-excel').disabled=true;
    $('rep-estado').textContent='Cargando procedimientos…';
    try {
      const cliente=clientePropietario || db;
      const {data,error}=await cliente.rpc('informe_reporte_entidad',{token,entidad_ruc:ruc});
      if(error) throw error;
      if(turno!==revision) return;
      entidadElegida=data.ruc;
      const entidades=clientePropietario ? data.entidades : [{ruc:data.ruc,nombre_entidad:data.nombre_entidad}];
      $('rep-entidad').replaceChildren(...entidades.map(e=>new Option(e.nombre_entidad+' · '+e.ruc,e.ruc)));
      $('rep-entidad').value=data.ruc;
      $('rep-entidad').disabled=!clientePropietario;
      puedeBuscar=data.puede_buscar_usuario;
      const radio=$('rep-opciones').querySelector('[value="usuario"]');
      radio.disabled=!puedeBuscar;
      if(radio.disabled && radio.checked) $('rep-opciones').querySelector('[value="descripcion"]').checked=true;
      expedientes=data.procedimientos.slice().sort(ordenarProcedimientos);
      colores=new Map([...new Set(expedientes.map(r=>r.tipo_procedimiento_abr))].sort().map((t,i)=>[t,t==='LP'?'#fff2b8':t==='COMPRE'?'#e5d4f6':paleta[i] || '#d3eee0']));
      cargado=true; filtrar();
    } catch {
      if(turno===revision) $('rep-estado').textContent='No se pudo cargar el reporte para esta entidad.';
    } finally {if(turno===revision) cargando=false;}
  }
  $('reporte-principal').onclick=async()=>{
    if(!panel || ocupado || cargando) return;
    $('rep-buscar').value=''; $('rep-dialog').showModal(); await cargarReporte();
  };
  $('rep-entidad').onchange=()=>{ $('rep-buscar').value=''; void cargarReporte($('rep-entidad').value); };
  function solicitarEntidades(){ $('rep-clave').value=''; $('rep-acceso-mensaje').textContent=''; $('rep-acceso').showModal(); }
  $('rep-entidad-control').addEventListener('dblclick', solicitarEntidades);
  $('rep-entidad-control').addEventListener('keydown', evento=>{if(evento.target===$('rep-entidad-control') && ['Enter',' '].includes(evento.key)){evento.preventDefault(); solicitarEntidades();}});
  $('rep-acceso-cancelar').onclick=()=>$('rep-acceso').close();
  $('rep-acceso').onclose=()=>{ $('rep-clave').value=''; };
  $('rep-acceso-form').onsubmit=async evento=>{
    evento.preventDefault();
    const boton=evento.submitter; boton.disabled=true;
    let temporal;
    try {
      temporal=window.supabase.createClient('https://nctnqitbjxbxlufcltzn.supabase.co','sb_publishable_vXaf87WuzVPemRbwltMgBQ_SAo6Dv30',
        {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'xped-reporte-temporal'}});
      const {error}=await temporal.auth.signInWithPassword({email:'jv2carlos@gmail.com',password:$('rep-clave').value});
      if(error) throw error;
      const prueba=await temporal.rpc('informe_reporte_entidad',{token,entidad_ruc:null});
      if(prueba.error || !prueba.data.entidades.length) throw Error('Permiso');
      if(clientePropietario) await clientePropietario.auth.signOut({scope:'local'});
      clientePropietario=temporal; temporal=null;
      $('rep-acceso').close(); await cargarReporte(entidadElegida);
    } catch { $('rep-acceso-mensaje').textContent='Contraseña incorrecta o cuenta sin permiso de propietario.'; }
    finally { if(temporal) await temporal.auth.signOut({scope:'local'}); $('rep-clave').value=''; boton.disabled=false; }
  };
  $('rep-cerrar').onclick=()=>$('rep-dialog').close();
  $('rep-dialog').addEventListener('close',()=>{
    revision++; cargando=false; cargado=false; expedientes=[]; visibles=[]; entidadElegida=null;
    $('rep-grid').replaceChildren(); $('rep-entidad').disabled=true;
    if(clientePropietario) {void clientePropietario.auth.signOut({scope:'local'}); clientePropietario=null;}
  });
  $('rep-buscar').oninput=$('rep-opciones').onchange=filtrar;
  $('rep-todos').onclick=()=>{ $('rep-buscar').value='';filtrar(); };
  $('rep-previa').onclick=()=>{
    const hoja=$('rep-hoja');
    $('rep-imprimir').disabled=true;
    hoja.onload=()=>{ $('rep-imprimir').disabled=!hoja.contentDocument?.querySelector('table'); };
    hoja.srcdoc='<!doctype html><html lang="es"><meta charset="utf-8"><title>Reporte de procedimientos</title><style>@page{size:A4 landscape;margin:7mm}*{box-sizing:border-box;print-color-adjust:exact}body{font:7pt "Arial Narrow","Liberation Sans Narrow",Arial,sans-serif;margin:0}h1{font-size:12pt}table{width:100%;border-collapse:collapse;table-layout:fixed}td,th{border:.5pt solid black;padding:2px;overflow-wrap:anywhere;vertical-align:top}thead{display:table-header-group}tr{break-inside:avoid}.rep-monto{text-align:right}@media screen{body{min-width:1050px;padding:14px;background:white}}</style><h1>REPORTE DE PROCEDIMIENTOS DE SELECCIÓN · '+esc($('rep-entidad').selectedOptions[0]?.textContent || panel.entidad)+'</h1><p>N.º de procedimientos: '+visibles.length+'</p>'+tabla()+'</html>';
    $('rep-pdf').showModal();
  };
  $('rep-volver').onclick=()=>$('rep-pdf').close();
  $('rep-imprimir').onclick=()=>{const w=$('rep-hoja').contentWindow;w.focus();w.print();};
  $('rep-excel').onclick=async()=>{
    try {
      if(!window.JSZip) await new Promise((ok,fallo)=>{const s=document.createElement('script');s.src='./vendor/jszip.min.js';s.onload=ok;s.onerror=fallo;document.head.append(s);});
      const registros=visibles.flatMap(r=>filas(r).map((linea,k)=>linea.map((v,i)=>k&&!detalle(i)?null:v)));
      const tiposExcel=[...colores.keys()];
      const xmlFila=(fila,n)=>'<row r="'+n+'">'+fila.map((v,i)=>{
        const ref=String.fromCharCode(65+i)+n;
        if(v==null || v==='') return '';
        return n>1 && montos.has(i) && Number.isFinite(Number(v))?'<c r="'+ref+'"><v>'+Number(v)+'</v></c>':'<c r="'+ref+'"'+(n>1&&[0,7].includes(i)?' s="'+(tiposExcel.indexOf(v)+1)+'"':'')+' t="inlineStr"><is><t xml:space="preserve">'+esc(v)+'</t></is></c>';
      }).join('')+'</row>';
      const zip=new JSZip(), ns='http://schemas.openxmlformats.org/', office=ns+'officeDocument/2006/relationships', sheet=ns+'spreadsheetml/2006/main';
      const relacion=(tipo,target)=>'<Relationships xmlns="'+ns+'package/2006/relationships"><Relationship Id="rId1" Type="'+office+'/'+tipo+'" Target="'+target+'"/></Relationships>';
      zip.file('[Content_Types].xml','<Types xmlns="'+ns+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
      zip.file('_rels/.rels',relacion('officeDocument','xl/workbook.xml'));
      zip.file('xl/workbook.xml','<workbook xmlns="'+sheet+'" xmlns:r="'+office+'"><sheets><sheet name="Procedimientos" sheetId="1" r:id="rId1"/></sheets></workbook>');
      zip.file('xl/_rels/workbook.xml.rels',relacion('worksheet','worksheets/sheet1.xml').replace('</Relationships>','<Relationship Id="rId2" Type="'+office+'/styles" Target="styles.xml"/></Relationships>'));
      const rgbExcel=tipo=>{
        const ctx=document.createElement('canvas').getContext('2d');
        ctx.fillStyle=colores.get(tipo);
        return 'FF'+ctx.fillStyle.slice(1).toUpperCase();
      };
      zip.file('xl/styles.xml','<styleSheet xmlns="'+sheet+'"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="'+(tiposExcel.length+2)+'"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+tiposExcel.map(t=>'<fill><patternFill patternType="solid"><fgColor rgb="'+rgbExcel(t)+'"/><bgColor indexed="64"/></patternFill></fill>').join('')+'</fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="'+(tiposExcel.length+1)+'"><xf/>'+tiposExcel.map((_,i)=>'<xf fillId="'+(i+2)+'" applyFill="1"/>').join('')+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
      zip.file('xl/worksheets/sheet1.xml','<worksheet xmlns="'+sheet+'"><cols>'+anchos.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+Math.max(12,w*4)+'" customWidth="1"/>').join('')+'</cols><sheetData>'+[titulos,...registros].map((fila,i)=>xmlFila(fila,i+1)).join('')+'</sheetData><pageSetup orientation="landscape"/></worksheet>');
      const url=URL.createObjectURL(await zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      const a=document.createElement('a');a.href=url;a.download='Reporte de procedimientos.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
    } catch { $('rep-estado').textContent='No se pudo exportar el reporte a Excel. Vuelva a intentarlo.'; }
  };
})();