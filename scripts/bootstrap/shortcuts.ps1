<#
  The Desktop and Start menu shortcuts of Lazycow Studio. windows.ps1 runs it at its end, and scripts/app.mjs when the folder was moved.
  Exit code 0 when both are there, 1 when not. Never a reason to stop a setup.

  WScript.Shell, the usual way, cannot take a path with letters outside the PC's code page (Thai or Japanese on an English Windows,
  Vietnamese names): "Value does not fall within the expected range". The setup then ended there, after the whole download, every time
  (1 Jan 2027). So that case is written in a plain path first and copied into place. Plain ASCII, Windows PowerShell 5.1.
#>
param([string]$Node, [string]$Root, [string[]]$Places = @([Environment]::GetFolderPath("Desktop"), (Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs")))
$ErrorActionPreference = "Stop"
$env:PSModulePath = (Join-Path $PSHOME "Modules") + ";" + $env:PSModulePath
$app = '"' + (Join-Path $Root "scripts\app.mjs") + '"'
$icon = Join-Path $Root "server\brand\favicon.ico"
$about = "Lazycow Studio: your footage, made into short videos"
$made = 0
foreach ($place in $Places) {
  if (-not $place) { continue }
  $to = Join-Path $place "Lazycow Studio.lnk"
  try {
    New-Item -ItemType Directory -Force -Path $place | Out-Null
    try {
      $lnk = (New-Object -ComObject WScript.Shell).CreateShortcut($to)
      $lnk.TargetPath = $Node; $lnk.Arguments = $app; $lnk.WorkingDirectory = $Root; $lnk.IconLocation = $icon; $lnk.WindowStyle = 7; $lnk.Description = $about
      $lnk.Save()
      # It can also save quietly with "?" in the path: read it back.
      $back = (New-Object -ComObject WScript.Shell).CreateShortcut($to)
      if ($back.TargetPath -ne $Node -or $back.Arguments -ne $app) { throw "the path was not kept" }
    } catch {
      $dir = Join-Path $env:ProgramData ("lazycow-" + $PID)   # its letters are plain on every Windows
      New-Item -ItemType Directory -Force -Path $dir | Out-Null
      try {
        $blank = Join-Path $dir "Lazycow Studio.lnk"
        $b = (New-Object -ComObject WScript.Shell).CreateShortcut($blank); $b.TargetPath = Join-Path $env:SystemRoot "explorer.exe"; $b.Save()
        $l = (New-Object -ComObject Shell.Application).NameSpace($dir).ParseName("Lazycow Studio.lnk").GetLink
        $l.Path = $Node; $l.Arguments = $app; $l.WorkingDirectory = $Root; $l.ShowCommand = 7; $l.Description = $about; $l.SetIconLocation($icon, 0)
        $l.Save()
        Copy-Item -LiteralPath $blank -Destination $to -Force
      } finally { Remove-Item -LiteralPath $dir -Recurse -Force -ErrorAction SilentlyContinue }
    }
    $made++
  } catch { Write-Output ("no shortcut in " + $place + ": " + $_.Exception.Message) }
}
if ($made -eq @($Places | Where-Object { $_ }).Count) { exit 0 } else { exit 1 }
