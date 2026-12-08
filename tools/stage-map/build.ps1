# Encrypts the stage map (tools/stage-map/src/index.html) into public/stage-map/index.html with StatiCrypt.
# Usage, from any folder:
#   $env:STATICRYPT_PASSWORD = '<password>'; & .\tools\stage-map\build.ps1
# Then commit public/stage-map/index.html and push: the site deploys on push to main.
# It refuses a password that does not open the published map (a typo would lock everyone out),
# checked against the copy on origin/main (git fetch first: run git pull if it differs).
# It also refuses a source that does not start from the map published now (another machine updated it since
# you last ran decrypt.ps1 or build.ps1): run decrypt.ps1, which keeps your source as src\index.html.bak.
# To change the password on purpose, add -NewPassword: neither check applies then, so run decrypt.ps1
# (with the current password) first, to be sure src is the published map.
# With no published map at all, -NewPassword is the only way to build.
param([switch]$NewPassword)
$ErrorActionPreference = 'Stop'
$qui = $PSScriptRoot
. (Join-Path $qui 'common.ps1')
$radice = (Resolve-Path (Join-Path $qui '..\..')).Path
$src = Join-Path $qui 'src\index.html'
$out = Join-Path $qui 'out'
$registro = Join-Path $qui 'src\published.sha256'   # hash of the published map that src\index.html comes from (git-ignored, like src)

if (-not $env:STATICRYPT_PASSWORD) { throw 'Set $env:STATICRYPT_PASSWORD first (the password is never stored in the repo).' }
if (-not (Test-Path $src)) { throw "Missing $src. Recover it from the published page with decrypt.ps1." }
# a new password only: the page is public and the salt too, so a short one could be guessed offline (--short below only hides StatiCrypt's own warning)
if ($NewPassword -and $env:STATICRYPT_PASSWORD.Length -lt 14) { throw 'A new password must be at least 14 characters.' }
$pubblicata = Join-Path $radice 'public\stage-map\index.html'
# no published map: there is nothing to check the password against, so only -NewPassword (with its 14-character minimum) can build
if (-not (Test-Path $pubblicata) -and -not $NewPassword) { throw 'public\stage-map\index.html does not exist, so there is no published map to check the password against. To publish the first one run build.ps1 -NewPassword.' }
if ((Test-Path $pubblicata) -and -not $NewPassword) {
  # the check opens the local copy: it has to be the one origin/main publishes, not an older one
  Assert-PublishedOnOrigin $radice
  $salt = (Get-Content (Join-Path $qui 'staticrypt.json') -Raw | ConvertFrom-Json).salt
  $prova = $out   # git-ignored: the plaintext of the check never lands in a tracked folder
  if (Test-Path $prova) { Remove-Item -Recurse -Force $prova }
  try {
    # no 2>$null: on PowerShell 5.1 a redirected stderr line (an "npm notice") is an error under Stop, and the plaintext would stay on disk.
    # A wrong password is reported on stdout with exit 0: the outcome is whether the file was written.
    & npx --yes staticrypt@3.5.4 $pubblicata --decrypt -d $prova -c false -s $salt | Out-Null
    $apre = ($LASTEXITCODE -eq 0) -and (Test-Path (Join-Path $prova 'index.html'))
    if ($apre) { $base = Get-MapHash (Join-Path $prova 'index.html') }
  } finally {
    if (Test-Path $prova) { Remove-Item -Recurse -Force $prova }
  }
  if (-not $apre) { throw 'This password does not open the published map. Check it; to change the password on purpose, run build.ps1 -NewPassword.' }
  # the source has to start from the map published now: otherwise this build erases what another machine published since
  $registrato = if (Test-Path $registro) { ([string](Get-Content $registro -Raw)).Trim() }
  if (-not $registrato) {
    # first build after this check was added (or src copied by hand): nothing to compare with, so it goes on and records the new state
    Write-Warning 'No record of which published map src\index.html comes from, so it is assumed to start from the one published now. If another machine changed the map since you last took the source, stop now and run decrypt.ps1 (it keeps your source as src\index.html.bak).'
  } elseif ($registrato -ne $base) {
    throw 'src\index.html does not start from the published map: the published page changed since you last ran decrypt.ps1 or build.ps1 here (another machine updated it). Building now would erase that update. Run decrypt.ps1: it puts the published map in src\ and keeps your current source as src\index.html.bak; copy your edits from there, then build again.'
  }
}
if (Test-Path $out) { Remove-Item -Recurse -Force $out }

# the same salt every time (staticrypt.json), so a visitor's "remember me" survives an update;
# StatiCrypt resolves the config path from the current folder, so it runs from this one with relative paths
$argomenti = @(
  '--yes', 'staticrypt@3.5.4', 'src\index.html', '-d', 'out', '-c', 'staticrypt.json', '--short',
  '-t', 'template-naba.html', '--remember', '30',
  '--template-title', 'NABA Virtual Studio',
  '--template-instructions', 'Enter the password you received with the link.',
  '--template-button', 'Open the map',
  '--template-placeholder', 'Password',
  '--template-remember', 'Remember me on this device for 30 days',
  '--template-error', 'Wrong password. Check it and try again.'
)
Push-Location $qui
try { & npx @argomenti; $esito = $LASTEXITCODE } finally { Pop-Location }
if ($esito -ne 0) { throw 'StatiCrypt failed.' }

$pagina = Join-Path $out 'index.html'
if ((Get-Content $pagina -Raw) -match 'VS-RENDER') { throw 'The output still contains plaintext: not copied.' }
Copy-Item $pagina (Join-Path $radice 'public\stage-map\index.html') -Force
Set-Content $registro (Get-MapHash $src) -Encoding ascii
Remove-Item -Recurse -Force $out
Write-Output 'public/stage-map/index.html updated. Commit and push to publish.'
