$ErrorActionPreference = "Stop"
$Rh = "c:\Users\zto\Downloads\GestionRH-main\GestionRH-main\app-employe"
$App = Split-Path -Parent $PSScriptRoot
$Android = Join-Path $App "android"
if (Test-Path $Android) { Remove-Item -Recurse -Force $Android }
robocopy (Join-Path $Rh "android") $Android /E /XD .gradle build .kotlin /NFL /NDL /NJH /NJS | Out-Null
$bg = Join-Path $Android "app\build.gradle.kts"
$c = Get-Content $bg -Raw
$c = $c -replace 'com\.dgs\.app_employe', 'ga.gabdoc.gabdoc_app'
$c = $c -replace 'id\("com\.google\.gms\.google-services"\)\s*\n', ''
Set-Content $bg $c -NoNewline
$m = Join-Path $Android "app\src\main\AndroidManifest.xml"
Set-Content $m ((Get-Content $m -Raw) -replace 'DGS Agent', 'GabDoc') -NoNewline
$newKt = Join-Path $Android "app\src\main\kotlin\ga\gabdoc\gabdoc_app"
New-Item -ItemType Directory -Force -Path $newKt | Out-Null
Set-Content (Join-Path $newKt "MainActivity.kt") "package ga.gabdoc.gabdoc_app`nimport io.flutter.embedding.android.FlutterActivity`nclass MainActivity: FlutterActivity()"
$old = Join-Path $Android "app\src\main\kotlin\com"
if (Test-Path $old) { Remove-Item -Recurse -Force $old }
Copy-Item (Join-Path $Rh "android\local.properties") (Join-Path $Android "local.properties") -Force
Write-Host "android OK"