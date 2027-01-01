# FILE: py/studio/win/say.ps1
# PURPOSE: The voices Windows has built in: list them, or read lines aloud into WAV files. Nothing is downloaded or sent.
# USAGE: powershell -NoProfile -ExecutionPolicy Bypass -File say.ps1 <out.json> [<lines.txt> <voice id> <speed 0.5-2>]
#        lines.txt: a WAV path, a tab, the words, one a line (UTF-8). Without it, out.json gets [{id, name, lang, gender}].
param([string]$Out, [string]$Lines = '', [string]$Voice = '', [double]$Speed = 1.0)
$ErrorActionPreference = 'Stop'
# Started from PowerShell 7 through another program (npx), its modules come first, and Get-FileHash and Add-Type are "not recognized" here.
$env:PSModulePath = (Join-Path $PSHOME "Modules") + ";" + $env:PSModulePath
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]
$enc = New-Object Text.UTF8Encoding $false
$voices = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices
if (-not $Lines) {
  $list = @($voices | ForEach-Object { @{ id = $_.Id; name = ($_.DisplayName -replace '^Microsoft ', ''); lang = $_.Language; gender = "$($_.Gender)" } })
  [IO.File]::WriteAllText($Out, (ConvertTo-Json -InputObject $list -Compress), $enc); exit 0
}
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
function Wait-Op($op, [type]$type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(); $t.Result }
$s = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
$pick = $voices | Where-Object { $_.Id -eq $Voice } | Select-Object -First 1
if ($pick) { $s.Voice = $pick }
$s.Options.SpeakingRate = $Speed
$made = @()
foreach ($row in [IO.File]::ReadAllLines($Lines, [Text.Encoding]::UTF8)) {
  $path, $text = $row -split "`t", 2
  if (-not $text) { continue }
  $stream = Wait-Op ($s.SynthesizeTextToStreamAsync($text)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
  $net = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($stream)
  $file = [IO.File]::Create($path); $net.CopyTo($file); $file.Close(); $stream.Dispose()
  $made += $path
}
[IO.File]::WriteAllText($Out, (ConvertTo-Json -InputObject @($made) -Compress), $enc)
