@echo off
setlocal
set "VERSION=v26.15.1"
set "SUM=d2547f11d5f9b9d227c73ae32ce7c47ea9acfdf1fe77421268909c5e0c37de1e"
set "NAME=node-%VERSION%-win-x64"
set "TOOLS=%SystemRoot%\System32"
set "WORK=.node-new"
cd /d "%~dp0.."
if exist "%WORK%" rmdir /s /q "%WORK%"
mkdir "%WORK%" || goto failed
echo Getting Node.js from nodejs.org. This is about 41 MB and happens only once...
"%TOOLS%\curl.exe" -fL --proto =https --retry 2 --connect-timeout 15 -o "%WORK%\node.zip" "https://nodejs.org/dist/%VERSION%/%NAME%.zip" || goto failed
"%TOOLS%\certutil.exe" -hashfile "%WORK%\node.zip" SHA256 | "%TOOLS%\findstr.exe" /i /c:"%SUM%" >nul || goto damaged
"%TOOLS%\tar.exe" -xf "%WORK%\node.zip" -C "%WORK%" "%NAME%/node.exe" || goto failed
"%WORK%\%NAME%\node.exe" --version >nul || goto failed
if exist node rmdir /s /q node
move "%WORK%\%NAME%" node >nul || goto failed
rmdir /s /q "%WORK%"
echo Node.js is ready.
exit /b 0
:damaged
echo The Node.js download was damaged. Try again.
:failed
if exist "%WORK%" rmdir /s /q "%WORK%"
exit /b 1
