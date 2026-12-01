param([switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$serverDir = Join-Path $projectRoot 'server'
$clientDir = Join-Path $projectRoot 'client'
$logDir = Join-Path $projectRoot '.local-run'
$api = 'http://localhost:4000'
$site = 'http://localhost:5173'

function Test-Api {
    try {
        $health = Invoke-RestMethod "$api/api/health" -TimeoutSec 2
        return ($health.status -eq 'ok' -and $health.service -eq 'tutor-crm-api')
    } catch { return $false }
}
function Test-Site {
    try { return ((Invoke-WebRequest $site -UseBasicParsing -TimeoutSec 2).Content -match '<title>TutorMath') }
    catch { return $false }
}
function Test-Port([int]$port) {
    $client = New-Object System.Net.Sockets.TcpClient
    try { $client.Connect('127.0.0.1', $port); return $true }
    catch { return $false }
    finally { $client.Close() }
}
function Wait-For([scriptblock]$test, [int]$attempts) {
    for ($i = 0; $i -lt $attempts; $i++) {
        if (& $test) { return $true }
        Start-Sleep -Seconds 2
    }
    return $false
}
function Install-Dependencies([string]$directory) {
    if (-not (Test-Path -LiteralPath (Join-Path $directory 'node_modules'))) {
        Write-Host "Устанавливаем библиотеки в $directory ..."
        Push-Location -LiteralPath $directory
        try {
            & npm.cmd ci
            if ($LASTEXITCODE -ne 0) { throw 'Не удалось установить библиотеки. Проверьте интернет и версию Node.js.' }
        } finally { Pop-Location }
    }
}

try {
    Write-Host '=== TutorMath: локальный запуск без Docker ===' -ForegroundColor Cyan
    $apiReady = Test-Api
    $siteReady = Test-Site
    if (-not $apiReady -or -not $siteReady) {
        if (-not (Get-Command node.exe -ErrorAction SilentlyContinue) -or -not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
            throw 'Node.js не найден. Установите Node.js 22 LTS и откройте это окно заново. Подробности: docs/LOCAL.md'
        }
        if (-not $apiReady) {
            if (Test-Port 4000) { throw 'Порт 4000 занят другой программой. Закройте её или обратитесь за помощью.' }
            if (-not (Test-Path -LiteralPath (Join-Path $serverDir '.env'))) {
                $envExample = Join-Path $serverDir '.env.example'; if (Test-Path -LiteralPath $envExample) { Copy-Item -LiteralPath $envExample -Destination (Join-Path $serverDir '.env') } else { throw 'Не найден server/.env' }
            }
            Install-Dependencies $serverDir
            Push-Location -LiteralPath $serverDir
            try {
                Write-Host 'Проверяем базу данных и подготавливаем демо-данные...'
                & npm.cmd run prisma:generate
                if ($LASTEXITCODE -ne 0) { throw 'Не удалось подготовить Prisma.' }
                & npm.cmd run prisma:push
                if ($LASTEXITCODE -ne 0) { throw 'Не удалось подключиться к базе или подготовить её. Проверьте права записи и server/.env; инструкция docs/LOCAL.md.' }
                & npm.cmd run prisma:seed -- --if-empty
                if ($LASTEXITCODE -ne 0) { throw 'Не удалось подготовить демо-данные. Проверьте сообщения выше.' }
            } finally { Pop-Location }
            New-Item -ItemType Directory -Force -Path $logDir | Out-Null
            $oldPort = $env:PORT
            $env:PORT = '4000'
            try {
                Start-Process -FilePath $env:ComSpec -ArgumentList '/d','/c','npm run dev' -WorkingDirectory $serverDir -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logDir 'server.log') -RedirectStandardError (Join-Path $logDir 'server-error.log') | Out-Null
            } finally { $env:PORT = $oldPort }
            if (-not (Wait-For { Test-Api } 45)) { throw 'Сервер не запустился. Подробности: .local-run/server-error.log и .local-run/server.log' }
        }
        if (-not $siteReady) {
            if (Test-Port 5173) { throw 'Порт 5173 занят другой программой. Закройте её или обратитесь за помощью.' }
            Install-Dependencies $clientDir
            New-Item -ItemType Directory -Force -Path $logDir | Out-Null
            Start-Process -FilePath $env:ComSpec -ArgumentList '/d','/c','npm run dev -- --host 127.0.0.1 --port 5173 --strictPort' -WorkingDirectory $clientDir -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logDir 'client.log') -RedirectStandardError (Join-Path $logDir 'client-error.log') | Out-Null
            if (-not (Wait-For { Test-Site } 45)) { throw 'Сайт не запустился. Подробности: .local-run/client-error.log и .local-run/client.log' }
        }
    }
    try {
        foreach ($role in @('TUTOR','STUDENT')) {
            $body = @{ role = $role } | ConvertTo-Json -Compress
            $demo = Invoke-RestMethod "$api/api/auth/demo" -Method Post -ContentType 'application/json' -Body $body -TimeoutSec 5
            if (-not $demo.token) { throw 'Демо-вход недоступен' }
        }
    } catch { throw 'Сайт работает, но демо-вход недоступен. Существующая база сохранена. См. docs/LOCAL.md.' }
    Write-Host "Сайт готов: $site" -ForegroundColor Green
    Write-Host 'Вход: на главной странице выберите «как репетитор» или «как ученик».'
    if (-not $NoBrowser) { Start-Process $site }
    exit 0
} catch {
    Write-Host "`nОШИБКА: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host 'Инструкция по запуску без Docker: docs/LOCAL.md'
    exit 1
}
