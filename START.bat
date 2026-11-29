@echo off
chcp 65001 >nul
title TutorMath - Start
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\demo.ps1" -Action Start
echo.
pause
