@echo off
setlocal EnableExtensions DisableDelayedExpansion
if not exist "%~dp0INICIAR-LUMEN.cmd" (
  echo Extrae todos los archivos y ejecuta este iniciador desde la carpeta lumen.
  pause
  exit /b 2
)
if /I "%~1"=="--ingresar" (
  call "%~dp0INICIAR-LUMEN.cmd" --demo-compras --ingresar
) else (
  call "%~dp0INICIAR-LUMEN.cmd" --demo-compras
)
exit /b %errorlevel%
