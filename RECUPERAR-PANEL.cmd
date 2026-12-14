@echo off
setlocal EnableExtensions DisableDelayedExpansion
title Lumen - Recuperar acceso al panel
call "%~dp0BUSCAR-NODE.cmd"
if errorlevel 1 exit /b 1
set "modo="
if /I "%~1"=="--demo" set "modo=--demo"
if exist "%~dp0MODO-DEMO-COMPRAS.flag" set "modo=--demo"
"%lumen_node%" "%~dp0recuperar-panel.mjs" %modo%
pause
cls
