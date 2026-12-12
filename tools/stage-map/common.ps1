# Shared by build.ps1 and decrypt.ps1 (dot-sourced; not meant to be run on its own).

# The published page has to be the one on origin/main, not an older local copy: a git fetch first,
# then a comparison of the local file with origin/main.
function Assert-PublishedOnOrigin([string]$radice) {
  & git -C $radice fetch --quiet origin main
  if ($LASTEXITCODE -ne 0) { throw 'git fetch failed (offline?): cannot tell whether public/stage-map/index.html is the published one. Retry when online.' }
  & git -C $radice diff --quiet origin/main -- public/stage-map/index.html
  if ($LASTEXITCODE -ne 0) { throw "public/stage-map/index.html differs from origin/main (git exit code $LASTEXITCODE). Run git pull first; if the difference is your own build, push it." }
}

# StatiCrypt comes from package-lock.json, every dependency at a fixed version and hash, not from npx.
# npm ci runs only when node_modules is missing or older than the lock (after a git pull that changed it),
# with install scripts off and without the password in npm's environment. Returns the CLI script to run with node.
function Install-StatiCrypt([string]$qui) {
  $cli = Join-Path $qui 'node_modules\staticrypt\cli\index.js'
  $installato = Join-Path $qui 'node_modules\.package-lock.json'   # written by npm at the end of every install
  $lock = Join-Path $qui 'package-lock.json'
  if ((Test-Path $cli) -and (Test-Path $installato) -and (Get-Item $installato).LastWriteTimeUtc -ge (Get-Item $lock).LastWriteTimeUtc) { return $cli }
  $password = $env:STATICRYPT_PASSWORD
  $env:STATICRYPT_PASSWORD = $null
  Push-Location $qui
  try { & npm ci --ignore-scripts --no-audit --no-fund | Out-Host; $esito = $LASTEXITCODE } finally { Pop-Location; $env:STATICRYPT_PASSWORD = $password }
  if ($esito -ne 0 -or -not (Test-Path $cli)) { throw 'npm ci failed in tools\stage-map (offline?): StatiCrypt is not installed.' }
  $cli
}

# SHA-256 of a map file (lowercase hex). StatiCrypt drops a leading UTF-8 BOM when it decrypts, so the hash
# skips it: src\index.html and what comes out of the published page must give the same value.
function Get-MapHash([string]$percorso) {
  $byte = [System.IO.File]::ReadAllBytes($percorso)
  $da = 0
  if ($byte.Length -ge 3 -and $byte[0] -eq 0xEF -and $byte[1] -eq 0xBB -and $byte[2] -eq 0xBF) { $da = 3 }
  $sha = [System.Security.Cryptography.SHA256]::Create()
  try { [BitConverter]::ToString($sha.ComputeHash($byte, $da, $byte.Length - $da)).Replace('-', '').ToLower() } finally { $sha.Dispose() }
}
