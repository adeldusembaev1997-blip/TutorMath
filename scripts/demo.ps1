param([ValidateSet('Start', 'Stop')][string]$Action = 'Start')

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location -LiteralPath $projectRoot
$projectName = 'tutormath-demo'
$siteUrl = 'http://localhost:8080'

function Get-DockerCommand {
    $command = Get-Command docker.exe -ErrorAction SilentlyContinue
    if ($command) { return $command.Source }
    $candidates = @(
        (Join-Path $env:ProgramFiles 'Docker\Docker\resources\bin\docker.exe'),
        (Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\resources\bin\docker.exe'),
        'D:\LocalPrograms\Docker\resources\bin\docker.exe'
    )
    foreach ($candidate in $candidates) {
        if (Test-Path -LiteralPath $candidate) { return $candidate }
    }
    return $null
}

function Test-DockerReady([string]$docker) {
    $previous = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        & $docker version --format '{{.Server.Version}}' *> $null
        return ($LASTEXITCODE -eq 0)
    } finally { $ErrorActionPreference = $previous }
}

try {
    Write-Host '=== TutorMath ===' -ForegroundColor Cyan
    $docker = Get-DockerCommand
    if ($docker) { $dockerBin = Split-Path -Parent $docker; if ($env:PATH -notlike "*$dockerBin*") { $env:PATH = "$dockerBin;$env:PATH" } }
    if (-not $docker) {
        throw "Docker Desktop не найден. Установите его, запустите и повторите попытку.`nhttps://docs.docker.com/desktop/setup/install/windows-install/"
    }
    if (-not (Test-DockerReady $docker)) {
        throw 'Docker Desktop ещё не запущен или не готов. Откройте Docker Desktop, завершите первоначальную настройку, дождитесь запуска и повторите попытку.'
    }
    & $docker compose version
    if ($LASTEXITCODE -ne 0) { throw 'Docker Compose недоступен. Обновите или переустановите Docker Desktop.' }

    if ($Action -eq 'Stop') {
        Write-Host 'Останавливаем проект. Данные базы сохранятся.'
        & $docker compose -p $projectName stop
        if ($LASTEXITCODE -ne 0) { throw 'Не удалось остановить проект. Проверьте сообщения выше.' }
        Write-Host 'Проект остановлен.' -ForegroundColor Green
        exit 0
    }

    Write-Host 'Собираем и запускаем проект. При первом запуске понадобятся интернет и несколько минут.'
    & $docker compose -p $projectName up --build -d
    if ($LASTEXITCODE -ne 0) { throw 'Не удалось запустить проект. Проверьте сообщения выше; возможно, порт 8080 занят.' }

    Write-Host 'Ожидаем готовности сайта и базы данных...'
    $ready = $false
    for ($attempt = 0; $attempt -lt 90; $attempt++) {
        try {
            $health = Invoke-RestMethod -Uri "$siteUrl/api/health" -TimeoutSec 3
            if ($health.status -eq 'ok' -and $health.service -eq 'tutor-crm-api') { $ready = $true; break }
        } catch { }
        Start-Sleep -Seconds 2
    }
    if (-not $ready) {
        Write-Host 'Последние сообщения сервера:' -ForegroundColor Yellow
        & $docker compose -p $projectName logs --tail 30 server
        throw 'Сайт не успел запуститься. Проверьте сообщения выше и раздел «Если что-то не работает» в методичке.'
    }

    try {
        $body = '{"role":"TUTOR"}'
        $demo = Invoke-RestMethod -Uri "$siteUrl/api/auth/demo" -Method Post -ContentType 'application/json' -Body $body -TimeoutSec 5
        if (-not $demo.token) { throw 'No demo token' }
    } catch {
        Write-Host 'Внимание: сайт запущен, но демо-аккаунт репетитора недоступен. Существующая база сохранена без изменений.' -ForegroundColor Yellow
    }
    Write-Host "Сайт готов: $siteUrl" -ForegroundColor Green
    Write-Host 'Для остановки проекта запустите STOP.bat.'
    Start-Process $siteUrl
    exit 0
} catch {
    Write-Host "`nОШИБКА: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host 'Подробности и способы решения: docs/MANUAL.md'
    exit 1
}
