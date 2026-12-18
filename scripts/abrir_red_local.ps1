<#
  Aula Inclusiva - abrir la red local para los moviles (spec 008).

  Por que: el servidor corre dentro de WSL2, que por defecto usa una red virtual (NAT); los moviles
  de la wifi no pueden llegar a el. Este script, ejecutado UNA vez como administrador:
    1. Activa en %USERPROFILE%\.wslconfig el modo de red "mirrored" (WSL comparte la red de Windows).
    2. Abre el puerto TCP del servidor SOLO para la red local (RemoteAddress LocalSubnet), en el
       cortafuegos de Windows y en el cortafuegos de Hyper-V que filtra a WSL.
  Despues: "wsl --shutdown" y vuelve a arrancar el servidor.

  Deshacer:   powershell -ExecutionPolicy Bypass -File scripts\abrir_red_local.ps1 -Quitar
#>
param([switch]$Quitar, [int]$Puerto = 8000)

$ErrorActionPreference = 'Stop'
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
  [Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) {
  Write-Host "Hay que ejecutarlo como ADMINISTRADOR (clic derecho en PowerShell > Ejecutar como administrador)." -ForegroundColor Yellow
  exit 1
}

$cfg    = Join-Path $env:USERPROFILE '.wslconfig'
$backup = "$cfg.aula.bak"
$name   = "Aula Inclusiva (puerto $Puerto)"
$hvName = "AulaInclusiva-$Puerto"
$wslVm  = '{40E0AC32-46A5-438A-A0B2-2B479E8F2E90}'   # identificador fijo de WSL para el cortafuegos de Hyper-V
$hotspotIp  = '192.168.137.1'                         # direccion fija de la zona con cobertura de Windows
$publicPort = $Puerto + 1                             # puerto publico del servidor (solo subtitulos, solo 127.0.0.1)
$hotspotPort = 8080                                   # WSL mirrored reserva $Puerto: la wifi del PC usa otro

if ($Quitar) {
  if (Test-Path $backup) { Move-Item $backup $cfg -Force; Write-Host "Restaurado tu .wslconfig anterior." }
  elseif (Test-Path $cfg) {
    $txt = (Get-Content $cfg -Raw) -replace '(?m)^\s*networkingMode\s*=\s*mirrored\s*\r?\n?', '' `
                                   -replace '(?m)^\s*hostAddressLoopback\s*=\s*true\s*\r?\n?', ''
    Set-Content -Path $cfg -Value $txt -Encoding ASCII
    Write-Host "Quitado networkingMode=mirrored de .wslconfig."
  }
  Get-NetFirewallRule -DisplayName $name -ErrorAction SilentlyContinue | Remove-NetFirewallRule
  netsh interface portproxy delete v4tov4 listenaddress=$hotspotIp listenport=$Puerto | Out-Null
  netsh interface portproxy delete v4tov4 listenaddress=$hotspotIp listenport=$hotspotPort | Out-Null
  netsh interface portproxy delete v4tov4 listenaddress=0.0.0.0 listenport=$hotspotPort | Out-Null
  if (Get-Command Remove-NetFirewallHyperVRule -ErrorAction SilentlyContinue) {
    Get-NetFirewallHyperVRule -Name $hvName -ErrorAction SilentlyContinue | Remove-NetFirewallHyperVRule
  }
  Write-Host "Listo. Ejecuta 'wsl --shutdown' para volver al modo de red anterior." -ForegroundColor Green
  exit 0
}

# 1. Modo mirrored en .wslconfig (guardando copia del original)
if (Test-Path $cfg) {
  if (-not (Test-Path $backup)) { Copy-Item $cfg $backup }
  $txt = Get-Content $cfg -Raw
} else { $txt = '' }
if ($txt -match '(?m)^\s*networkingMode\s*=') {
  $txt = $txt -replace '(?m)^\s*networkingMode\s*=.*$', 'networkingMode=mirrored'
} elseif ($txt -match '(?m)^\s*\[wsl2\]') {
  $txt = $txt -replace '(?m)^\s*\[wsl2\]\s*$', "[wsl2]`r`nnetworkingMode=mirrored"
} else {
  $txt = $txt.TrimEnd() + "`r`n[wsl2]`r`nnetworkingMode=mirrored`r`n"
}
# Para que este mismo PC pueda abrir la direccion de red (la que usan los moviles) y comprobarla
if ($txt -notmatch '(?m)^\s*hostAddressLoopback\s*=') {
  if ($txt -match '(?m)^\s*\[experimental\]') {
    $txt = $txt -replace '(?m)^\s*\[experimental\]\s*$', "[experimental]`r`nhostAddressLoopback=true"
  } else { $txt = $txt.TrimEnd() + "`r`n[experimental]`r`nhostAddressLoopback=true`r`n" }
}
Set-Content -Path $cfg -Value $txt.TrimStart() -Encoding ASCII
Write-Host "1/4  .wslconfig -> networkingMode=mirrored (+ hostAddressLoopback)"

# 2. Cortafuegos de Windows: solo la red local (incluye la wifi propia del PC, 192.168.137.x)
Get-NetFirewallRule -DisplayName $name -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName $name -Direction Inbound -Protocol TCP -LocalPort $Puerto,$hotspotPort `
  -RemoteAddress LocalSubnet -Profile Private,Public -Action Allow | Out-Null
Write-Host "2/4  Cortafuegos de Windows: puerto $Puerto abierto solo a la red local"

# 3. Cortafuegos de Hyper-V (filtra el trafico que entra a WSL en modo mirrored)
if (Get-Command New-NetFirewallHyperVRule -ErrorAction SilentlyContinue) {
  Get-NetFirewallHyperVRule -Name $hvName -ErrorAction SilentlyContinue | Remove-NetFirewallHyperVRule
  New-NetFirewallHyperVRule -Name $hvName -DisplayName $name -Direction Inbound -VMCreatorId $wslVm `
    -Protocol TCP -LocalPorts $Puerto -Action Allow | Out-Null
  Write-Host "3/4  Cortafuegos de Hyper-V: puerto $Puerto permitido hacia WSL"
} else {
  Write-Host "3/4  (Este Windows no tiene cortafuegos de Hyper-V para WSL: no hace falta)"
}

# 4. Wifi propia del PC: el modo mirrored de WSL no refleja el adaptador de la zona con cobertura.
#    Windows reenvia 192.168.137.1:PUERTO al puerto publico del servidor, que solo sirve subtitulos.
netsh interface portproxy delete v4tov4 listenaddress=$hotspotIp listenport=$Puerto 2>$null | Out-Null
netsh interface portproxy delete v4tov4 listenaddress=$hotspotIp listenport=$hotspotPort 2>$null | Out-Null
netsh interface portproxy delete v4tov4 listenaddress=0.0.0.0 listenport=$hotspotPort 2>$null | Out-Null
netsh interface portproxy add v4tov4 listenaddress=0.0.0.0 listenport=$hotspotPort connectaddress=127.0.0.1 connectport=$publicPort | Out-Null
Set-Service iphlpsvc -StartupType Automatic
Restart-Service iphlpsvc -Force
Write-Host "4/4  Wifi del PC: $hotspotIp`:$hotspotPort -> servidor (puerto publico $publicPort, solo subtitulos)"

Write-Host ""
Write-Host "Hecho. Ahora:" -ForegroundColor Green
Write-Host "   1) wsl --shutdown"
Write-Host "   2) vuelve a arrancar el servidor en WSL"
Write-Host "   3) en la app, boton 'Compartir' -> 'Wifi del centro'"
