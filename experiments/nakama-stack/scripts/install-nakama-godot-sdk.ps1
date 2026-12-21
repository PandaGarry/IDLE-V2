$ErrorActionPreference = "Stop"

$version = "3.4.0"
$projectRoot = Split-Path -Parent $PSScriptRoot
$addonTarget = Join-Path $projectRoot "godot/addons/com.heroiclabs.nakama"
$tempRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("nakama-godot-sdk-" + [guid]::NewGuid().ToString("N"))
$archivePath = Join-Path $tempRoot "sdk-source.zip"
$archiveUrl = "https://github.com/heroiclabs/nakama-godot/archive/refs/tags/v$version.zip"

New-Item -ItemType Directory -Path $tempRoot -Force | Out-Null
try {
    Invoke-WebRequest -Uri $archiveUrl -OutFile $archivePath
    Expand-Archive -Path $archivePath -DestinationPath $tempRoot -Force

    $addon = Get-ChildItem -Path $tempRoot -Directory -Recurse |
        Where-Object { $_.Name -eq "com.heroiclabs.nakama" } |
        Select-Object -First 1
    if (-not $addon) {
        throw "The Nakama Godot SDK $version source archive did not contain addons/com.heroiclabs.nakama."
    }

    New-Item -ItemType Directory -Path (Split-Path -Parent $addonTarget) -Force | Out-Null
    if (Test-Path $addonTarget) { Remove-Item $addonTarget -Recurse -Force }
    Copy-Item -Path $addon.FullName -Destination $addonTarget -Recurse -Force
    Write-Host "Installed Heroic Labs Nakama Godot SDK $version into $addonTarget"
}
finally {
    if (Test-Path $tempRoot) { Remove-Item $tempRoot -Recurse -Force }
}
