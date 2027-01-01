# FILE: py/studio/win/ocr.ps1
# PURPOSE: Read the words in pictures with the reader Windows has built in. Nothing is downloaded and nothing leaves the PC.
# USAGE: powershell -NoProfile -ExecutionPolicy Bypass -File ocr.ps1 <list.txt> <out.json>
#        list.txt: a language tag, a tab, a picture's path, one a line (UTF-8). out.json: [{path, lines: [{text, x, y, w, h}]}].
# NOTES: Needs Windows PowerShell 5.1 (powershell.exe): PowerShell 7 cannot load these Windows types.
param([string]$List, [string]$Out)
$ErrorActionPreference = 'Stop'
# Started from PowerShell 7 through another program (npx), its modules come first, and Get-FileHash and Add-Type are "not recognized" here.
$env:PSModulePath = (Join-Path $PSHOME "Modules") + ";" + $env:PSModulePath
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Storage.StorageFile, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Foundation, ContentType = WindowsRuntime]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
function Wait-Op($op, [type]$type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(); $t.Result }
$all = New-Object System.Collections.ArrayList
foreach ($row in [IO.File]::ReadAllLines($List, [Text.Encoding]::UTF8)) {
  $tag, $path = $row -split "`t", 2
  if (-not $path) { continue }
  $lines = New-Object System.Collections.ArrayList
  try {
    $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage((New-Object Windows.Globalization.Language $tag))
    if ($engine) {
      $file = Wait-Op ([Windows.Storage.StorageFile]::GetFileFromPathAsync($path)) ([Windows.Storage.StorageFile])
      $stream = Wait-Op ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
      $dec = Wait-Op ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
      $bmp = Wait-Op ($dec.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
      $res = Wait-Op ($engine.RecognizeAsync($bmp)) ([Windows.Media.Ocr.OcrResult])
      foreach ($l in $res.Lines) {
        $r = $l.Words | ForEach-Object { $_.BoundingRect }
        $x = ($r | Measure-Object X -Minimum).Minimum; $y = ($r | Measure-Object Y -Minimum).Minimum
        $x2 = ($r | ForEach-Object { $_.X + $_.Width } | Measure-Object -Maximum).Maximum; $y2 = ($r | ForEach-Object { $_.Y + $_.Height } | Measure-Object -Maximum).Maximum
        $null = $lines.Add(@{ text = $l.Text; x = $x; y = $y; w = $x2 - $x; h = $y2 - $y })
      }
      $stream.Dispose()
    }
  } catch { $null = $_ }
  $null = $all.Add(@{ path = $path; lines = @($lines) })
}
[IO.File]::WriteAllText($Out, (ConvertTo-Json -InputObject @($all) -Depth 6 -Compress), (New-Object Text.UTF8Encoding $false))
