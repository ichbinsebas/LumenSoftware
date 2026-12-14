@echo off
setlocal EnableExtensions DisableDelayedExpansion
set "lumen_incompleto="
if not exist "%~dp0BUSCAR-NODE.cmd" set "lumen_incompleto=1"
if not exist "%~dp0emitir-registro.mjs" set "lumen_incompleto=1"
if defined lumen_incompleto (
  echo Selecciona Extraer todo y ejecuta este archivo desde la carpeta lumen que usa el servidor.
  pause
  exit /b 2
)
pushd "%~dp0" || exit /b 1
call "%~dp0BUSCAR-NODE.cmd"
if errorlevel 1 (
  popd
  pause
  exit /b 1
)
"%lumen_node%" "%~dp0emitir-registro.mjs"
set "lumen_resultado=%errorlevel%"
popd
pause
exit /b %lumen_resultado%
