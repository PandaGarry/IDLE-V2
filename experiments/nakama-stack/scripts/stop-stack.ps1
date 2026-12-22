$ErrorActionPreference = "Stop"
$stackRoot = Split-Path -Parent $PSScriptRoot
$composeFile = Join-Path $stackRoot "compose.yaml"
$envFile = Join-Path $stackRoot ".env"
if (-not (Test-Path $envFile)) {
    Write-Host "No local .env file exists; the stack is not configured."
    exit 0
}
& docker compose --env-file $envFile -f $composeFile down
if ($LASTEXITCODE -ne 0) { throw "Docker Compose could not stop the stack." }
Write-Host "Stack stopped. PostgreSQL volume and saved game data were preserved."
