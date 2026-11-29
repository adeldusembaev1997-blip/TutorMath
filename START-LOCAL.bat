@echo off
chcp 65001 >nul
title TutorMath - Local start
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\local.ps1"
echo.
pause
