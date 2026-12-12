# Recovers the stage map source from the published page: public/stage-map/index.html → tools/stage-map/src/index.html.
# Use it on a new machine, if the local source is lost, or when build.ps1 says the source does not start from
# the published map. An existing source is kept as index.html.bak.
# The copy to decrypt has to be the one on origin/main (git fetch first: run git pull if it differs).
# It records the hash of the map it decrypts (src\published.sha256) so that build.ps1 can tell the source comes from it.
# Usage:
#   $env:STATICRYPT_PASSWORD = '<password>'; & .\tools\stage-map\decrypt.ps1
$ErrorActionPreference = 'Stop'
$qui = $PSScriptRoot
. (Join-Path $qui 'common.ps1')
$staticrypt = Install-StatiCrypt $qui
$radice = (Resolve-Path (Join-Path $qui '..\..')).Path
$pubblicata = Join-Path $radice 'public\stage-map\index.html'
$cartella = Join-Path $qui 'src'
$tmp = Join-Path $qui 'out'

Assert-PublishedOnOrigin $radice
if (-not $env:STATICRYPT_PASSWORD) { throw 'Set $env:STATICRYPT_PASSWORD first.' }
$salt = (Get-Content (Join-Path $qui 'staticrypt.json') -Raw | ConvertFrom-Json).salt
if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }

& node $staticrypt $pubblicata --decrypt -d $tmp -c false -s $salt
if ($LASTEXITCODE -ne 0 -or -not (Test-Path (Join-Path $tmp 'index.html'))) { throw 'Decryption failed: wrong password or salt.' }

New-Item -ItemType Directory -Force $cartella | Out-Null
$src = Join-Path $cartella 'index.html'
$nuovo = Join-Path $tmp 'index.html'
# a source identical to the published map needs no backup; a different one goes to .bak, but never over an
# earlier .bak, which may hold edits not yet copied back (a second decrypt.ps1 in a row would erase them)
if ((Test-Path $src) -and (Get-MapHash $src) -ne (Get-MapHash $nuovo)) {
  if (Test-Path "$src.bak") {
    Remove-Item -Recurse -Force $tmp
    throw "$src.bak already exists and may hold edits not yet copied back: copy them, delete $src.bak, then run decrypt.ps1 again."
  }
  Move-Item $src "$src.bak"
}
Move-Item $nuovo $src -Force
Set-Content (Join-Path $cartella 'published.sha256') (Get-MapHash $src) -Encoding ascii
Remove-Item -Recurse -Force $tmp
Write-Output "Source recovered in $src."
