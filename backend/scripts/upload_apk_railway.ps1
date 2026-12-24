$apk = "c:\Users\zto\Downloads\GabDoc\backend\releases\gabdoc.apk"
if (-not (Test-Path $apk)) { throw "APK manquant: $apk" }
$size = (Get-Item $apk).Length
$b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($apk))
$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = "$env:APPDATA\npm\railway.cmd"
if (-not (Test-Path $psi.FileName)) { $psi.FileName = "railway" }
$psi.Arguments = "ssh -s gabdoc-api -- sh -c ""mkdir -p /app/releases && base64 -d > /app/releases/gabdoc.apk"""
$psi.RedirectStandardInput = $true
$psi.UseShellExecute = $false
$p = [Diagnostics.Process]::Start($psi)
$p.StandardInput.Write($b64)
$p.StandardInput.Close()
$p.WaitForExit()
if ($p.ExitCode -ne 0) { throw "railway ssh exit $($p.ExitCode)" }
Write-Host "OK gabdoc.apk ($size bytes) sur Railway"