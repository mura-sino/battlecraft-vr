@echo off
rem Quest standalone via USB: Quest browser opens http://localhost:8080 (no internet publishing)
cd /d "%~dp0"
set ADB=adb
if exist "%~dp0platform-tools\adb.exe" set ADB="%~dp0platform-tools\adb.exe"
%ADB% devices
%ADB% reverse tcp:8080 tcp:8080
if errorlevel 1 (
  echo.
  echo Quest not found. Check: USB cable, developer mode, "Allow USB debugging" in the headset.
  pause
  exit /b
)
echo.
echo OK. In the Quest browser, open  http://localhost:8080
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1"
