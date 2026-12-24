$files = @(
  "pro-visio.html",
  "install.html",
  "web-app.html"
)
$public = Join-Path $PSScriptRoot "..\public"
Set-Location (Join-Path $PSScriptRoot "..")
foreach ($name in $files) {
  $path = Join-Path $public $name
  if (-not (Test-Path $path)) { throw "Missing $path" }
  $b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($path))
  $remote = "/app/public/$name"
  railway ssh -s gabdoc-api -- node -e "require('fs').writeFileSync('/tmp/w.b64','')"
  $chunkSize = 3000
  for ($i = 0; $i -lt $b64.Length; $i += $chunkSize) {
    $len = [Math]::Min($chunkSize, $b64.Length - $i)
    $chunk = $b64.Substring($i, $len)
    railway ssh -s gabdoc-api -- node -e "require('fs').appendFileSync('/tmp/w.b64','$chunk')"
  }
  railway ssh -s gabdoc-api -- node -e "const fs=require('fs');const b=fs.readFileSync('/tmp/w.b64','utf8');fs.writeFileSync('$remote',Buffer.from(b,'base64'));fs.unlinkSync('/tmp/w.b64');console.log('ok','$name',fs.statSync('$remote').size);"
  if ($LASTEXITCODE -ne 0) { throw "Upload failed: $name" }
}
Write-Host "Web assets uploaded."
railway ssh -s gabdoc-api -- node scripts/visio-now.mjs