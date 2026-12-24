$path = Join-Path $PSScriptRoot "..\public\pro-visio.html"
$b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($path))
Set-Location (Join-Path $PSScriptRoot "..")
railway ssh -s gabdoc-api -- node -e "require('fs').writeFileSync('/tmp/p.b64','')"
$chunkSize = 3000
for ($i = 0; $i -lt $b64.Length; $i += $chunkSize) {
  $len = [Math]::Min($chunkSize, $b64.Length - $i)
  $chunk = $b64.Substring($i, $len)
  railway ssh -s gabdoc-api -- node -e "require('fs').appendFileSync('/tmp/p.b64','$chunk')"
}
$expected = (Get-Item $path).Length
railway ssh -s gabdoc-api -- node -e "const fs=require('fs');const b=fs.readFileSync('/tmp/p.b64','utf8');fs.writeFileSync('/app/public/pro-visio.html',Buffer.from(b,'base64'));fs.unlinkSync('/tmp/p.b64');console.log('ok',fs.statSync('/app/public/pro-visio.html').size);"
if ($LASTEXITCODE -ne 0) { throw "SSH upload failed" }
Write-Host "Attendu $expected octets localement — vérifiez 'ok' ci-dessus."
railway ssh -s gabdoc-api -- node scripts/visio-now.mjs