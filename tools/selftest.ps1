$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$notes = @()
function Log($m) { Write-Host $m; $script:notes += $m }
$setup = Get-ChildItem dist\HM.Fly.Admin.Setup.*.exe | Select-Object -First 1
$unpacked = Join-Path $root 'dist\win-unpacked\HM Fly Admin.exe'
$outDir = Join-Path $root 'dist\selftest'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
$env:HMFLY_SELFTEST_OUT = $outDir
$proc = Start-Process -FilePath $unpacked -ArgumentList '--selftest' -PassThru
$proc | Wait-Process -Timeout 180 -ErrorAction SilentlyContinue
$res = Join-Path $outDir 'selftest-result.json'
if (Test-Path $res) {
  $j = Get-Content $res -Raw | ConvertFrom-Json
  Log ("APP_SELFTEST " + $j.test.result)
  Log ("APP_STEPS pass=" + $j.test.pass + " fail=" + $j.test.fail)
  foreach ($s in $j.test.steps) { Log (($(if ($s.pass) { 'PASS ' } else { 'FAIL ' })) + $s.name + " :: " + $s.extra) }
  foreach ($e in $j.test.errors) { Log ("ERROR " + $e) }
  Log ("APP_CLICKS " + $j.test.clicked)
} else { Log 'APP_SELFTEST MISSING RESULT FILE' }
if ($setup) {
  Log ("SETUP " + $setup.Name + " " + $setup.Length + " bytes")
  Start-Process -FilePath $setup.FullName -ArgumentList '/S' -Wait
  $cands = @((Join-Path $env:LOCALAPPDATA 'Programs\hm-fly-admin\HM Fly Admin.exe'), (Join-Path $env:LOCALAPPDATA 'Programs\HM Fly Admin\HM Fly Admin.exe'))
  $exe = $cands | Where-Object { Test-Path $_ } | Select-Object -First 1
  if (-not $exe) { $f = Get-ChildItem (Join-Path $env:LOCALAPPDATA 'Programs') -Recurse -Filter 'HM Fly Admin.exe' -ErrorAction SilentlyContinue | Select-Object -First 1; if ($f) { $exe = $f.FullName } }
  Log ("INSTALLED_EXE " + $exe)
  $desk = @((Join-Path $env:USERPROFILE 'Desktop\HM Fly Admin.lnk'), (Join-Path $env:PUBLIC 'Desktop\HM Fly Admin.lnk')) | Where-Object { Test-Path $_ } | Select-Object -First 1
  Log ("DESKTOP_SHORTCUT " + [bool]$desk)
  Log ("STARTMENU_SHORTCUT " + (Test-Path (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\HM Fly Admin.lnk')))
  if ($exe) { $p2 = Start-Process -FilePath $exe -PassThru; Start-Sleep -Seconds 12; Log ("LAUNCH_ALIVE " + (-not $p2.HasExited)); if (-not $p2.HasExited) { Stop-Process -Id $p2.Id -Force -ErrorAction SilentlyContinue } }
} else { Log 'SETUP MISSING' }
$verdict = 'PASS'
if (-not ($notes -match 'APP_SELFTEST PASS')) { $verdict = 'FAIL' }
if (-not ($notes -match 'INSTALLED_EXE .+HM Fly Admin.exe')) { $verdict = 'FAIL' }
Log ("RESULT " + $verdict)
$md = @('HM Fly Admin 1.0.0 — Windows installer', '')
if ($setup) { $md += '- Installer: `' + $setup.Name + '` — ' + $setup.Length + ' bytes'; $md += '- SHA-256: `' + (Get-FileHash $setup.FullName -Algorithm SHA256).Hash + '`' }
$md += ''; $md += '### Self test'; $md += '```'; $md += $notes; $md += '```'
Set-Content -Path dist\release-notes.md -Value $md -Encoding UTF8
