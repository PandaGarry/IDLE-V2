$ErrorActionPreference = "Stop"
$stackRoot = Split-Path -Parent $PSScriptRoot
$composeFile = Join-Path $stackRoot "compose.yaml"
$envFile = Join-Path $stackRoot ".env"
$sdkInstaller = Join-Path $PSScriptRoot "install-nakama-godot-sdk.ps1"

function New-LocalSecret {
    $bytes = New-Object byte[] 32
    $generator = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $generator.GetBytes($bytes) } finally { $generator.Dispose() }
    return [Convert]::ToBase64String($bytes).TrimEnd("=").Replace("+", "-").Replace("/", "_")
}

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw "Docker CLI was not found. Install and start Docker Desktop, then reopen PowerShell."
}
& docker compose version
if ($LASTEXITCODE -ne 0) { throw "Docker Compose v2 is required." }

if (-not (Test-Path $envFile)) {
    $lines = @(
        "NAKAMA_CONSOLE_USER=admin"
        "NAKAMA_CONSOLE_PASSWORD=$(New-LocalSecret)"
        "NAKAMA_SERVER_KEY=local-dev-server-key"
        "NAKAMA_HTTP_KEY=$(New-LocalSecret)"
        "NAKAMA_SESSION_ENCRYPTION_KEY=$(New-LocalSecret)"
        "POSTGRES_ADMIN_PASSWORD=$(New-LocalSecret)"
        "NAKAMA_DB_PASSWORD=$(New-LocalSecret)"
        "CMS_DB_PASSWORD=$(New-LocalSecret)"
        "PAYLOAD_SECRET=$(New-LocalSecret)"
    )
    [System.IO.File]::WriteAllLines($envFile, $lines, [System.Text.UTF8Encoding]::new($false))
    Write-Host "Created local-only secrets in experiments/nakama-stack/.env"
} else {
    Write-Host "Using existing local configuration: experiments/nakama-stack/.env"
}

Write-Host "Validating Docker Compose configuration..."
& docker compose --env-file $envFile -f $composeFile config --quiet
if ($LASTEXITCODE -ne 0) { throw "Docker Compose configuration is invalid. Check .env values." }

Write-Host "Building and starting PostgreSQL, Nakama and Payload..."
& docker compose --env-file $envFile -f $composeFile up --build -d
if ($LASTEXITCODE -ne 0) { throw "Docker Compose failed to start the stack. Inspect container logs." }

$nakamaReady = $false
$cmsReady = $false
for ($attempt = 1; $attempt -le 90; $attempt++) {
    try {
        $response = Invoke-WebRequest -Uri "http://127.0.0.1:7350/healthcheck" -UseBasicParsing -TimeoutSec 3
        if ($response.StatusCode -eq 200) { $nakamaReady = $true }
    } catch {}
    try {
        $response = Invoke-WebRequest -Uri "http://127.0.0.1:3000/admin" -UseBasicParsing -MaximumRedirection 0 -TimeoutSec 3 -ErrorAction SilentlyContinue
        if ($response.StatusCode -lt 500) { $cmsReady = $true }
    } catch {
        if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -lt 500) { $cmsReady = $true }
    }
    if ($nakamaReady -and $cmsReady) { break }
    Start-Sleep -Seconds 4
}

if (-not $nakamaReady -or -not $cmsReady) {
    & docker compose --env-file $envFile -f $composeFile ps
    & docker compose --env-file $envFile -f $composeFile logs --tail 120 nakama cms postgres
    throw "The stack did not become healthy within 6 minutes. Review the logs above; no data was reset."
}

if (-not (Test-Path (Join-Path $stackRoot "godot/addons/com.heroiclabs.nakama/plugin.cfg"))) {
    Write-Host "Installing the pinned Nakama Godot SDK 3.4.0..."
    & $sdkInstaller
    if ($LASTEXITCODE -ne 0) { throw "Nakama Godot SDK installation failed." }
}

Write-Host ""
Write-Host "IDLE-RPG local stack is ready:"
Write-Host "  Payload Content Studio: http://127.0.0.1:3000/admin"
Write-Host "  Nakama HTTP API:        http://127.0.0.1:7350"
Write-Host "  Nakama Console:         http://127.0.0.1:7351"
Write-Host ""
Write-Host "Open this project in Godot 4.8:"
Write-Host (Join-Path $stackRoot "godot/project.godot")
Write-Host ""
Write-Host "First run: create the Payload administrator, publish a Game Content bundle, then run the Godot scene."
Write-Host "Stop without deleting saved data with scripts/stop-stack.ps1."
