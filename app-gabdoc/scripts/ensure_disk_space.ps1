# Avant chaque build APK : vide les gros caches puis vérifie l'espace (WebRTC/LiveKit = ~8 Go pendant Gradle).
param(
    [double]$MinFreeGB = 8.0
)

$ErrorActionPreference = "Continue"

function Get-FreeGb {
    $free = (Get-PSDrive -Name C).Free
    return [math]::Round($free / 1GB, 2)
}

function Clear-BuildCaches {
    Write-Host "Nettoyage caches (Gradle complet, npm, Flutter, temp)…"
    Stop-Process -Name java -Force -ErrorAction SilentlyContinue

    $app = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
    $wipe = @(
        "$env:USERPROFILE\.gradle"
        "$env:LOCALAPPDATA\npm-cache"
        "$env:LOCALAPPDATA\Pub\Cache\_temp"
        (Join-Path $app "build")
        (Join-Path $app "android\.gradle")
        (Join-Path $app "android\app\build")
        (Join-Path $app ".dart_tool\flutter_build")
    )
    foreach ($p in $wipe) {
        if (Test-Path $p) {
            Remove-Item -LiteralPath $p -Recurse -Force -ErrorAction SilentlyContinue
            Write-Host "  supprimé: $p"
        }
    }

    foreach ($tmp in @($env:TEMP, "$env:LOCALAPPDATA\Temp")) {
        if (Test-Path $tmp) {
            Get-ChildItem $tmp -Force -ErrorAction SilentlyContinue |
                Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
        }
    }
    try { Clear-RecycleBin -Force -ErrorAction SilentlyContinue } catch { }
}

# Toujours nettoyer avant build (évite cache Gradle corrompu + libère de la place).
Clear-BuildCaches

$free = Get-FreeGb
Write-Host "Espace libre C: $free Go (minimum: $MinFreeGB Go)"

if ($free -lt $MinFreeGB) {
    $ErrorActionPreference = "Stop"
    throw @"
Toujours pas assez d'espace ($free Go < $MinFreeGB Go).
Blocage concret : le build LiveKit/WebRTC télécharge ~5-8 Go dans C:\Users\zto\.gradle pendant la compilation.

À faire une fois sur la machine (hors Cursor si besoin) :
  - Supprimer de gros fichiers dans Téléchargements / Vidéos
  - Ou désinstaller une appli lourde
Puis relancer : .\build_release.ps1
"@
}