@echo off
rem Abre Lumi con doble clic (spec 065). Opciones: las de abrir_lumi.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0abrir_lumi.ps1" %*
if errorlevel 1 pause
