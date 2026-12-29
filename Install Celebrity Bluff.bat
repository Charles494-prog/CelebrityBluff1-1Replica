@echo off
setlocal
title Install Celebrity Bluff
cd /d "%~dp0"
if not exist "dist\show.html" (
  echo The game files are missing. If you opened this inside the zip, choose Extract All first.
  pause
  exit /b 1
)
set "CHECK=process.exit(Number(process.versions.node.split('.')[0])<22?1:0)"
set "NODE=%~dp0node\node.exe"
"%NODE%" -e "%CHECK%" >nul 2>nul && goto ready
echo Step 1 of 3: Node.js
call "launch\get-node.cmd"
if errorlevel 1 goto offline
"%NODE%" -e "%CHECK%" >nul 2>nul || goto offline
:ready
echo Step 2 of 3: the newest version of the game
"%NODE%" "server\update.js"
echo Step 3 of 3: an icon on the desktop
set "GAME=%~dp0"
powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut([IO.Path]::Combine([Environment]::GetFolderPath('Desktop'),'Celebrity Bluff.lnk')); $s.TargetPath=$env:GAME+'Start Celebrity Bluff.bat'; $s.WorkingDirectory=$env:GAME; $s.IconLocation=$env:GAME+'launch\icon.ico'; $s.Save()"
if errorlevel 1 echo The icon could not be made. Open Start Celebrity Bluff in this folder instead.
echo.
echo Celebrity Bluff is installed. From now on it works without internet.
echo Do not move or delete this folder. Start the game with the Celebrity Bluff icon on the desktop.
pause
exit /b 0
:offline
echo.
echo Node.js could not be installed. Connect this computer to the internet and double-click this file again.
pause
exit /b 1
