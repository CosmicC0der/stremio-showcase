# Puts the Showcase folder next to Stremio and a "Stremio Showcase" shortcut on the desktop.
# Stremio's own files and its normal shortcut are not changed. Needs no administrator rights.
param([string]$Stremio, [string]$Desktop = [Environment]::GetFolderPath('Desktop'))
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'find-stremio.ps1')
$from = Join-Path (Split-Path $PSScriptRoot) 'showcase'

Write-Host ''
Write-Host '  Stremio Showcase' -ForegroundColor White
Write-Host ''
try {
    if (-not $Stremio) { $Stremio = Find-Stremio }
    if (-not $Stremio) {
        Write-Host '  Stremio 5 was not found on this computer.' -ForegroundColor Yellow
        Write-Host '  Install it from https://www.stremio.com/downloads, open it once, then run this again.'
        exit 1
    }
    $Stremio = $Stremio.TrimEnd('\')
    if (-not (Test-Path -LiteralPath (Join-Path $Stremio 'stremio-runtime.exe'))) {
        Write-Host '  A part of Stremio is missing (stremio-runtime.exe). Please install Stremio again.' -ForegroundColor Yellow
        exit 1
    }
    $open = Test-ShowcaseOpen

    # The theme folder is replaced as a whole, so nothing of an older version stays behind.
    $to = Join-Path $Stremio 'showcase'
    $theme = Join-Path $to 'theme'
    if (Test-Path -LiteralPath $theme) { Remove-Item -LiteralPath $theme -Recurse -Force }
    New-Item -ItemType Directory -Force -Path $to | Out-Null
    Get-ChildItem -LiteralPath $from | Copy-Item -Destination $to -Recurse -Force
    # Windows marks downloaded files and would ask about them each time Showcase opens.
    Get-ChildItem -LiteralPath $to -Recurse -File | Unblock-File

    $link = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $Desktop 'Stremio Showcase.lnk'))
    $link.TargetPath = Join-Path $env:SystemRoot 'System32\wscript.exe'
    $link.Arguments = '//E:JScript //Nologo "' + (Join-Path $to 'Open Showcase.js') + '"'
    $link.WorkingDirectory = $to
    $link.IconLocation = (Join-Path $Stremio 'stremio-shell-ng.exe') + ',0'
    $link.Description = 'Stremio with the Showcase look'
    $link.Save()

    Write-Host '  Done! Open "Stremio Showcase" on your desktop.' -ForegroundColor Green
    Write-Host '  The first time, sign in to Stremio again. Your library and add-ons come back with it.'
    if ($open) { Write-Host '  Showcase is open right now. Quit it next to the clock too (right-click its icon, Quit), then open it again.' -ForegroundColor Yellow }
} catch {
    Write-Host "  That did not work: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
