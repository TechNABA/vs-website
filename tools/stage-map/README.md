# Stage map

The password-protected connection map of the studio, published at `/stage-map/`
(`public/stage-map/index.html`). It is one self-contained HTML page, encrypted with
[StatiCrypt](https://github.com/robinmoisson/staticrypt) 3.5.4: this repository is public, so only the
encrypted page is committed.

| File | What it is |
| --- | --- |
| `src/index.html` | The map in plain text. **Git-ignored, never committed.** |
| `template-naba.html` | The dark password page with the NABA logo (a restyled StatiCrypt template). |
| `staticrypt.json` | The salt. Not a secret; kept fixed so "remember me" survives updates. |
| `src/published.sha256` | Hash of the published map that `src/index.html` comes from. Git-ignored; written by both scripts. |
| `build.ps1` | Encrypts `src/index.html` into `public/stage-map/index.html`. |
| `decrypt.ps1` | Recovers `src/index.html` from the published page. |
| `common.ps1` | Code shared by the two scripts. |
| `package.json`, `package-lock.json` | StatiCrypt 3.5.4 and its dependencies, each at a locked version. |

The password is not stored anywhere in the repository.

The scripts run StatiCrypt from `node_modules\` here (git-ignored), not with `npx`. When it is missing or
older than `package-lock.json` they install it first with `npm ci --ignore-scripts`, with the password
removed from npm's environment: the first run on a machine needs Node.js and network access.

## Update the map

```powershell
$env:STATICRYPT_PASSWORD = '<password>'
& .\tools\stage-map\decrypt.ps1   # on a new machine, or when build.ps1 asks for it (see below)
# edit tools\stage-map\src\index.html, check it in a browser
& .\tools\stage-map\build.ps1
git add public/stage-map/index.html
git commit -m "Update stage map"
git push
```

The push to `main` deploys the site in about two minutes.

Both scripts run `git fetch` and stop if `public/stage-map/index.html` differs from `origin/main`: run
`git pull` (or push your own build). `build.ps1` also refuses a `src/index.html` that does not start from the
map published now, which happens when another machine updated the map since you last ran `decrypt.ps1` or
`build.ps1` here: building would erase that update. Run `decrypt.ps1`: it puts the published map in `src/`
and keeps your previous source as `src/index.html.bak`, so copy your edits over from there and build again.

## Change the password

Run `build.ps1 -NewPassword` with the new password in `$env:STATICRYPT_PASSWORD`, commit and push. The new
password must be at least 14 characters: the page and its salt are public, so a short one could be guessed
offline. Visitors who ticked "remember me" are asked for the new one. Without `-NewPassword` the script refuses a password
that does not open the published map, so a typo cannot lock everyone out.
If `public/stage-map/index.html` does not exist there is nothing to check against, so `-NewPassword` is the only way to build.

With `-NewPassword` the script cannot check that `src/index.html` starts from the published map (it has only the
new password): run `decrypt.ps1` with the current password first.

A new password does not cut off whoever has the old one: every earlier encrypted version of the map
stays in the public repo's history and still opens with the old password. If the password leaks,
changing it is not enough: the old versions have to leave the history too.
Every password used so far, including those of the versions built before the 14-character check existed
(before 2026-11-26), was random and at least 14 characters long: the old versions in the history are as
hard to guess as the current one (owner, 2026-12-12).
