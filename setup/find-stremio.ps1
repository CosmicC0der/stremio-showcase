# Finds the folder of Stremio 5. Gives nothing back when it is not on this computer.
function Find-Stremio {
    $places = @()
    foreach ($root in 'HKCU:\Software', 'HKLM:\Software', 'HKLM:\Software\WOW6432Node') {
        $places += Get-ItemProperty "$root\Microsoft\Windows\CurrentVersion\Uninstall\*" -ErrorAction SilentlyContinue |
            Where-Object { $_.DisplayName -like 'Stremio*' -and $_.InstallLocation } |
            ForEach-Object { $_.InstallLocation.Trim('"') }
    }
    $places += Join-Path $env:LOCALAPPDATA 'Programs\Stremio'
    $places | Where-Object { Test-Path -LiteralPath (Join-Path $_ 'stremio-shell-ng.exe') } | Select-Object -First 1
}

# True while Stremio Showcase is open.
function Test-ShowcaseOpen {
    try { (Invoke-WebRequest 'http://localhost:47470/__showcase/ping' -UseBasicParsing -TimeoutSec 2).Content -eq 'showcase' } catch { $false }
}
