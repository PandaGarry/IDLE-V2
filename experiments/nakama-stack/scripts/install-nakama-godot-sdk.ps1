$ErrorActionPreference = "Stop"

$version = "3.4.0"
$projectRoot = Split-Path -Parent $PSScriptRoot
$addonTarget = Join-Path $projectRoot "godot/addons/com.heroiclabs.nakama"
$releaseUrl = "https://api.github.com/repos/heroiclabs/nakama-godot/releases/tags/v$version"
$tempRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("nakama-godot-sdk-" + [guid]::NewGuid().ToString("N"))
$archivePath = Join-Path $tempRoot "sdk.zip"

New-Item -ItemType Directory -Path $tempRoot -Force | Out-Null
try {
    $release = Invoke-RestMethod -Uri $releaseUrl -Headers @{ "Accept" = "application/vnd.github+json" }
    $asset = $release.assets | Where-Object { $_.name -match "^nakama.*\.zip$" } | Select-Object -First 1
    if (-not $asset) {
        $names = ($release.assets | ForEach-Object { $_.name }) -join ", "
        throw "Could not identify the SDK archive in release $version. Available assets: $names"
    }

    Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $archivePath
    Expand-Archive -Path $archivePath -DestinationPath $tempRoot -Force

    $addon = Get-ChildItem -Path $tempRoot -Directory -Recurse |
        Where-Object { $_.Name -eq "com.heroiclabs.nakama" } |
        Select-Object -First 1
    if (-not $addon) {
        throw "The SDK archive did not contain addons/com.heroiclabs.nakama."
    }

    New-Item -ItemType Directory -Path (Split-Path -Parent $addonTarget) -Force | Out-Null
    if (Test-Path $addonTarget) { Remove-Item $addonTarget -Recurse -Force }
    Copy-Item -Path $addon.FullName -Destination $addonTarget -Recurse -Force
    Write-Host "Installed Heroic Labs Nakama Godot SDK $version into $addonTarget"
}
finally {
    if (Test-Path $tempRoot) { Remove-Item $tempRoot -Recurse -Force }
}
