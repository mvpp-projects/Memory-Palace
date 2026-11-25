@echo off
setlocal
if /I "%~1"=="help" goto help
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-apis.ps1" %*
set "result=%errorlevel%"
if not "%result%"=="0" pause
exit /b %result%
:help
echo Usage: start-apis.bat [-Mode full^|basic] [-Check]
echo See STARTUP.md for first-time setup and configuration.
exit /b 0
