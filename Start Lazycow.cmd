@echo off
rem Lazycow Studio: double-click me. The first time I open the setup window (scripts\bootstrap\window.ps1);
rem after that I just open the studio. Read README.TXT first. It is 1997 in there.
title Lazycow Studio
cd /d "%~dp0"
if not exist "%~dp0scripts\bootstrap\window.ps1" (
  rem Opened from inside the zip: Windows unpacks only this one file.
  powershell -NoProfile -WindowStyle Hidden -Command "Add-Type -AssemblyName System.Windows.Forms; $t = if ((Get-UICulture).Name -like 'ja*') { '\u5148\u306b\u30d5\u30a9\u30eb\u30c0\u3092\u5c55\u958b\u3057\u3066\u304f\u3060\u3055\u3044\u3002\n\n\u30c0\u30a6\u30f3\u30ed\u30fc\u30c9\u3057\u305f\u30d5\u30a1\u30a4\u30eb\u3092\u53f3\u30af\u30ea\u30c3\u30af\u3057\u3066\u300c\u3059\u3079\u3066\u5c55\u958b\u300d\u3092\u9078\u3073\u3001\u51fa\u3066\u304d\u305f\u65b0\u3057\u3044\u30d5\u30a9\u30eb\u30c0\u306e Start Lazycow \u3092\u958b\u304d\u307e\u3059\u3002' } else { 'Unpack the folder first.\n\nPress the file you downloaded with the right button of the mouse, choose Extract All, and open Start Lazycow in the new folder.' }; [void][Windows.Forms.MessageBox]::Show([regex]::Unescape($t), 'Lazycow Studio')"
  exit /b
)
rem installed.json is the last thing the setup writes: without it, a setup that was stopped carries on.
if exist "%LOCALAPPDATA%\Lazycow\node\node.exe" if exist "%~dp0.env" if exist "%LOCALAPPDATA%\Lazycow\installed.json" (
  "%LOCALAPPDATA%\Lazycow\node\node.exe" "%~dp0scripts\app.mjs"
  exit /b
)
rem A school or company can forbid scripts for the whole computer. The hidden window below would then vanish without a word.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\bootstrap\probe.ps1" >nul 2>&1
if errorlevel 1 (
  powershell -NoProfile -WindowStyle Hidden -Command "Add-Type -AssemblyName System.Windows.Forms; $t = if ((Get-UICulture).Name -like 'ja*') { '\u3053\u306e\u30d1\u30bd\u30b3\u30f3\u3067\u306f\u3001\u7ba1\u7406\u8005\u306e\u8a2d\u5b9a\u3067\u30bb\u30c3\u30c8\u30a2\u30c3\u30d7\u3092\u52d5\u304b\u305b\u307e\u305b\u3093\u3002\u7ba1\u7406\u8005\u306b\u76f8\u8ac7\u3059\u308b\u304b\u3001\u5225\u306e\u30d1\u30bd\u30b3\u30f3\u3092\u304a\u4f7f\u3044\u304f\u3060\u3055\u3044\u3002' } else { 'This computer does not allow the setup to run: its administrator has switched scripts off. Ask them, or use another computer.' }; [void][System.Windows.Forms.MessageBox]::Show([Text.RegularExpressions.Regex]::Unescape($t), 'Lazycow Studio')"
  exit /b
)
start "" /min powershell -NoProfile -STA -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0scripts\bootstrap\window.ps1"
