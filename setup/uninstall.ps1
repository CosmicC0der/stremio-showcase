# Removes the Showcase folder and its shortcut. Stremio itself stays as it is.
param([string]$Stremio, [string]$Desktop = [Environment]::GetFolderPath('Desktop'), [switch]$Yes)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'find-stremio.ps1')

Write-Host ''
Write-Host '  Remove Stremio Showcase' -ForegroundColor White
Write-Host ''
try {
    if (-not $Stremio) { $Stremio = Find-Stremio }
    $folder = if ($Stremio) { Join-Path $Stremio.TrimEnd('\') 'showcase' }
    if (-not $folder -or -not (Test-Path -LiteralPath (Join-Path $folder 'theme\showcase.css')) -or -not (Test-Path -LiteralPath (Join-Path $folder 'helper.js'))) {
        Write-Host '  Showcase is not installed here, so there is nothing to remove.'
        exit 0
    }
    if (Test-ShowcaseOpen) {
        Write-Host '  Showcase is still open. Close it (also next to the clock), then run this again.' -ForegroundColor Yellow
        exit 1
    }
    if (-not $Yes) {
        Write-Host "  This deletes the folder: $folder"
        if ((Read-Host '  Remove it? (y/n)') -notmatch '^\s*y') { Write-Host '  Nothing was changed.'; exit 0 }
    }
    # Showcase lends Stremio's player its subtitle font. Hand it back if that did not happen yet.
    $picked = Join-Path $env:APPDATA 'Stremio\mpv-config.txt'
    if ((Test-Path -LiteralPath $picked) -and ("$(Get-Content -LiteralPath $picked -Raw)".Trim() -eq (Join-Path $folder 'cache\player.conf'))) { Remove-Item -LiteralPath $picked }
    Remove-Item -LiteralPath $folder -Recurse -Force
    $link = Join-Path $Desktop 'Stremio Showcase.lnk'
    if (Test-Path -LiteralPath $link) { Remove-Item -LiteralPath $link }
    Write-Host '  Removed. Your normal Stremio is still there.' -ForegroundColor Green
} catch {
    Write-Host "  That did not work: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
