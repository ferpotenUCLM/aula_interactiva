# Prepara el emisor de subtitulos por Bluetooth LE (spec 009) en el Python de WINDOWS.
# WSL no tiene acceso a la radio Bluetooth, por eso este emisor vive fuera de .venv.
# Uso:  powershell -ExecutionPolicy Bypass -File scripts\ble\instalar_ble.ps1
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$venv = Join-Path $here '.venv-win'
if (-not (Test-Path (Join-Path $venv 'Scripts\python.exe'))) {
  if (Get-Command py -ErrorAction SilentlyContinue) { py -3 -m venv $venv } else { python -m venv $venv }
}
$py = Join-Path $venv 'Scripts\python.exe'
& $py -m pip install --disable-pip-version-check -q -r (Join-Path $here 'requirements-win.txt')
& $py -c "import asyncio;from winrt.windows.devices.bluetooth import BluetoothAdapter as B;a=asyncio.run(B.get_default_async());print('Bluetooth:', 'si' if a else 'no', '| puede emitir:', 'si' if a and a.is_peripheral_role_supported else 'no')"
Write-Host "Listo. En la app: Compartir > Bluetooth." -ForegroundColor Green
