@echo off
setlocal
title Compose Copilot - Local Model Setup
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup\setup-local.ps1" %*
echo.
pause
