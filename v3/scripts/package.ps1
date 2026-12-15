$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $root "dist"
$releaseDir = Join-Path $dist "compose-copilot-v3"

function Assert-Exists([string]$Path, [string]$Label) {
  if (-not (Test-Path -LiteralPath $Path)) {
    throw "Missing $Label`: $Path"
  }
}

$manifestPath = Join-Path $root "manifest.json"
Assert-Exists $manifestPath "manifest"
$manifest = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
$version = [string]$manifest.version
if ($version -notmatch '^\d+\.\d+\.\d+$') {
  throw "Manifest version must be x.y.z, got: $version"
}

Push-Location $root
try {
  & node "test\unit-smoke.mjs"
  if ($LASTEXITCODE -ne 0) { throw "v3 unit smoke failed." }
  & node "test\background-smoke.mjs"
  if ($LASTEXITCODE -ne 0) { throw "v3 background smoke failed." }
} finally {
  Pop-Location
}

if (Test-Path -LiteralPath $releaseDir) {
  Remove-Item -LiteralPath $releaseDir -Recurse -Force
}
New-Item -ItemType Directory -Force -Path $releaseDir | Out-Null

foreach ($name in @(
  "manifest.json",
  "README.md",
  "SETUP.md",
  "START-HERE.md",
  "CHANGELOG.md",
  "setup-local.cmd",
  "setup-gpu.cmd"
)) {
  $src = Join-Path $root $name
  Assert-Exists $src $name
  Copy-Item -LiteralPath $src -Destination (Join-Path $releaseDir $name)
}

foreach ($name in @("src", "options", "icons", "setup", "popup", "report")) {
  $src = Join-Path $root $name
  Assert-Exists $src $name
  Copy-Item -LiteralPath $src -Destination (Join-Path $releaseDir $name) -Recurse
}

$refs = New-Object System.Collections.Generic.List[string]
$refs.Add([string]$manifest.background.service_worker)
$refs.Add([string]$manifest.options_ui.page)
$refs.Add("report/report.html")
if ($manifest.action -and $manifest.action.default_popup) {
  $refs.Add([string]$manifest.action.default_popup)
}
foreach ($prop in $manifest.icons.PSObject.Properties) {
  $refs.Add([string]$prop.Value)
}
if ($manifest.action -and $manifest.action.default_icon) {
  foreach ($prop in $manifest.action.default_icon.PSObject.Properties) {
    $refs.Add([string]$prop.Value)
  }
}
foreach ($cs in @($manifest.content_scripts)) {
  foreach ($js in @($cs.js)) {
    $refs.Add([string]$js)
  }
}
foreach ($ref in $refs) {
  if ([string]::IsNullOrWhiteSpace($ref)) {
    throw "Manifest contains an empty file reference."
  }
  Assert-Exists (Join-Path $releaseDir $ref) "manifest reference $ref"
}

$bad = Get-ChildItem -LiteralPath $releaseDir -Recurse -Force | Where-Object {
  $rel = $_.FullName.Substring($releaseDir.Length).TrimStart([char]'\', [char]'/')
  $_.Name -in @(".env", ".pem", ".crx") -or
  $rel -match '^(test|scripts|dist)([\\/]|$)'
}
if ($bad) {
  throw "Forbidden release file: $($bad[0].FullName)"
}

$secretPattern = 'oc_sk_[A-Za-z0-9_-]{20,}|sk-or-v1-[A-Za-z0-9]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----'
$textFiles = Get-ChildItem -LiteralPath $releaseDir -Recurse -File | Where-Object {
  $_.Extension -in @(".js", ".json", ".md", ".ps1", ".cmd", ".html", ".css", ".txt")
}
$hits = @($textFiles | Select-String -Pattern $secretPattern)
if ($hits.Count -gt 0) {
  throw "Possible secret in release: $($hits[0].Path):$($hits[0].LineNumber)"
}

foreach ($js in Get-ChildItem -LiteralPath $releaseDir -Recurse -File -Filter "*.js") {
  & node --check $js.FullName
  if ($LASTEXITCODE -ne 0) {
    throw "Syntax check failed: $($js.FullName)"
  }
}

$zip = Join-Path $dist ("compose-copilot-v3-" + $version + ".zip")
$stableZip = Join-Path $dist "compose-copilot-v3.zip"
if (Test-Path -LiteralPath $zip) { Remove-Item -LiteralPath $zip -Force }
if (Test-Path -LiteralPath $stableZip) { Remove-Item -LiteralPath $stableZip -Force }
Compress-Archive -Path (Join-Path $releaseDir "*") -DestinationPath $zip -Force
Copy-Item -LiteralPath $zip -Destination $stableZip -Force

$hash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLower()
$sumPath = Join-Path $dist "SHA256SUMS.txt"
"$hash  $(Split-Path -Leaf $zip)" | Set-Content -LiteralPath $sumPath -Encoding ASCII
$sizeMb = [math]::Round((Get-Item -LiteralPath $zip).Length / 1MB, 2)

Write-Host ""
Write-Host "Release $version ready."
Write-Host "  Folder:   $releaseDir"
Write-Host "  Zip:      $zip"
Write-Host "  Stable:   $stableZip"
Write-Host "  SHA256:   $hash"
Write-Host "  Size:     $sizeMb MB"
Write-Host "  Checksum: $sumPath"
