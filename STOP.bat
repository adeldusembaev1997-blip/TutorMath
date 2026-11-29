@echo off
chcp 65001 >nul
title TutorMath - Stop
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\demo.ps1" -Action Stop
echo.
pause
