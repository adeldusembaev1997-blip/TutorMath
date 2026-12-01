$ErrorActionPreference = 'Stop'
$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ServerDir = Join-Path $RootDir 'server'
$ClientDir = Join-Path $RootDir 'client'

Write-Host '=== Starting TutorMath CRM (SQLite) ===' -ForegroundColor Cyan

Start-Process -FilePath 'powershell.exe' -ArgumentList @(
    '-NoExit',
    '-NoProfile',
    '-Command',
    "Set-Location -LiteralPath '$ServerDir'; npm run dev"
)

Start-Process -FilePath 'powershell.exe' -ArgumentList @(
    '-NoExit',
    '-NoProfile',
    '-Command',
    "Set-Location -LiteralPath '$ClientDir'; npm run dev"
)

Write-Host 'Backend:  http://localhost:4000' -ForegroundColor Green
Write-Host 'Frontend: http://localhost:5173' -ForegroundColor Green
Write-Host 'Both servers launched in separate PowerShell windows.'
