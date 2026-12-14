@echo off
setlocal EnableExtensions DisableDelayedExpansion
set "lumen_incompleto="
set "lumen_abrir_demo="
set "lumen_abrir_ingreso="
set "lumen_mascota="
if /I "%~1"=="--mascota" set "lumen_mascota=--mascota"
if /I "%~1"=="--demo-compras" set "lumen_abrir_demo=1"
if /I "%~2"=="--ingresar" set "lumen_abrir_ingreso=--ingresar"
if exist "%~dp0MODO-DEMO-COMPRAS.flag" set "lumen_abrir_demo=1"
if not exist "%~dp0BUSCAR-NODE.cmd" set "lumen_incompleto=1"
for %%F in (api.mjs desktop.mjs) do if not exist "%~dp0%%F" set "lumen_incompleto=1"
if not exist "%~dp0server.mjs" set "lumen_incompleto=1"
if not exist "%~dp0domain.mjs" set "lumen_incompleto=1"
if not exist "%~dp0registration.mjs" set "lumen_incompleto=1"
if not exist "%~dp0startup.mjs" set "lumen_incompleto=1"
if not exist "%~dp0commerce.mjs" set "lumen_incompleto=1"
if not exist "%~dp0public\index.html" set "lumen_incompleto=1"
if not exist "%~dp0agenda.mjs" set "lumen_incompleto=1"
if not exist "%~dp0desarrollo.mjs" set "lumen_incompleto=1"
for %%F in (desarrolladores.html desarrolladores.js desarrolladores.css) do if not exist "%~dp0public\%%F" set "lumen_incompleto=1"
for %%F in (agenda.js agenda.css lumen.js empresa.js empresa.css prisma.js prisma.css prism.js lumi.png lumi.js lumi.css) do if not exist "%~dp0public\%%F" set "lumen_incompleto=1"
if defined lumen_abrir_demo if not exist "%~dp0public\comercial.html" set "lumen_incompleto=1"
if defined lumen_incompleto (
  echo LUMEN necesita todos los archivos de la carpeta para iniciar.
  echo Si estas dentro del ZIP, selecciona Extraer todo en el Explorador.
  echo Abre la carpeta lumen extraida y ejecuta INICIAR-LUMEN.cmd desde alli.
  pause
  exit /b 2
)
if defined lumen_abrir_demo (
  title LUMEN - Demo de compras
  set "LUMEN_COMMERCE_DEMO=1"
  set "LUMEN_DEMO_DB=%~dp0datos\lumen-compras-demo.sqlite"
  set "LUMEN_HOST=127.0.0.1"
  set "LUMEN_PORT="
  set "LUMEN_TLS_CERT="
  set "LUMEN_TLS_KEY="
  echo Abriendo LUMEN - Demo de compras.
)
pushd "%~dp0" || exit /b 1
call "%~dp0BUSCAR-NODE.cmd"
if errorlevel 1 (
  popd
  pause
  exit /b 1
)
"%lumen_node%" "%~dp0server.mjs" --abrir %lumen_abrir_ingreso% %lumen_mascota%
set "lumen_resultado=%errorlevel%"
popd
if not "%lumen_resultado%"=="0" pause
exit /b %lumen_resultado%
