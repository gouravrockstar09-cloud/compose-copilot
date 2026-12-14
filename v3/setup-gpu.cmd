@echo off
setlocal
title Compose Copilot - Local GPU Setup
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup\setup-gpu.ps1" %*
echo.
pause
