@echo off
setlocal EnableExtensions DisableDelayedExpansion
set "lumen_node="
if defined ProgramW6432 call :probar "%ProgramW6432%\nodejs\node.exe"
if not defined lumen_node if defined ProgramFiles call :probar "%ProgramFiles%\nodejs\node.exe"
if not defined lumen_node if not "%ProgramFiles(x86)%"=="" call :probar "%ProgramFiles(x86)%\nodejs\node.exe"
if not defined lumen_node if defined LocalAppData call :probar "%LocalAppData%\Programs\nodejs\node.exe"
if not defined lumen_node if defined NVM_SYMLINK call :probar "%NVM_SYMLINK%\node.exe"
if not defined lumen_node if defined VOLTA_HOME call :probar "%VOLTA_HOME%\bin\node.exe"
if not defined lumen_node for /f "delims=" %%P in ('call "%SystemRoot%\System32\where.exe" "$PATH:node.exe" 2^>nul') do if not defined lumen_node call :probar "%%P"
if not defined lumen_node (
  endlocal
  set "lumen_node="
  echo LUMEN necesita un Node.js 24 o superior que pueda ejecutarse.
  echo Revisa la version instalada y la ubicacion de node.exe en Windows.
  exit /b 1
)
endlocal & set "lumen_node=%lumen_node%" & exit /b 0

:probar
if not exist "%~1" exit /b 0
"%~1" -e "process.exit(parseInt(process.versions.node, 10) >= 24 ? 0 : 1)" >nul 2>&1
if "%errorlevel%"=="0" set "lumen_node=%~1"
exit /b 0
