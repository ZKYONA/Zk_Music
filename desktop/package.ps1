$ErrorActionPreference = 'Stop'
$version = '45.6.1'
$expected = 'e7677a96d51a3c6f4eb6b3d9fc68600f50720e31b9d9ce2f5afab1bbe091348d'
$root = Join-Path $PWD 'desktop-windows'
$archive = Join-Path $env:RUNNER_TEMP "electron-v$version-win32-x64.zip"
Invoke-WebRequest -Uri "https://github.com/electron/electron/releases/download/v$version/electron-v$version-win32-x64.zip" -OutFile $archive
if ((Get-FileHash $archive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $expected) { throw 'Electron checksum mismatch' }
if (Test-Path $root) { Remove-Item $root -Recurse -Force }
Expand-Archive -Path $archive -DestinationPath $root
Rename-Item (Join-Path $root 'electron.exe') 'ZK Music PRO.exe'
$application = Join-Path $root 'resources/app'
New-Item -ItemType Directory -Path $application -Force | Out-Null
$defaultApp = Join-Path $root 'resources/default_app.asar'
if (Test-Path $defaultApp) { Remove-Item $defaultApp -Force }
Copy-Item 'desktop/main.cjs' $application
Copy-Item 'desktop/package.json' $application
Copy-Item 'dist' $application -Recurse
New-Item -ItemType Directory -Path (Join-Path $application 'scripts') -Force | Out-Null
Copy-Item 'scripts/serve-studio.mjs','scripts/local-ai.mjs','scripts/neural-voice.mjs' (Join-Path $application 'scripts')
Copy-Item 'desktop/LEEME.txt' $root
Set-Content -Path (Join-Path $root 'VERSION.txt') -Value "ZK Music PRO Desktop Beta 1`nElectron $version`nElectron archive SHA-256: $expected`nBuild: $env:GITHUB_SHA"
