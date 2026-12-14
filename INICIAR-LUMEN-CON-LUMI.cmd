@echo off
setlocal EnableExtensions DisableDelayedExpansion
call "%~dp0INICIAR-LUMEN.cmd" --mascota
exit /b %errorlevel%
