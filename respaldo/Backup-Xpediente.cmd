@echo off
setlocal
set "XP_ASSIST=%~f0"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -Command "& ([scriptblock]::Create(([IO.File]::ReadAllLines($env:XP_ASSIST) | Select-Object -Skip 7) -join [Environment]::NewLine))"
echo.
pause
exit /b
# Xpediente PowerShell
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12
Add-Type -AssemblyName System.IO.Compression.FileSystem
$u8=[Text.UTF8Encoding]::new($false)
$homeDir=[IO.Path]::GetDirectoryName($env:XP_ASSIST)
$id=[guid]::NewGuid().ToString('N')
$tmp=Join-Path ([IO.Path]::GetTempPath()) "xb-$($id.Substring(0,12))"
$partial=Join-Path $homeDir "$id.partial"
function HashStream($stream){
 $sha=[Security.Cryptography.SHA256]::Create()
 try {return [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-','')}
 finally {$sha.Dispose();$stream.Dispose()}
}
function DownloadFile($url,$path){
 $web=[Net.WebClient]::new()
 try {$web.Headers['User-Agent']='Xpediente-Backup';$web.DownloadFile($url,$path)}
 finally {$web.Dispose()}
}
try {
 Write-Host 'Xpediente | Backup completo de PostgreSQL y WEB' -ForegroundColor Cyan
 Write-Host 'El ZIP contiene datos privados sin cifrar. No lo publique ni lo comparta.'
 Write-Host "Destino: $homeDir"
 $bin=@("$env:USERPROFILE\Documents\Codex\2026-12-04\hab\work\pgsql\bin","$env:ProgramFiles\PostgreSQL\17\bin","$env:ProgramFiles\PostgreSQL\18\bin","$env:ProgramFiles\PostgreSQL\19\bin") | Where-Object {
   [IO.File]::Exists("$_\pg_dump.exe") -and [IO.File]::Exists("$_\pg_restore.exe") -and [IO.File]::Exists("$_\psql.exe")
 } | Select-Object -First 1
 if(!$bin){throw 'Instale las herramientas de PostgreSQL 17 o posterior desde https://www.postgresql.org/download/windows/ y vuelva a abrir el asistente.'}
 $root="$tmp\paquete"
 $db="$root\BD"
 $dump="$db\Xpediente.dump"
 [void][IO.Directory]::CreateDirectory($db)
 Write-Host '1/4 Descargando la rama revision-web de GitHub...'
 DownloadFile 'https://api.github.com/repos/jv2carlos/Xpediente/commits/revision-web' "$tmp\ref.json"
 $revision=([IO.File]::ReadAllText("$tmp\ref.json")|ConvertFrom-Json).sha
 if($revision -notmatch '^[0-9a-f]{40}$'){throw 'No se pudo identificar la version de la web.'}
 DownloadFile "https://codeload.github.com/jv2carlos/Xpediente/zip/$revision" "$tmp\fuente.zip"
 $source=[IO.Compression.ZipFile]::OpenRead("$tmp\fuente.zip")
 try {
   $prefix="Xpediente-$revision/"
   $webRoot="$root\WEB\"
   foreach($entry in $source.Entries){
     if(!$entry.FullName.StartsWith($prefix)){throw 'Archivo de GitHub inesperado.'}
     if(!$entry.Name){continue}
     $path=[IO.Path]::GetFullPath($webRoot+$entry.FullName.Substring($prefix.Length))
     if(!$path.StartsWith($webRoot,[StringComparison]::OrdinalIgnoreCase)){throw 'Ruta no valida.'}
     [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($path))
     [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,$path)
   }
 } finally {$source.Dispose()}
 $files=[IO.Directory]::GetFiles("$root\WEB",'*',[IO.SearchOption]::AllDirectories)
 foreach($f in 'index.html','conexion.js','herramientas.js','supabase\config.toml','supabase\functions\ingreso-perfil\index.ts','supabase\functions\asignar-clave-perfil\index.ts'){
   if(![IO.File]::Exists("$root\WEB\$f")){throw "Falta $f en la web."}
 }
 $plantillas="$root\WEB\respaldo"
 foreach($f in 'preparar_local.sql','validar.sql'){[IO.File]::Copy("$plantillas\$f","$db\$f")}
 $fecha=Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz'
 $manual=[IO.File]::ReadAllText("$plantillas\manual.html").Replace('{{VERSION}}',$revision).Replace('{{ARCHIVOS}}',[string]$files.Length).Replace('{{FECHA}}',$fecha)
 [IO.File]::WriteAllText("$root\LEEME-Migracion.html",$manual,$u8)
 $env:PGSSLROOTCERT="$tmp\supa.crt"
 DownloadFile 'https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt' $env:PGSSLROOTCERT
 if((HashStream ([IO.File]::OpenRead($env:PGSSLROOTCERT))) -ne '700723581420DD1AC98FD7E9AC529F0EF210EADCAF87FC868A3AD7D114C2F3B7'){throw 'El certificado de Supabase cambio. Revise la conexion.'}
 $env:PGSSLMODE='verify-full'
 $env:PGCONNECT_TIMEOUT='20'
 $env:PGHOST='aws-1-us-west-2.pooler.supabase.com'
 $env:PGUSER='postgres.nctnqitbjxbxlufcltzn'
 $env:PGDATABASE='postgres'
 $env:PGPORT='5432'
 $env:PGOPTIONS='-c default_transaction_read_only=on'
 $env:PGCLIENTENCODING='UTF8'
 Write-Host '2/4 Respaldo de la base de Xpediente. Use la clave de PostgreSQL, no la de acceso web.'
 $clave=Read-Host 'Clave de PostgreSQL' -AsSecureString
 if(!$clave.Length){throw 'No se ingreso la clave.'}
 try {
   $env:PGPASSWORD=[PSCredential]::new($env:PGUSER,$clave).GetNetworkCredential().Password
   [IO.File]::WriteAllText("$tmp\control.sql",'SELECT count(*) AS columnas_datos FROM information_schema.columns WHERE table_schema=''public'' AND table_name=''datos''; SELECT count(*) AS tablas_app FROM pg_tables WHERE schemaname IN (''public'',''xped_acceso''); SELECT count(*) AS procedimientos FROM public.datos; SELECT count(*) AS usuarios FROM public.usuarios; SELECT count(*) AS expedientes FROM public."Expedientes";',$u8)
   $control=& "$bin\psql.exe" -X -w -v ON_ERROR_STOP=1 -A -f "$tmp\control.sql"
   if($LASTEXITCODE -ne 0){throw 'No se pudo consultar la base. Revise la clave y la conexion.'}
   [IO.File]::WriteAllLines("$db\control.txt",[string[]](@("Fecha $fecha","WEB $revision")+$control),$u8)
   Write-Host 'Generando copia privada. Espere hasta que aparezca el resultado...'
   & "$bin\pg_dump.exe" -w -Fc -f $dump postgres
   if($LASTEXITCODE -ne 0){throw 'No se pudo completar pg_dump.'}
 } finally {$env:PGPASSWORD=$null;$clave.Dispose()}
 Write-Host '3/4 Verificando el respaldo con pg_restore...'
 $toc=& "$bin\pg_restore.exe" -l $dump
 if($LASTEXITCODE -ne 0 -or @($toc -match ' TABLE DATA (public|xped_acceso) ').Count -lt 34 -or !($toc -match ' TABLE DATA public datos ') -or !($toc -match ' TABLE DATA auth users ') -or !($toc -match ' TABLE DATA supabase_migrations schema_migrations ')){throw 'Respaldo incompleto.'}
 [IO.File]::WriteAllLines("$db\inventario.txt",[string[]]$toc,$u8)
 & "$bin\pg_restore.exe" -f NUL $dump
 if($LASTEXITCODE -ne 0){throw 'Error de lectura de la base.'}
 Write-Host '4/4 Comprimiendo y verificando todos los archivos...'
 $hashes=@{}
 $lines=foreach($file in [IO.Directory]::GetFiles($root,'*',[IO.SearchOption]::AllDirectories)){
   $name=$file.Substring($root.Length+1).Replace('\','/')
   $hashes[$name]=HashStream ([IO.File]::OpenRead($file))
   "$($hashes[$name])  $name"
 }
 $manifest="$root\SHA256SUMS.txt"
 [IO.File]::WriteAllLines($manifest,[string[]]$lines,$u8)
 $hashes['SHA256SUMS.txt']=HashStream ([IO.File]::OpenRead($manifest))
 [IO.Compression.ZipFile]::CreateFromDirectory($root,$partial)
 $zip=[IO.Compression.ZipFile]::OpenRead($partial)
 try {
   foreach($entry in $zip.Entries){
     $name=$entry.FullName.Replace('\','/')
     if((HashStream $entry.Open()) -ne $hashes[$name]){throw "Error verificando $name"}
     $hashes.Remove($name)
   }
   if($hashes.Count){throw 'Faltan archivos en el ZIP.'}
 } finally {$zip.Dispose()}
 $dest=Join-Path $homeDir ('Xpediente-Completo-'+(Get-Date -Format yyyyMMdd-HHmmss)+'.zip')
 [IO.File]::Move($partial,$dest)
 Write-Host "Respaldo listo y verificado: $dest" -ForegroundColor Green
} catch {Write-Host "Respaldo cancelado. $($_.Exception.Message)" -ForegroundColor Red}
finally {
 $env:PGPASSWORD=$null
 if([IO.File]::Exists($partial)){[IO.File]::Delete($partial)}
 if([IO.Directory]::Exists($tmp) -and [IO.Path]::GetFileName($tmp) -eq "xb-$($id.Substring(0,12))"){[IO.Directory]::Delete($tmp,$true)}
}
