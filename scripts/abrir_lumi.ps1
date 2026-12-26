<#
  Aula Inclusiva - abrir Lumi como una aplicacion (spec 065).

  Que hace: si el servidor no esta en marcha, lo arranca dentro de WSL en una ventana minimizada. Cuando
  responde, abre el lanzador en una ventana propia de Edge o Chrome, sin pestanas ni barra de direcciones.
  Si no hay ninguno de los dos, usa el navegador de siempre. No instala ni descarga nada.

  Uso:             doble clic en scripts\abrir_lumi.cmd
  Icono:           scripts\abrir_lumi.cmd -Acceso            (deja "Lumi" en el escritorio)
  Entrar directo:  scripts\abrir_lumi.cmd -Ir mundo          (web, facil, mundo o panel)
  Otro puerto:     scripts\abrir_lumi.cmd -Puerto 8000
  Solo mirar:      scripts\abrir_lumi.cmd -Prueba            (dice lo que haria, sin arrancar ni abrir nada)
#>
param(
  [int]$Puerto = 8000,
  [ValidateSet('lanzador', 'web', 'facil', 'mundo', 'panel')][string]$Ir = 'lanzador',
  [switch]$Acceso, [string]$Carpeta = [Environment]::GetFolderPath('Desktop'),
  [switch]$SinVentana, [switch]$Prueba
)
$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
$base = "http://127.0.0.1:$Puerto"
$url  = $base + @{ lanzador = '/lanzador'; web = '/'; facil = '/?facil=1'; mundo = '/mundo'; panel = '/panel' }[$Ir]

function Test-Lumi {
  try { return (Invoke-WebRequest "$base/lanzador" -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200 } catch { return $false }
}

# Un icono en el escritorio, y nada mas
if ($Acceso) {
  $enlace = Join-Path $Carpeta 'Lumi.lnk'
  $a = (New-Object -ComObject WScript.Shell).CreateShortcut($enlace)
  $a.TargetPath = Join-Path $PSScriptRoot 'abrir_lumi.cmd'
  $a.WorkingDirectory = $raiz
  $a.WindowStyle = 7
  $a.Description = 'La casa de Lumi y Michi'
  $ico = Join-Path $PSScriptRoot 'lumi.ico'
  if (Test-Path $ico) { $a.IconLocation = "$ico,0" }
  $a.Save()
  Write-Host "Listo: $enlace" -ForegroundColor Green
  exit 0
}

$marcha = Test-Lumi
$navegador = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1

if ($Prueba) {
  Write-Host ("Servidor en {0}: {1}" -f $base, $(if ($marcha) { 'en marcha' } else { 'parado (lo arrancaria)' }))
  Write-Host ("Abriria {0} con {1}" -f $url, $(if ($navegador) { Split-Path -Leaf $navegador } else { 'el navegador de siempre' }))
  exit 0
}

if (-not $marcha) {
  if (-not (Get-Command wsl.exe -ErrorAction SilentlyContinue)) {
    Write-Host 'No encuentro WSL. Arranca el servidor a mano (mira el README) y vuelve a probar.' -ForegroundColor Yellow
    exit 1
  }
  Write-Host 'Despertando a Lumi...'
  $ruta = (& wsl.exe wslpath -a ($raiz -replace '\\', '/')).Trim() -replace "'", "'\''"
  Start-Process wsl.exe -ArgumentList "-e bash -lc `"cd '$ruta' && AULA_PORT=$Puerto exec ./iniciar.sh`"" -WindowStyle Minimized
  $fin = (Get-Date).AddSeconds(90)
  while (-not $marcha -and (Get-Date) -lt $fin) { Start-Sleep -Milliseconds 700; $marcha = Test-Lumi }
  if (-not $marcha) {
    Write-Host 'El servidor no contesta despues de minuto y medio. Mira su ventana, minimizada en la barra: ahi dice que le falta.' -ForegroundColor Yellow
    exit 1
  }
}
if ($SinVentana) { Write-Host "En marcha: $url"; exit 0 }
if ($navegador) { Start-Process $navegador -ArgumentList "--app=$url", '--window-size=1440,900' } else { Start-Process $url }
