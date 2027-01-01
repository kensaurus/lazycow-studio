<#
  Lazycow Studio Setup as a window (what "Start Lazycow.cmd" opens the first time).

  One button, a picture and a bar. The work itself is windows.ps1, run out of sight with -Status: it takes every suggestion and
  writes what it is doing to a small file, one JSON line each, which this window reads. Closing the window stops the setup; opened again, it carries on.
  Nothing extra is downloaded for this window: Windows draws it (WPF, part of every Windows 10 and 11).

  If Windows cannot draw it, the text setup (windows.ps1) opens instead, as before.
  Plain ASCII only. The Japanese is in ja.json, under "window".
  -Shot <folder> draws every state to a picture and ends: for looking at it, and for test/setup-window.test.mjs.
#>
param([switch]$Update, [string]$Shot = "")

$ErrorActionPreference = "Stop"
# Started from PowerShell 7 through another program (npx), its modules come first, and Get-FileHash and Add-Type are "not recognized" here.
$env:PSModulePath = (Join-Path $PSHOME "Modules") + ";" + $env:PSModulePath
$Root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..\..")).Path
$LC = Join-Path $env:LOCALAPPDATA "Lazycow"
$Log = Join-Path $LC "setup.log"
$Status = Join-Path $LC "setup-status.jsonl"
$PowerShell = Join-Path $PSHOME "powershell.exe"
$Engine = Join-Path $PSScriptRoot "windows.ps1"

try { Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase, System.Windows.Forms } catch {
  # A window of its own: this one is hidden, and the text setup asks questions.
  Start-Process $PowerShell -WindowStyle Normal -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$Engine`""
  exit 1
}
function Note($what) { try { [IO.File]::AppendAllText($Log, "  !!  setup window: $what`r`n", (New-Object System.Text.UTF8Encoding $false)) } catch { } }
# Nobody sees this script's console. What goes wrong before there is a window gets a small one.
trap {
  Note "$_ $($_.ScriptStackTrace)"
  if ($Shot) { Write-Output "$_"; exit 1 }
  [void][System.Windows.Forms.MessageBox]::Show("Lazycow could not open its setup.`n`n$_`n`nMove the folder to a place with a simple name, such as Documents, and open Start Lazycow again.", "Lazycow Studio")
  exit 1
}
New-Item -ItemType Directory -Force -Path $LC | Out-Null
# One setup at a time: opened twice, the first window comes to the front.
if (-not $Shot) {
  $First = $false
  $Only = New-Object System.Threading.Mutex($true, "Local\LazycowSetup", [ref]$First)
  if (-not $First) {
    try {
      $u = Add-Type -Name Front -Namespace Lazycow -PassThru -MemberDefinition '[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool ShowWindowAsync(System.IntPtr h, int n); [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool SetForegroundWindow(System.IntPtr h);'
      foreach ($p in Get-Process powershell | Where-Object { $_.MainWindowTitle -eq "Lazycow Studio" }) { [void]$u::ShowWindowAsync($p.MainWindowHandle, 9); [void]$u::SetForegroundWindow($p.MainWindowHandle) }
    } catch { }
    exit 1
  }
}

# --- words ---------------------------------------------------------------------------------------------------------
$Words = @{}; $EngineWords = @()
$lang = if ($env:LAZYCOW_LANG) { $env:LAZYCOW_LANG } else { (Get-UICulture).Name }
if ($lang -like "ja*") {
  try {
    $file = Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot "ja.json") | ConvertFrom-Json
    foreach ($l in $file.window) { $Words[$l[0]] = $l[1] }
    $EngineWords = @($file.lines | ForEach-Object { [pscustomobject]@{ re = "^" + ([regex]::Replace([regex]::Escape($_[0]), "\\\{\d}", "(.+?)")) + "$"; ja = $_[1] } })
  } catch { }
}
function W([string]$text) { if ($Words.ContainsKey($text)) { return $Words[$text] } else { return $text } }
# A line that windows.ps1 wrote, in the person's language.
function E([string]$text) {
  if ($Words.ContainsKey($text)) { return $Words[$text] }
  foreach ($l in $EngineWords) {
    $m = [regex]::Match($text, $l.re)
    if ($m.Success) { $out = $l.ja; for ($k = 1; $k -lt $m.Groups.Count; $k++) { $out = $out.Replace("{" + ($k - 1) + "}", $m.Groups[$k].Value) }; return $out }
  }
  return $text
}

# What each of the eight steps means to a person, and how much of the bar it takes (measured on a real run).
$Parts = @(
  @{ say = W "Looking at your computer"; from = 0; to = 1 },
  @{ say = W "Making a place for your videos"; from = 1; to = 2 },
  @{ say = W "Bringing the cow in"; from = 2; to = 7 },
  @{ say = W "Teaching her to see what is in a video. This is the long part."; from = 7; to = 78 },
  @{ say = W "Giving her scissors"; from = 78; to = 88 },
  @{ say = W "Hanging up the screen"; from = 88; to = 96 },
  @{ say = W "Putting everything in its place"; from = 96; to = 99 },
  @{ say = W "Putting her on your desktop"; from = 99; to = 100 }
)
# What the person can do with the time. One at a time, every 20 seconds.
$Tips = @(
  (W "You can use your computer as usual. Just leave this window open."),
  (W "Good moment: choose ten videos on your phone that you like."),
  (W "Steam, hands, a door that opens: small things make good videos."),
  (W "Your videos stay on this computer. The cow never changes them."),
  (W "Nothing is ever posted before you say yes.")
)

# --- the window ----------------------------------------------------------------------------------------------------
[xml]$Xaml = @'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation" xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
  Title="Lazycow Studio" Width="760" Height="430" ResizeMode="CanMinimize" WindowStartupLocation="CenterScreen" Background="#FFD23F"
  FontFamily="Segoe UI, Yu Gothic UI, Meiryo" FontSize="16" Foreground="#111111" UseLayoutRounding="True" SnapsToDevicePixels="True">
  <Window.Resources>
    <Style TargetType="Button">
      <Setter Property="Cursor" Value="Hand"/><Setter Property="Foreground" Value="#FFFFFF"/><Setter Property="Background" Value="#111111"/>
      <Setter Property="FontWeight" Value="Bold"/><Setter Property="FontSize" Value="18"/><Setter Property="Padding" Value="30,13"/>
      <Setter Property="Template"><Setter.Value>
        <ControlTemplate TargetType="Button">
          <Border x:Name="b" Background="{TemplateBinding Background}" CornerRadius="3" Padding="{TemplateBinding Padding}" BorderThickness="2" BorderBrush="Transparent">
            <ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/></Border>
          <ControlTemplate.Triggers>
            <Trigger Property="IsMouseOver" Value="True"><Setter TargetName="b" Property="Opacity" Value="0.85"/></Trigger>
            <Trigger Property="IsKeyboardFocused" Value="True"><Setter TargetName="b" Property="BorderBrush" Value="#FFFFFF"/></Trigger>
          </ControlTemplate.Triggers>
        </ControlTemplate></Setter.Value></Setter>
    </Style>
    <Style x:Key="link" TargetType="Button">
      <Setter Property="Cursor" Value="Hand"/><Setter Property="Foreground" Value="#111111"/><Setter Property="FontSize" Value="14"/>
      <Setter Property="Template"><Setter.Value>
        <ControlTemplate TargetType="Button"><Border x:Name="b" Background="Transparent" Padding="0,5" BorderThickness="1" BorderBrush="Transparent">
          <TextBlock Text="{TemplateBinding Content}" TextDecorations="Underline" TextWrapping="Wrap"/></Border>
          <ControlTemplate.Triggers><Trigger Property="IsKeyboardFocused" Value="True"><Setter TargetName="b" Property="BorderBrush" Value="#111111"/></Trigger></ControlTemplate.Triggers>
        </ControlTemplate></Setter.Value></Setter>
    </Style>
  </Window.Resources>
  <Grid>
    <Grid.ColumnDefinitions><ColumnDefinition Width="270"/><ColumnDefinition Width="*"/></Grid.ColumnDefinitions>
    <Image x:Name="Cow" Grid.Column="0" Width="230" Height="230" Margin="24,0,0,0" VerticalAlignment="Center" RenderOptions.BitmapScalingMode="HighQuality"/>
    <Grid Grid.Column="1" Margin="22,20,44,20" VerticalAlignment="Center">
      <StackPanel x:Name="Ask">
        <TextBlock x:Name="AskTitle" FontSize="34" FontWeight="Black" TextWrapping="Wrap"/>
        <TextBlock x:Name="AskText" Margin="0,12,0,24" TextWrapping="Wrap" LineHeight="25"/>
        <Button x:Name="Go" HorizontalAlignment="Left" IsDefault="True"/>
        <TextBlock x:Name="AskSmall" Margin="0,22,0,0" FontSize="14" TextWrapping="Wrap" LineHeight="21"/>
        <Button x:Name="Folder" Style="{StaticResource link}" HorizontalAlignment="Left"/>
      </StackPanel>
      <StackPanel x:Name="Work" Visibility="Collapsed">
        <TextBlock x:Name="Doing" FontSize="24" FontWeight="Bold" TextWrapping="Wrap" MinHeight="66" AutomationProperties.LiveSetting="Polite"/>
        <Border Margin="0,18,0,8" Height="26" BorderThickness="3" BorderBrush="#111111" Background="#FFFFFF" CornerRadius="3">
          <ProgressBar x:Name="Bar" Maximum="100" BorderThickness="0" Background="#FFFFFF" Foreground="#111111"/></Border>
        <TextBlock x:Name="Left" FontSize="14"/>
        <TextBlock x:Name="Tip" Margin="0,30,0,0" TextWrapping="Wrap" LineHeight="25" MinHeight="54"/>
        <Button x:Name="More" Style="{StaticResource link}" HorizontalAlignment="Left"/>
      </StackPanel>
      <StackPanel x:Name="Oops" Visibility="Collapsed">
        <TextBlock x:Name="OopsTitle" FontSize="26" FontWeight="Black" TextWrapping="Wrap"/>
        <TextBlock x:Name="OopsText" Margin="0,10,0,0" TextWrapping="Wrap" LineHeight="25"/>
        <TextBlock x:Name="OopsFix" Margin="0,10,0,22" TextWrapping="Wrap" LineHeight="25" FontWeight="Bold"/>
        <StackPanel Orientation="Horizontal"><Button x:Name="Again"/><Button x:Name="Copy" Style="{StaticResource link}" Margin="22,8,0,0"/></StackPanel>
      </StackPanel>
      <StackPanel x:Name="Ready" Visibility="Collapsed">
        <TextBlock x:Name="ReadyTitle" FontSize="34" FontWeight="Black" TextWrapping="Wrap"/>
        <TextBlock x:Name="ReadyText" Margin="0,12,0,24" TextWrapping="Wrap" LineHeight="25"/>
        <Button x:Name="Open" HorizontalAlignment="Left"/>
      </StackPanel>
    </Grid>
  </Grid>
</Window>
'@
$Win = [Windows.Markup.XamlReader]::Load((New-Object System.Xml.XmlNodeReader $Xaml))
$U = @{}
foreach ($n in $Xaml.SelectNodes("//*[@*[local-name()='Name']]")) { $name = $n.GetAttribute("Name", "http://schemas.microsoft.com/winfx/2006/xaml"); if ($name -and $name -ne "b") { $U[$name] = $Win.FindName($name) } }

function Picture([string]$name) {
  $b = New-Object System.Windows.Media.Imaging.BitmapImage
  $b.BeginInit(); $b.CacheOption = "OnLoad"; $b.UriSource = New-Object Uri (Join-Path $Root "server\brand\$name.png"); $b.EndInit()
  return $b
}
$Pics = @{}
foreach ($p in "kenji-wave", "kenji-work", "kenji-worried", "kenji-thumbs") { $Pics[$p] = Picture $p }
$Win.Icon = [System.Windows.Media.Imaging.BitmapFrame]::Create((New-Object Uri (Join-Path $Root "server\brand\favicon.ico")))

# Where the videos go: what an earlier setup wrote into .env (the engine reads it itself), then what was chosen here before, then
# the folder of a Lazycow that was set up from another place (a new version unpacked beside the old one), then the suggestion.
$Choice = Join-Path $LC "setup-folder.txt"
$EnvFile = Join-Path $Root ".env"
$Known = (Test-Path -LiteralPath $EnvFile) -and [bool](Select-String -LiteralPath $EnvFile -Pattern '^STUDIO_DATA=.+')
$Folder = Join-Path $env:USERPROFILE "Lazycow Studio"
$Before = @()
try { $Before += ([IO.File]::ReadAllText($Choice)).Trim() } catch { }
try { $Before += [string]([IO.File]::ReadAllText((Join-Path $LC "installed.json")) | ConvertFrom-Json).data } catch { }
foreach ($was in $Before) { try { if ($was -and (Test-Path -LiteralPath ([IO.Path]::GetPathRoot($was)))) { $Folder = $was; break } } catch { } }
$S = @{ data = $Folder; proc = $null; part = 1; seen = 0; began = (Get-Date); partBegan = (Get-Date); fail = $null; done = $false; pct = 0.0 }

function Show([string]$what) {
  foreach ($n in "Ask", "Work", "Oops", "Ready") { $U[$n].Visibility = $(if ($n -eq $what) { "Visible" } else { "Collapsed" }) }
  $U.Cow.Source = $Pics[@{ Ask = "kenji-wave"; Work = "kenji-work"; Oops = "kenji-worried"; Ready = "kenji-thumbs" }[$what]]
}
function FolderLine { $U.Folder.Content = (W "New videos are kept in {0}. Change") -replace "\{0\}", ($S.data -replace "\$", '$$') }

if ($Update) {
  $U.AskTitle.Text = W "There is a new Lazycow."
  $U.AskText.Text = W "She needs a few minutes to put on the new parts. Your videos and settings stay as they are."
  $U.Go.Content = W "Update"
} else {
  $U.AskTitle.Text = W "Let's set up Lazycow."
  $U.AskText.Text = W "Press once. It takes 10 to 30 minutes, only this first time, and asks nothing."
  $U.Go.Content = W "Set it up"
}
# Japanese has no Black weight in Yu Gothic UI: asked for one, Windows draws the thin letters.
if ($Words.Count) { foreach ($t in $U.AskTitle, $U.OopsTitle, $U.ReadyTitle) { $t.FontFamily = "Yu Gothic UI, Meiryo"; $t.FontWeight = "Bold" } }
if ($Update -or $Known) { $U.Folder.Visibility = "Collapsed" }
$U.AskSmall.Text = if ($Update) { W "It downloads only the new parts." } else { W "It downloads about 1.3 GB, free. No account and no password." }
$U.More.Content = W "What is it doing right now?"
$U.Again.Content = W "Try again"
$U.Copy.Content = W "Copy the report, to ask for help"
$U.ReadyTitle.Text = W "Done. The cow is in."
$U.ReadyText.Text = W "Lazycow is opening. Next time, press the cow on your desktop twice."
$U.Open.Content = W "Open Lazycow"
FolderLine

# --- how far -------------------------------------------------------------------------------------------------------
# The long part is a download by uv, which says nothing until it ends. Its folder grows, so that is what we measure, away from the
# window's own thread. 1,340 MB is the size on a real run (1 Jan 2027); the bar waits below the end of the part when it is more.
$Meter = [hashtable]::Synchronized(@{ mb = 0; stop = $false })
$MeterPs = [powershell]::Create()
[void]$MeterPs.AddScript({
  param($Meter, $dir)
  while (-not $Meter.stop) {
    $sum = 0L
    try { foreach ($f in (New-Object IO.DirectoryInfo $dir).EnumerateFiles("*", "AllDirectories")) { $sum += $f.Length } } catch { }
    if ($sum -gt 0) { $Meter.mb = [int]($sum / 1MB) }
    Start-Sleep -Seconds 4
  }
}).AddArgument($Meter).AddArgument((Join-Path $LC "uv-cache"))
$CacheMb = 1340

function Ease([double]$from, [double]$to, [double]$share) { return $from + ($to - $from) * [Math]::Min(0.98, [Math]::Max(0.0, $share)) }
function Draw {
  $p = $Parts[$S.part - 1]
  $secs = ((Get-Date) - $S.partBegan).TotalSeconds
  $share = 1 - [Math]::Exp(-$secs / 45)
  if ($S.part -eq 4) { $share = [Math]::Max($Meter.mb / $CacheMb, [Math]::Min(0.05, $secs / 600)) }
  $S.pct = [Math]::Max($S.pct, (Ease $p.from $p.to $share))
  $U.Bar.Value = $S.pct
  $U.Doing.Text = $p.say
  $min = [int][Math]::Floor(((Get-Date) - $S.began).TotalMinutes)
  $U.Left.Text = if ($min -lt 1) { "{0}%" -f [int]$S.pct } else { ("{0}%  " -f [int]$S.pct) + ((W "{0} min so far") -replace "\{0\}", $min) }
  $U.Tip.Text = $Tips[[int][Math]::Floor(((Get-Date) - $S.began).TotalSeconds / 20) % $Tips.Count]
}

# New lines of the status file. The writer may be in the middle of one: only whole lines count.
function ReadStatus {
  if (-not (Test-Path $Status)) { return }
  $fs = New-Object IO.FileStream($Status, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
  try { $text = (New-Object IO.StreamReader($fs, [Text.Encoding]::UTF8)).ReadToEnd() } finally { $fs.Dispose() }
  $lines = @($text.Substring(0, $text.LastIndexOf("`n") + 1) -split "`r?`n" | Where-Object { $_.Trim() })
  for (; $S.seen -lt $lines.Count; $S.seen++) {
    try { $e = $lines[$S.seen] | ConvertFrom-Json } catch { continue }
    if ($e.step) { $S.part = [int]$e.step; $S.partBegan = Get-Date }
    if ($e.fail) { $S.fail = $e }
    if ($e.done) { $S.done = $true }
  }
}

# --- start, stop, end ----------------------------------------------------------------------------------------------
$Awake = $null
function KeepAwake([bool]$on) {  # a laptop that falls asleep stops the download
  try {
    if (-not $script:Awake) { $script:Awake = Add-Type -Name Power -Namespace Lazycow -PassThru -MemberDefinition '[System.Runtime.InteropServices.DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);' }
    [void]$script:Awake::SetThreadExecutionState($(if ($on) { [uint32]2147483649 } else { [uint32]2147483648 }))
  } catch { }
}
function Start-Setup {
  if ($S.proc -and -not $S.proc.HasExited) { return }  # two presses, one setup
  $U.Go.IsEnabled = $false; $U.Again.IsEnabled = $false
  # A window that crashed leaves its worker behind, and two of them would get in each other's way. Only one window is open (above).
  try {
    Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.CommandLine -like "*windows.ps1*" -and $_.CommandLine.Contains($Status) } |
      ForEach-Object { & taskkill.exe /PID $_.ProcessId /T /F 2>&1 | Out-Null }
  } catch { }
  if (Test-Path $Status) { Remove-Item $Status -Force }
  $S.part = 1; $S.seen = 0; $S.fail = $null; $S.done = $false; $S.pct = 0.0; $S.began = Get-Date; $S.partBegan = Get-Date
  $a = "-NoProfile -ExecutionPolicy Bypass -File `"$Engine`" -Status `"$Status`" -NoOpen"
  if ($env:LAZYCOW_TEST) { $a += " -NoShortcuts" }  # a test run leaves the desktop alone
  if (-not $Update -and -not $Known) { $a += " -Data `"$($S.data)`"" }
  $i = New-Object System.Diagnostics.ProcessStartInfo $PowerShell, $a
  $i.UseShellExecute = $false; $i.CreateNoWindow = $true
  $S.proc = [System.Diagnostics.Process]::Start($i)
  KeepAwake $true
  Show "Work"; Draw; $Timer.Start()
}
function Stop-Setup { if ($S.proc -and -not $S.proc.HasExited) { & taskkill.exe /PID $S.proc.Id /T /F 2>&1 | Out-Null } }
function Fail-Setup($e) {
  $Timer.Stop(); KeepAwake $false; $U.Again.IsEnabled = $true
  $U.OopsTitle.Text = if ($e.pc) { W "This computer cannot run Lazycow yet." } else { W "It stopped. Nothing is broken." }
  $U.OopsText.Text = E ([string]$e.fail)
  $fix = [string]$e.fix
  $U.OopsFix.Text = if ($fix) { (E $fix) } else { W "Press Try again. It carries on where it stopped." }
  Show "Oops"
}
function Open-Studio {
  $node = Join-Path $LC "node\node.exe"
  $i = New-Object System.Diagnostics.ProcessStartInfo $node, ('"' + (Join-Path $Root "scripts\app.mjs") + '"')
  $i.UseShellExecute = $false; $i.CreateNoWindow = $true; $i.WorkingDirectory = $Root
  $S.proc = $null
  $S.app = [System.Diagnostics.Process]::Start($i)
}

$Timer = New-Object System.Windows.Threading.DispatcherTimer
$Timer.Interval = [TimeSpan]::FromMilliseconds(700)
$Timer.Add_Tick({
  ReadStatus
  if ($S.done) {
    $Timer.Stop(); KeepAwake $false; $U.Bar.Value = 100
    Show "Ready"; Open-Studio; $Closer.Start(); return
  }
  if ($S.proc.HasExited) {
    ReadStatus
    if ($S.done) { return }
    $e = if ($S.fail) { $S.fail } else { [pscustomobject]@{ fail = (W "The setup ended before it was finished."); fix = "" } }
    Fail-Setup $e; return
  }
  Draw
})
# The studio's own window opens on top. This one leaves when app.mjs has done its work.
$Closer = New-Object System.Windows.Threading.DispatcherTimer
$Closer.Interval = [TimeSpan]::FromSeconds(3)
$Closer.Add_Tick({ if ($S.app -and $S.app.HasExited) { $Closer.Stop(); if ($S.app.ExitCode -eq 0) { $Win.Close() } } })

# A slip in one of these handlers must not take the window away while the setup runs.
$Win.Dispatcher.Add_UnhandledException({
  $_.Handled = $true; Note "$($_.Exception)"
  if (-not ($S.proc -and -not $S.proc.HasExited)) { Fail-Setup ([pscustomobject]@{ fail = "Something unexpected happened."; fix = "" }) }
})
$U.Go.Add_Click({ Start-Setup })
$U.Again.Add_Click({ Start-Setup })
$U.Open.Add_Click({ Open-Studio; $Closer.Start() })
$U.More.Add_Click({ if (Test-Path $Log) { Start-Process notepad.exe -ArgumentList "`"$Log`"" } })
$U.Copy.Add_Click({
  try {
  $tail = if (Test-Path $Log) { (Get-Content $Log -Tail 80 -Encoding UTF8) -join "`r`n" } else { "no log" }
  # The report goes to somebody else: the person's own name, in the path of their folder, does not.
  [System.Windows.Clipboard]::SetText($tail.Replace($env:USERPROFILE, "%USERPROFILE%").Replace($env:USERNAME, "%USERNAME%"))
  $U.Copy.Content = W "Copied. Paste it to whoever helps you."
  } catch { if (Test-Path $Log) { Start-Process notepad.exe -ArgumentList "`"$Log`"" } }  # another program holds the clipboard
})
$U.Folder.Add_Click({
  $d = New-Object System.Windows.Forms.FolderBrowserDialog
  $d.Description = W "Where should Lazycow keep the videos it makes?"
  if ($d.ShowDialog() -eq "OK") { $S.data = if ((Split-Path $d.SelectedPath -Leaf) -eq "Lazycow Studio") { $d.SelectedPath } else { Join-Path $d.SelectedPath "Lazycow Studio" }; FolderLine; [IO.File]::WriteAllText($Choice, $S.data) }
})
$Win.Add_Closing({
  if ($S.proc -and -not $S.proc.HasExited -and -not $S.done) {
    $r = [System.Windows.MessageBox]::Show($Win, (W "Stop the setup? Next time it carries on where it stopped."), "Lazycow Studio", "YesNo", "Question", "No")
    if ($r -ne "Yes") { $_.Cancel = $true; return }
    Stop-Setup
  }
  $Meter.stop = $true; KeepAwake $false
})

# --- pictures of every state, for looking at ------------------------------------------------------------------------
function Save-Picture([string]$name) {
  $c = $Win.Content
  $size = New-Object System.Windows.Size 744, 391
  $c.Measure($size); $c.Arrange((New-Object System.Windows.Rect $size)); $c.UpdateLayout()
  $r = New-Object System.Windows.Media.Imaging.RenderTargetBitmap 744, 391, 96, 96, ([System.Windows.Media.PixelFormats]::Pbgra32)
  $v = New-Object System.Windows.Media.DrawingVisual; $d = $v.RenderOpen()
  $d.DrawRectangle($Win.Background, $null, (New-Object System.Windows.Rect $size)); $d.Close()
  $r.Render($v); $r.Render($c)
  $enc = New-Object System.Windows.Media.Imaging.PngBitmapEncoder
  $enc.Frames.Add([System.Windows.Media.Imaging.BitmapFrame]::Create($r))
  $f = [IO.File]::Create((Join-Path $Shot "$name.png")); try { $enc.Save($f) } finally { $f.Dispose() }
}
if ($Shot) {
  New-Item -ItemType Directory -Force -Path $Shot | Out-Null
  $Shot = (Resolve-Path $Shot).Path
  $S.data = "C:\Users\you\Lazycow Studio"; FolderLine  # the pictures go into the how-to film: nobody's own name
  Show "Ask"; Save-Picture "ask"
  $S.part = 4; $Meter.mb = 480; $S.began = (Get-Date).AddMinutes(-6).AddSeconds(-25); Show "Work"; Draw; Save-Picture "work"
  Fail-Setup ([pscustomobject]@{ fail = "Could not download node-v26.zip."; fix = "Check the internet connection, then press Try again. It carries on where it stopped." }); Save-Picture "oops"
  Show "Ready"; Save-Picture "ready"
  Write-Output "ok"
  exit 0
}

Show "Ask"
[void]$MeterPs.BeginInvoke()
$Win.Add_ContentRendered({ [void]$Win.Activate() })
[void]$Win.ShowDialog()
if ($S.done) { exit 0 } else { exit 1 }
