@echo off
setlocal
title Celebrity Bluff - close this window to stop the show
cd /d "%~dp0"
if not exist "dist\show.html" (
  echo The game files are missing. If you opened this inside the zip, choose Extract All first.
  pause
  exit /b 1
)
set "CHECK=process.exit(Number(process.versions.node.split('.')[0])<22?1:0)"
set "NODE=%~dp0node\node.exe"
if not exist "%NODE%" set "NODE=node"
"%NODE%" -e "%CHECK%" >nul 2>nul
if errorlevel 1 (
  call "launch\get-node.cmd"
  set "NODE=%~dp0node\node.exe"
)
"%NODE%" -e "%CHECK%" >nul 2>nul
if errorlevel 1 (
  echo Node.js could not be installed. Connect this computer to the internet and double-click this file again.
  echo You can also install it yourself from https://nodejs.org
  pause
  exit /b 1
)
"%NODE%" "server\update.js"
echo If Windows asks about the firewall, choose Allow. Without it the phone cannot connect.
echo Keep this window open during the show. Close it to stop the show.
echo.
"%NODE%" "server\show.js"
if errorlevel 1 pause
