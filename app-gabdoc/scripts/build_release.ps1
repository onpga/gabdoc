$ErrorActionPreference = "Stop"
$App = Split-Path -Parent $PSScriptRoot
$Repo = Split-Path -Parent $App

& "$PSScriptRoot\ensure_disk_space.ps1" -MinFreeGB 8.0

Set-Location $App
$Flutter = "C:\Users\zto\flutter\bin\flutter.bat"
if (-not (Test-Path ".\android\gradlew.bat")) { & "$PSScriptRoot\setup_android.ps1" }
& $Flutter pub get
& $Flutter build apk --release --target-platform android-arm64
$apk = ".\build\app\outputs\flutter-apk\app-arm64-v8a-release.apk"
if (-not (Test-Path $apk)) { $apk = ".\build\app\outputs\flutter-apk\app-release.apk" }
if (-not (Test-Path $apk)) { throw "APK introuvable après build" }
$out = Join-Path $Repo "backend\releases"
New-Item -ItemType Directory -Force -Path $out | Out-Null
Copy-Item -Force $apk (Join-Path $out "gabdoc.apk")
$pubspec = Get-Content (Join-Path $App "pubspec.yaml") -Raw
if ($pubspec -match 'version:\s*(\S+)') {
    $ver = $Matches[1]
    $name, $code = $ver -split '\+', 2
    '{"version_name":"' + $name + '","version_code":' + $code + '}' | Set-Content (Join-Path $out "version.json")
}
Write-Host "APK -> backend/releases/gabdoc.apk"