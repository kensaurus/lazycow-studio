<#
  Lazycow Studio Setup for Windows: the work behind the setup window (window.ps1, which "Start Lazycow.cmd" opens the first time),
  and a text setup of its own when it is run directly (npx lazycow install).

  It downloads one pinned copy of Node, uv (which brings Python) and, if you say yes, ffmpeg, checks each against the
  SHA-256 in versions.json, and keeps them in %LOCALAPPDATA%\Lazycow. Nothing is installed for the whole computer, no
  admin rights are needed, and PATH is not changed. Then it installs the studio's packages, makes a desktop and Start
  menu shortcut, and opens the studio. Run it again any time: every step that is already done is skipped.

  Works in Windows PowerShell 5.1 (built into Windows 10 and 11). Plain ASCII only, so it reads the same in every console.
  On a Japanese Windows it speaks Japanese: the words are in ja.json, read as UTF-8 (LAZYCOW_LANG=en or ja overrides).
#>
param([string]$Data = "", [string]$Footage = "", [switch]$Yes, [switch]$NoShortcuts, [switch]$NoOpen, [switch]$Force, [string]$Status = "")
# -Yes takes every suggestion; -NoShortcuts and -NoOpen are for test runs (scripts/bootstrap/README.md).
# -Status <file> is how window.ps1 runs it: no questions, and one JSON line for each step, for a stop ("fail", "fix") and for the end ("done").
# -Force carries on when the step 1 check (doctor.ps1) says BLOCKED (also LAZYCOW_FORCE=1, set by npx lazycow install --force).

$ErrorActionPreference = "Stop"
# Started from PowerShell 7 through another program (npx), its modules come first, and Get-FileHash and Add-Type are "not recognized" here.
$env:PSModulePath = (Join-Path $PSHOME "Modules") + ";" + $env:PSModulePath
$ProgressPreference = "SilentlyContinue"   # Invoke-WebRequest's own bar is very slow in 5.1; curl.exe draws ours
$LC = Join-Path $env:LOCALAPPDATA "Lazycow"
$Log = Join-Path $LC "setup.log"
$Steps = 8
if ($Status) { $Yes = $true }
New-Item -ItemType Directory -Force -Path $LC | Out-Null

# One line for the window. Without a BOM, and never a reason to stop.
function Tell($what) {
  if (-not $Status) { return }
  try { [IO.File]::AppendAllText($Status, (($what | ConvertTo-Json -Compress) + "`n"), (New-Object System.Text.UTF8Encoding $false)) } catch { }
}

# What nobody foresaw (a locked file, a full disk, a broken archive) goes into the log, and to the window.
trap {
  try { Add-Content -Path $Log -Value ("  !!  " + $_ + " (line " + $_.InvocationInfo.ScriptLineNumber + ")") -Encoding UTF8 } catch { }
  if (-not $Status) { break }
  $full = $_.Exception.HResult -eq -2147024784 -or "$($_.Exception.InnerException.HResult)" -eq "-2147024784"
  Tell @{ fail = $(if ($full) { "The disk is full." } else { "Something unexpected happened." }); fix = $(if ($full) { "Free some space, then press Try again. It needs 9 GB." } else { "Press Try again. It carries on where it stopped." }) }
  exit 1
}

$Root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..\..")).Path
$V = Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot "versions.json") | ConvertFrom-Json

# --- 1997 called. It wants its installer back. -------------------------------------------------------------------
try {
  $raw = $Host.UI.RawUI
  $raw.WindowTitle = "Lazycow Studio Setup"
  $raw.BackgroundColor = "DarkBlue"; $raw.ForegroundColor = "White"
  Clear-Host
} catch { }

# The person's language: the English line in, the Japanese one out when there is one (ja.json); {0} stands for any text.
$Ja = @()
$lang = if ($env:LAZYCOW_LANG) { $env:LAZYCOW_LANG } else { (Get-UICulture).Name }
if ($lang -like "ja*") {
  try {
    $Ja = @((Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot "ja.json") | ConvertFrom-Json).lines | ForEach-Object {
      [pscustomobject]@{ re = "^" + ([regex]::Replace([regex]::Escape($_[0]), "\\\{\d}", "(.+?)")) + "$"; en = $_[0]; ja = $_[1] }
    })
  } catch { $Ja = @() }
}
function T([string]$text) {
  $core = $text.Trim()
  if (-not $Ja.Count -or -not $core) { return $text }
  $lead = $text.Substring(0, $text.Length - $text.TrimStart().Length)
  foreach ($l in $Ja) {
    if ($l.en -ceq $core) { return $lead + $l.ja }
    $m = [regex]::Match($core, $l.re)
    if ($m.Success) {
      $out = $l.ja
      for ($k = 1; $k -lt $m.Groups.Count; $k++) { $out = $out.Replace("{" + ($k - 1) + "}", (T $m.Groups[$k].Value)) }
      return $lead + $out
    }
  }
  return $text
}
# The log keeps the English, for whoever helps.
function Say([string]$text, [string]$color = "White") { Write-Host (T $text) -ForegroundColor $color; Add-Content -Path $Log -Value $text -Encoding UTF8 }
# The 1997 progress bar: 50 cells of '#', the rest '.', and the percent. ASCII only (the console may not be UTF-8).
function Bar([int]$done) {
  $w = 50; $fill = [int][Math]::Floor($w * $done / $Steps)
  Say ("  [" + ("#" * $fill) + ("." * ($w - $fill)) + "] " + ("{0,3}%" -f [int](100 * $done / $Steps))) "Cyan"
}
function Step([int]$n, [string]$what) {
  Tell @{ step = $n }
  Say ""
  Say ("  ==[ Step {0} of {1} ]{2}" -f $n, $Steps, ("=" * 46)) "DarkCyan"
  Say ("   " + $what) "Yellow"
  Bar ($n - 1)
}
function Ok([string]$what) { Write-Host ("      OK  " + (T $what)) -ForegroundColor Green; Add-Content -Path $Log -Value ("      OK  " + $what) -Encoding UTF8 }
function Fail([string]$what, [string]$fix) {
  Tell @{ fail = $what; fix = ($fix -replace "double-click Start Lazycow again", "press Try again" -replace "^Free at least .*", "Free some space, then press Try again. It needs 9 GB.") }
  Say ""
  Write-Host ("  !!  " + (T $what)) -ForegroundColor Red; Add-Content -Path $Log -Value ("  !!  " + $what) -Encoding UTF8
  if ($fix) { Say ("      What to do: " + $fix) "Cyan" }
  Say ("      The whole story is in " + $Log) "Gray"
  Say ""
  if ($Status) { exit 1 }
  Read-Host (T "Press Enter to close this window")
  exit 1
}
function Ask([string]$question, [string]$default) {
  if ($Yes) { return $default }
  $a = Read-Host ("      " + (T $question) + " [" + $default + "]")
  if ([string]::IsNullOrWhiteSpace($a)) { return $default } else { return $a.Trim().Trim('"') }
}

# A program's output goes to the log (and the screen with -Show); only its exit code decides. Windows PowerShell 5.1
# turns any stderr line of a native program into a stopping error under "Stop", and uv and npm print progress there.
function Run([string]$exe, [string[]]$argv, [switch]$Show) {
  $old = $ErrorActionPreference; $ErrorActionPreference = "Continue"
  try {
    & $exe @argv 2>&1 | ForEach-Object {
      $line = "$_"
      Add-Content -Path $Log -Value $line -Encoding UTF8
      if ($Show) { Write-Host ("      " + (T $line)) -ForegroundColor Gray }
    }
    return $LASTEXITCODE
  } finally { $ErrorActionPreference = $old }
}

# The download goes to a .part file named after its fingerprint, so a stopped one carries on where it was: after a dropped line
# here, or when the setup is opened again. Four tries in a row that bring nothing end it. The finished file is checked; a piece that
# turns out to belong to another copy, or that the server will not add to, is thrown away and the download starts again, once.
function Size([string]$path) { if (Test-Path $path) { return (Get-Item $path).Length } else { return 0 } }
function Fetch([string]$url, [string]$sha, [string]$name) {
  $out = Join-Path $LC ("download\" + $name)
  $part = $out + "." + $sha.Substring(0, 12) + ".part"
  New-Item -ItemType Directory -Force -Path (Split-Path $out) | Out-Null
  if ((Test-Path $out) -and ((Get-FileHash $out -Algorithm SHA256).Hash -ieq $sha)) { Ok "$name (already downloaded)"; return $out }
  # Windows' own curl, by its full path: another one that comes first on the PATH (Git's) cannot write to a folder with Japanese in its name.
  $curl = Join-Path $env:SystemRoot "System32\curl.exe"; if (-not (Test-Path $curl)) { $curl = "curl.exe" }
  $idle = 0; $again = $false
  while ($true) {
    $had = Size $part
    if ($had -gt 0) { Say ("      continuing " + $name + " from " + [int][Math]::Floor($had / 1MB) + " MB ...") "Gray" } else { Say ("      downloading " + $name + " ...") "Gray" }
    $code = & $curl -L --fail --connect-timeout 30 --speed-limit 1 --speed-time 60 "-#" -C - -w "%{http_code}" -o $part $url
    $err = $LASTEXITCODE
    if ((($err -eq 0) -or ("$code" -eq "416")) -and (Test-Path $part)) {  # 416: there is nothing more to send
      Move-Item $part $out -Force
      if ((Get-FileHash $out -Algorithm SHA256).Hash -ieq $sha) { Ok "$name (fingerprint checked)"; return $out }
      Remove-Item $out -Force
      if (($had -gt 0) -and -not $again) { $again = $true; continue }
      Fail "$name did not match its fingerprint (SHA-256), so it was deleted and not used." "Try again later. If it keeps happening, tell us on GitHub: the download may have been changed on its way to you."
    }
    if (($err -eq 33) -and -not $again) { if (Test-Path $part) { Remove-Item $part -Force }; $again = $true; continue }  # this server only sends the whole file
    if ((Size $part) -gt $had) { $idle = 0 } else { $idle++; Say ("      nothing came (curl " + $err + ", HTTP " + $code + ")") "Gray" }
    if ($idle -ge 4) { Fail "Could not download $name." "Check the internet connection, then double-click Start Lazycow again. It carries on where it stopped." }
    Start-Sleep -Seconds 2
  }
}

Set-Content -Path $Log -Value ("Lazycow Studio setup " + (Get-Date -Format s)) -Encoding UTF8
Say "  +------------------------------------------------------------------+" "Cyan"
Say "  |                                                                  |" "Cyan"
Say "  |    L A Z Y C O W   S T U D I O          S E T U P                |" "Cyan"
Say "  |    Your footage. Your PC. You just say yes.                      |" "Cyan"
Say "  |                                                                  |" "Cyan"
Say "  +------------------------------------------------------------------+" "Cyan"
Say "   Did you read README.TXT first? Good. (If not: it is short. And funny.)"
Say "   This takes 10 to 30 minutes and downloads about 1.3 GB. Get a coffee."
Say "   Lazy Kenji is already on the bean bag."

# The check's reasons in a sentence for the window; the details stay in the log. "pc": trying again on this computer will not help.
function Blocked {
  $said = @(Get-Content $Log -Encoding UTF8 -Tail 40); $at = 0
  for ($i = 0; $i -lt $said.Count; $i++) { if ($said[$i] -like "Lazycow check - *") { $at = $i } }
  $bad = ($said[$at..($said.Count - 1)] | Where-Object { $_ -like "[[]XX]*" }) -join "`n"
  if ($bad -match "XX\] System") { return @{ fail = "This Windows is too old."; fix = "Lazycow needs 64-bit Windows 10 (version 1803) or 11."; pc = $true } }
  if ($bad -match "XX\] Processor") { return @{ fail = "Its processor is too small to make videos."; fix = "Use a computer with at least 4 cores and 8 threads."; pc = $true } }
  if ($bad -match "XX\] Memory") { return @{ fail = "It has too little memory."; fix = "Lazycow needs at least 6 GB. Use a computer with more memory."; pc = $true } }
  if ($bad -match "XX\] Free space") { return @{ fail = "There is too little free space."; fix = "Free some space, then press Try again. It needs 9 GB." } }
  return @{ fail = "The downloads cannot be reached."; fix = "Check the internet connection, then press Try again. At work or at school, ask for the downloads to be allowed." }
}

# 1. This PC ------------------------------------------------------------------------------------------------------
Step 1 "Looking at this PC"
# The check before anything is downloaded (doctor.ps1, the same rules as `npx lazycow doctor`). npx lazycow install has
# already run it when LAZYCOW_CHECKED is set.
if (-not $env:LAZYCOW_CHECKED) {
  $verdict = Run (Join-Path $PSHOME "powershell.exe") @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", (Join-Path $PSScriptRoot "doctor.ps1"), "-Dir", $env:LOCALAPPDATA) -Show
  if ($verdict -eq 2 -and -not ($Force -or $env:LAZYCOW_FORCE -eq "1")) {
    if ($Status) { Tell (Blocked); exit 1 }
    Fail "This PC cannot run Lazycow Studio yet (BLOCKED, above). Nothing was downloaded." "Fix what it says, then double-click Start Lazycow again. To install anyway: powershell -ExecutionPolicy Bypass -File scripts\bootstrap\windows.ps1 -Force"
  }
}
if (-not [Environment]::Is64BitOperatingSystem) { Fail "Lazycow Studio needs 64-bit Windows." "Use a 64-bit Windows 10 or 11 PC." }
if (-not (Get-Command curl.exe -ErrorAction SilentlyContinue)) { Fail "curl.exe is missing (it ships with Windows 10 1803 and newer)." "Update Windows, then try again." }
$free = (Get-PSDrive -Name ($env:LOCALAPPDATA.Substring(0, 1))).Free / 1GB
if ($free -lt 6) { Fail ("Only {0:N1} GB free on drive {1}." -f $free, $env:LOCALAPPDATA.Substring(0, 1)) "Free at least 6 GB (20 GB is better for renders), then try again." }
Ok ("64-bit Windows, {0:N0} GB free" -f $free)

# A work or school network (and some antivirus) signs the traffic itself: trust what Windows trusts, not only the built-in lists. And
# curl, uv and npm do not read the proxy that Windows is set to; the check above does, so it passed and then every download failed.
$env:UV_SYSTEM_CERTS = "1"; $env:NODE_USE_SYSTEM_CA = "1"
if (-not $env:HTTPS_PROXY) {
  try {
    $ask = [Uri]"https://github.com/"; $via = [Net.WebRequest]::GetSystemWebProxy().GetProxy($ask)
    if ($via -and $via.Host -ne $ask.Host) { $env:HTTPS_PROXY = $via.AbsoluteUri; $env:HTTP_PROXY = $via.AbsoluteUri; Say ("      using this computer's proxy: " + $via.Authority) "Gray" }
  } catch { }
}

# 2. Where things go ----------------------------------------------------------------------------------------------
Step 2 "Choosing folders"
$envFile = Join-Path $Root ".env"
if (Test-Path -LiteralPath $envFile) {
  $line = Select-String -LiteralPath $envFile -Pattern '^STUDIO_DATA=(.*)$' | Select-Object -First 1
  if ($line -and -not $Data) { $Data = $line.Matches[0].Groups[1].Value.Trim('"') }
}
if (-not $Data) {
  Say "      Where should the studio keep what it makes (reels, renders, settings)? It can grow to many GB."
  $Data = Ask "Data folder" (Join-Path $env:USERPROFILE "Lazycow Studio")
}
if (-not $Footage -and -not (Test-Path -LiteralPath $envFile)) {
  Say "      Where are your photos and videos? The studio only reads them; it never moves or changes them."
  $defaultFootage = Join-Path $env:USERPROFILE "Videos"
  if (-not (Test-Path $defaultFootage)) { $defaultFootage = Join-Path $Data "footage" }
  $Footage = Ask "Footage folder" $defaultFootage
}
$drive = [IO.Path]::GetPathRoot($Data)
if ($drive -and -not (Test-Path -LiteralPath $drive)) { Fail ("The drive " + $drive + " is not connected. Your videos are kept there.") "Connect the drive, then double-click Start Lazycow again." }
New-Item -ItemType Directory -Force -Path $Data | Out-Null
# Python and the videos go to this drive, which may be another one than the one checked above.
function Left($path) { try { return (New-Object IO.DriveInfo ([IO.Path]::GetPathRoot([IO.Path]::GetFullPath($path)))).AvailableFreeSpace / 1GB } catch { return 99 } }
if ((Left $Data) -lt 4) { Fail "There is too little free space." "Free some space, then press Try again. It needs 9 GB." }
# Why a step that downloads stopped: a full disk says so itself only deep in the log.
function Why { if ((Left $Data) -lt 1.5 -or (Left $LC) -lt 1.5) { return "Free some space, then press Try again. It needs 9 GB." } else { return "Check the internet connection and try again. The setup carries on from where it stopped." } }
Ok ("data: " + $Data)
if ($Footage) { Ok ("footage: " + $Footage) }

# 3. Node ---------------------------------------------------------------------------------------------------------
Step 3 ("Node " + $V.node.version + " (runs the studio)")
$nodeDir = Join-Path $LC "node"
$nodeExe = Join-Path $nodeDir "node.exe"
$nodeOk = (Test-Path $nodeExe) -and ((& $nodeExe --version) -eq ("v" + $V.node.version))
if (-not $nodeOk) {
  $zip = Fetch $V.node."win-x64".url $V.node."win-x64".sha256 ("node-v" + $V.node.version + "-win-x64.zip")
  $tmp = Join-Path $LC "unpack-node"
  if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
  Expand-Archive -Path $zip -DestinationPath $tmp -Force
  if (Test-Path $nodeDir) { Remove-Item $nodeDir -Recurse -Force }
  Move-Item (Join-Path $tmp $V.node."win-x64".dir) $nodeDir
  Remove-Item $tmp -Recurse -Force
}
Ok ("node " + (& $nodeExe --version))
$env:PATH = $nodeDir + ";" + $env:PATH   # this window only

# 4. uv and Python ------------------------------------------------------------------------------------------------
Step 4 ("Python " + $V.python + " (the studio's engine), installed by uv " + $V.uv.version)
$uvDir = Join-Path $LC "uv"
$uvExe = Join-Path $uvDir "uv.exe"
$uvOk = $false
try { $uvOk = (Test-Path $uvExe) -and ((& $uvExe --version) -match [regex]::Escape($V.uv.version)) } catch { }   # a broken one is fetched again
if (-not $uvOk) {
  $zip = Fetch $V.uv."win-x64".url $V.uv."win-x64".sha256 ("uv-" + $V.uv.version + "-windows.zip")
  $tmp = Join-Path $LC "unpack-uv"   # moved into place when it is whole: a half unpacked uv.exe would fail on every next try
  if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
  Expand-Archive -Path $zip -DestinationPath $tmp -Force
  if (Test-Path $uvDir) { Remove-Item $uvDir -Recurse -Force }
  Move-Item $tmp $uvDir
}
$env:UV_PYTHON_INSTALL_DIR = Join-Path $LC "python"
$env:UV_CACHE_DIR = Join-Path $LC "uv-cache"
$env:UV_NO_MODIFY_PATH = "1"
$venv = Join-Path $Data "venv"
$py = Join-Path $venv "Scripts\python.exe"
if (-not (Test-Path -LiteralPath $py)) {
  [void](Run $uvExe @("python", "install", $V.python))
  [void](Run $uvExe @("venv", $venv, "--python", $V.python))
  if (-not (Test-Path -LiteralPath $py)) { Fail "Could not make the Python environment." "Look at the end of the log file, or ask on GitHub with it." }
}
Say "      installing the studio's Python packages (the search model alone is ~300 MB) ..." "Gray"
if ((Run $uvExe @("pip", "sync", "--python", $py, "--torch-backend", "cpu", "--require-hashes", (Join-Path $Root "py\requirements-win.lock"))) -ne 0) { Fail "The Python packages did not install." (Why) }
Ok ("python " + ((& $py --version) -replace "Python ", "") + ", packages checked against their hashes")

# 5. ffmpeg -------------------------------------------------------------------------------------------------------
Step 5 "ffmpeg (cuts and encodes the video)"
$bin = Join-Path $Data "bin"
New-Item -ItemType Directory -Force -Path $bin | Out-Null
$ff = Join-Path $bin "ffmpeg.exe"
if (Test-Path -LiteralPath $ff) { Ok "ffmpeg already in $bin" }
else {
  Say "      ffmpeg is free software under the GPL (this build includes the x264 encoder)."
  Say ("      Download the official-style build " + $V.ffmpeg.version + " from gyan.dev's GitHub (about 100 MB)?")
  $a = Ask "Download ffmpeg? (Y/n)" "Y"
  if ($a -match '^[Nn]') {
    Say "      Skipped. Put ffmpeg.exe and ffprobe.exe in $bin before making reels." "Cyan"
  } else {
    $zip = Fetch $V.ffmpeg."win-x64".url $V.ffmpeg."win-x64".sha256 ("ffmpeg-" + $V.ffmpeg.version + "-essentials.zip")
    $tmp = Join-Path $LC "unpack-ffmpeg"
    if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
    Expand-Archive -Path $zip -DestinationPath $tmp -Force
    $src = Join-Path $tmp $V.ffmpeg."win-x64".dir
    [IO.File]::Copy((Join-Path $src "bin\ffprobe.exe"), (Join-Path $bin "ffprobe.exe"), $true)
    [IO.File]::Copy((Join-Path $src "bin\ffmpeg.exe"), "$ff.new", $true)
    Move-Item -LiteralPath "$ff.new" -Destination $ff -Force   # last, and whole: its name says that this step is done
    if (Test-Path (Join-Path $src "LICENSE")) { [IO.File]::Copy((Join-Path $src "LICENSE"), (Join-Path $bin "ffmpeg-LICENSE.txt"), $true) }
    Set-Content -LiteralPath (Join-Path $bin "ffmpeg-SOURCE.txt") -Value ("ffmpeg " + $V.ffmpeg.version + ". " + $V.ffmpeg.licence)
    Remove-Item $tmp -Recurse -Force
    Ok ("ffmpeg " + $V.ffmpeg.version + " in " + $bin)
  }
}

# 6. The studio's own packages ------------------------------------------------------------------------------------
Step 6 "The studio's packages (npm)"
Push-Location -LiteralPath $Root
try {
  if ((Run (Join-Path $nodeDir "npm.cmd") @("ci", "--omit=dev", "--no-audit", "--no-fund", "--loglevel=error")) -ne 0) { Fail "npm could not install the studio's packages." (Why) }
  Ok "packages installed"

  # 7. The studio's own setup: .env, folders, the picture-quality model (the music comes later) --------------------------
  Step 7 "Settings and the picture-quality model"
  $setupArgs = @("scripts\setup.mjs", "--data", $Data, "--music-later")
  if ($Footage) { $setupArgs += @("--footage", $Footage) }
  $env:STUDIO_PY = $py
  $env:STUDIO_TOOLS = $bin
  [void](Run $nodeExe $setupArgs -Show)
} finally { Pop-Location }

# 8. Shortcuts ----------------------------------------------------------------------------------------------------
Step 8 "Shortcuts"
if ($NoShortcuts) { Ok "skipped (-NoShortcuts)" } else {
# A shortcut is a comfort: a setup that came this far never ends because of one (shortcuts.ps1 says why it could).
$c = Run (Join-Path $PSHOME "powershell.exe") @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", (Join-Path $PSScriptRoot "shortcuts.ps1"), "-Node", $nodeExe, "-Root", $Root)
if ($c -eq 0) { Ok "Lazycow Studio on your desktop and in the Start menu" } else { Say ("      No shortcut could be made. Next time, double-click Start Lazycow in " + $Root) }
}
# UTF-8 without a BOM: Set-Content's own encoding wrote "?" for a folder name with Japanese in it.
[IO.File]::WriteAllText((Join-Path $LC "installed.json"), (@{ root = $Root; version = (Get-Content -LiteralPath (Join-Path $Root "package.json") -Raw | ConvertFrom-Json).version; data = $Data; node = $V.node.version; uv = $V.uv.version; at = (Get-Date -Format s) } | ConvertTo-Json), (New-Object System.Text.UTF8Encoding $false))

Say ""
Bar $Steps
Say "  +------------------------------------------------------------------+" "Green"
Say "  |   SETUP COMPLETE.                                                |" "Green"
Say "  |   No serial number. No CD key. No crack. It is free. Really.     |" "Green"
Say "  |   Next time: double-click Lazycow Studio on your desktop.        |" "Green"
Say "  +------------------------------------------------------------------+" "Green"
Say ""
Say "   Opening the studio... Lazy Kenji will show you around."
Tell @{ done = $true }
if (-not $NoOpen) { & $nodeExe (Join-Path $Root "scripts\app.mjs"); Start-Sleep -Seconds 3 }
