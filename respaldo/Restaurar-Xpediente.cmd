@echo off
setlocal
set "XP_ASSIST=%~f0"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -STA -NoProfile -Command "& ([scriptblock]::Create(([IO.File]::ReadAllLines($env:XP_ASSIST) | Select-Object -Skip 7) -join [Environment]::NewLine))"
echo.
pause
exit /b
# Xpediente PowerShell
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.IO.Compression.FileSystem
$u8=[Text.UTF8Encoding]::new($false,$true)
$expected='__ZIP_SHA256__'
$tmp=Join-Path ([IO.Path]::GetTempPath()) ('xr-'+[guid]::NewGuid().ToString('N'))
$project='nctnqitbjxbxlufcltzn'
$tables=@(
 'public.entidad','public."ModalidadPago"','public."Segmentacion"','public.f_financ','public.objeto_conv','public.tipo_procedimientos',
 'xped_acceso.convocatorias','xped_acceso.plantilla_tipos_procedimiento','xped_acceso.programacion_pac',
 'public.usuarios','public.usuario_entidad','public.dependencias','public.nomenclatura','public.datos','public."CalendarioNoHabil"',
 'public."Certificaciones"','public."Consentidos_BP"','public."CorreoDestino"','public."NombreContacto"','public."NumeroContacto"',
 'public."ExpedienteNumeracion"','public."Expedientes"','public."ExpedienteDetalle"','public."ExpedienteOfertasCTZ2"',
 'public."ExpedienteOfertasCTZ1"','public."ExpedienteBuenaPro"','public."SegmentacionesPAC"','xped_acceso.certificaciones',
 'xped_acceso.claves','xped_acceso.contactos_cotizaciones','xped_acceso.cotizaciones_expedientes','xped_acceso.evaluadores_expediente',
 'xped_acceso.evaluador_catalogo_usado','xped_acceso.sesiones')
function BuildRestore($source,$output){
 $writer=[IO.StreamWriter]::new($output,$false,$u8)
 $reader=[IO.StreamReader]::new($source,$u8)
 $seen=@{}
 $seq=@{}
 try {
   $writer.WriteLine("SET LOCAL search_path=pg_catalog,pg_temp; SET LOCAL lock_timeout='8s'; SET LOCAL statement_timeout='120s';")
   $active=$false
   while($null -ne ($line=$reader.ReadLine())){
     if($active){
       if($line -eq '\.'){ $active=$false }
       $writer.WriteLine($line)
     } elseif($line -cmatch '^COPY ([^ ]+) \((.+)\) FROM stdin;$'){
       $table=$Matches[1];$cols=$Matches[2]
       $i=[array]::IndexOf($tables,$table)
       if($i -lt 0 -or $seen.ContainsKey($table) -or $cols -cnotmatch '^(?:"?[\p{L}_][\p{L}\d_]*"?)(?:, "?[\p{L}_][\p{L}\d_]*"?)*$'){throw 'Tabla o columnas incompatibles.'}
       $seen[$table]=$cols
       $writer.WriteLine("CREATE TEMP TABLE xr$i (LIKE $table INCLUDING GENERATED);")
       $writer.WriteLine("DO `$`$ BEGIN IF (SELECT count(*) FROM pg_attribute WHERE attrelid='$table'::regclass AND attnum>0 AND NOT attisdropped AND attgenerated='') <> $(($cols -split ', ').Count) THEN RAISE EXCEPTION 'Estructura distinta en $table'; END IF; END `$`$;")
       $writer.WriteLine("COPY pg_temp.xr$i ($cols) FROM stdin;")
       $active=$true
     } elseif($line -cmatch "^SELECT pg_catalog\.setval\('public\.([^`"']+|`"[A-Za-z0-9_]+`")', ([0-9]+), (true|false)\);$"){
       $name=$Matches[1];$next=[long]$Matches[2]+[int]($Matches[3] -eq 'true')
       if($name -notmatch '^"?[a-z0-9_]+"?$' -or $seq.ContainsKey($name)){throw 'Secuencia no valida.'}
       $seq[$name]=$next
     }
   }
   if($active -or $seen.Count -ne $tables.Count -or $seq.Count -ne 19){throw "Respaldo incompatible o incompleto. Tablas: $($seen.Count). Secuencias: $($seq.Count)."}
   $writer.WriteLine('LOCK TABLE '+($tables -join ',')+' IN ACCESS EXCLUSIVE MODE;')
   $writer.WriteLine('DO $$ BEGIN')
   $writer.WriteLine("IF (SELECT count(*) FROM pg_tables WHERE schemaname IN ('public','xped_acceso','xped_adjudicacion')) <> 34 OR (SELECT count(*) FROM pg_proc WHERE pronamespace='xped_adjudicacion'::regnamespace)<4 THEN RAISE EXCEPTION 'Estructura incompatible';END IF;")
   for($i=0;$i -lt $tables.Count;$i++){
     $t=$tables[$i]
     if($i -lt 9 -or $t -eq 'public."CalendarioNoHabil"'){
       $filter=if($i -eq 5){"to_jsonb(a)-'nroproceso'"}else{'to_jsonb(a)'}
       $writer.WriteLine("IF EXISTS(SELECT $filter FROM $t a EXCEPT SELECT $filter FROM pg_temp.xr$i a) THEN RAISE EXCEPTION 'Catalogo distinto en $t'; END IF;")
     } else {
       $writer.WriteLine("IF EXISTS(SELECT FROM $t) THEN RAISE EXCEPTION 'Destino ocupado en $t. No se reemplazaron datos'; END IF;")
     }
   }
   $writer.WriteLine("IF EXISTS(SELECT FROM public.tipo_procedimientos WHERE nroproceso<>0) THEN RAISE EXCEPTION 'Contadores activos';END IF; END "+'$$;')
   $writer.WriteLine('CREATE TEMP TABLE xr_triggers AS SELECT tgrelid::regclass rel,tgname FROM pg_trigger WHERE NOT tgisinternal AND tgenabled=''O'' AND tgrelid IN (SELECT oid FROM pg_class WHERE relnamespace IN (''public''::regnamespace,''xped_acceso''::regnamespace) AND relkind=''r'');')
   $writer.WriteLine('DO $$ DECLARE r record;BEGIN FOR r IN SELECT * FROM xr_triggers LOOP EXECUTE format(''ALTER TABLE %s DISABLE TRIGGER %I'',r.rel,r.tgname); END LOOP; END $$;')
   $writer.WriteLine('CREATE TEMP TABLE xr_bp AS SELECT "Id","BuenaProId" FROM xr21 WHERE "BuenaProId" IS NOT NULL;UPDATE xr21 SET "BuenaProId"=NULL;')
   for($i=0;$i -lt $tables.Count-1;$i++){
     $t=$tables[$i]
     $conflict=if($i -lt 9 -or $t -eq 'public."CalendarioNoHabil"'){' ON CONFLICT DO NOTHING'}else{''}
     $writer.WriteLine("INSERT INTO $t ($($seen[$t])) OVERRIDING SYSTEM VALUE SELECT $($seen[$t]) FROM pg_temp.xr$i$conflict;")
   }
   $writer.WriteLine('UPDATE public.tipo_procedimientos t SET nroproceso=b.nroproceso FROM xr5 b WHERE t.id=b.id;')
   $writer.WriteLine('UPDATE public."Expedientes" t SET "BuenaProId"=b."BuenaProId" FROM xr_bp b WHERE t."Id"=b."Id"; UPDATE xr21 t SET "BuenaProId"=b."BuenaProId" FROM xr_bp b WHERE t."Id"=b."Id";')
   $writer.WriteLine('DO $$ DECLARE r record;BEGIN FOR r IN SELECT * FROM xr_triggers LOOP EXECUTE format(''ALTER TABLE %s ENABLE TRIGGER %I'',r.rel,r.tgname);END LOOP;END $$;')
   foreach($n in $seq.Keys){
     $writer.WriteLine("DO `$`$ BEGIN IF NOT EXISTS(SELECT FROM pg_depend d JOIN pg_class t ON t.oid=d.refobjid WHERE d.classid='pg_class'::regclass AND d.objid='public.$n'::regclass AND d.deptype IN ('i','a') AND t.relnamespace='public'::regnamespace) THEN RAISE EXCEPTION 'Secuencia incompatible'; END IF; END `$`$;")
     $writer.WriteLine("ALTER SEQUENCE public.$n RESTART WITH $($seq[$n]);")
   }
   $writer.WriteLine('DO $$ BEGIN')
   for($i=0;$i -lt $tables.Count-1;$i++){
     $t=$tables[$i]
     $writer.WriteLine("IF (SELECT count(*) FROM $t)<>(SELECT count(*) FROM pg_temp.xr$i) OR EXISTS(SELECT to_jsonb(r) FROM pg_temp.xr$i r EXCEPT ALL SELECT to_jsonb(r) FROM $t r) THEN RAISE EXCEPTION 'Diferencia en $t'; END IF;")
   }
   $writer.WriteLine('END $$;')
 } finally {$reader.Dispose();$writer.Dispose()}
}
try {
 $picker=New-Object System.Windows.Forms.OpenFileDialog
 $picker.Title='Seleccione el mismo ZIP de Xpediente confirmado en Herramientas'
 $picker.Filter='Backup de Xpediente (*.zip)|*.zip'
 if($picker.ShowDialog() -ne 'OK'){return}
 $path=$picker.FileName
 $sha=[Security.Cryptography.SHA256]::Create()
 $inputZip=[IO.File]::Open($path,'Open','Read','Read')
 try {
   $actual=[BitConverter]::ToString($sha.ComputeHash($inputZip)).Replace('-','')
   if($actual -ne $expected){throw 'El ZIP no es el confirmado en Herramientas.'}
   $dump="$tmp\restore.dump"
   [void][IO.Directory]::CreateDirectory($tmp)
   $zip=[IO.Compression.ZipFile]::OpenRead($path)
   try {
     $entries=@($zip.Entries|Where-Object {$_.FullName.Replace('\','/') -cmatch '^BD/Xpediente(-93)?\.dump$'})
     if($entries.Count -ne 1 -or $entries[0].Length -gt 536870912){throw 'ZIP incompatible.'}
     [IO.Compression.ZipFileExtensions]::ExtractToFile($entries[0],$dump)
   } finally {$zip.Dispose()}
 } finally {$inputZip.Dispose();$sha.Dispose()}
 $bin=@("$env:USERPROFILE\Documents\Codex\2026-12-04\hab\work\pgsql\bin","$env:ProgramFiles\PostgreSQL\17\bin","$env:ProgramFiles\PostgreSQL\18\bin","$env:ProgramFiles\PostgreSQL\19\bin") | Where-Object {
   [IO.File]::Exists("$_\pg_restore.exe") -and [IO.File]::Exists("$_\psql.exe")
 } | Select-Object -First 1
 if(!$bin){throw 'Instale las herramientas de PostgreSQL 17 o posterior.'}
 $env:PGCLIENTENCODING='UTF8'
 & "$bin\pg_restore.exe" -a -O -x -n public -n xped_acceso -n xped_adjudicacion -f "$tmp\datos.sql" $dump
 if($LASTEXITCODE -ne 0){throw 'No se pudo leer el respaldo.'}
 BuildRestore "$tmp\datos.sql" "$tmp\restaurar.sql"
 Write-Host "Archivo: $path"
 Write-Host "Destino: Xpediente / $project / postgres" -ForegroundColor Yellow
 Write-Host 'Se recuperaran registros, claves de Xpediente, vinculos y contadores. Solo se admite el esquema existente vacio o recien limpiado.'
 Write-Host 'Las cuentas de Supabase Auth, las funciones y la web no se reemplazaran. Las sesiones no se reactivaran.'
 if((Read-Host 'Para continuar escriba RESTAURAR. Cualquier otra respuesta cancela') -cne 'RESTAURAR'){Write-Host 'Operacion cancelada.';return}
 [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12
 $env:PGSSLROOTCERT="$tmp\supa.crt"
 $web=[Net.WebClient]::new()
 try {$web.DownloadFile('https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt',$env:PGSSLROOTCERT)} finally {$web.Dispose()}
 $ca=[Security.Cryptography.SHA256]::Create()
 try {if([BitConverter]::ToString($ca.ComputeHash([IO.File]::ReadAllBytes($env:PGSSLROOTCERT))).Replace('-','') -ne '700723581420DD1AC98FD7E9AC529F0EF210EADCAF87FC868A3AD7D114C2F3B7'){throw 'Certificado no reconocido.'}} finally {$ca.Dispose()}
 $env:PGSSLMODE='verify-full'
 $env:PGCONNECT_TIMEOUT='20'
 $env:PGHOST='aws-1-us-west-2.pooler.supabase.com'
 $env:PGUSER="postgres.$project"
 $env:PGDATABASE='postgres'
 $env:PGPORT='5432'
 $clave=Read-Host 'Clave de PostgreSQL' -AsSecureString
 if(!$clave.Length){throw 'No ingreso la clave.'}
 try {
   $env:PGPASSWORD=[PSCredential]::new($env:PGUSER,$clave).GetNetworkCredential().Password
   & "$bin\psql.exe" -X -q -w -1 -v ON_ERROR_STOP=1 -v VERBOSITY=terse -f "$tmp\restaurar.sql"
   if($LASTEXITCODE -ne 0){throw 'No se confirmo la restauracion. Compruebe el destino antes de reintentar.'}
 } finally {$env:PGPASSWORD=$null;$clave.Dispose()}
 Write-Host 'Restauracion verificada y confirmada. Cierre sesion y vuelva a ingresar.' -ForegroundColor Green
} catch { Write-Host "Aviso: $($_.Exception.Message)" -ForegroundColor Red }
finally {
 if([IO.Directory]::Exists($tmp) -and [IO.Path]::GetFileName($tmp) -match '^xr-[0-9a-f]{32}$'){[IO.Directory]::Delete($tmp,$true)}
}
