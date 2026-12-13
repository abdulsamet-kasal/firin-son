@echo off
setlocal
cd /d "%~dp0"
set "EMANET_DATA_DIR=%~dp0sunum-verisi"
if not exist "%EMANET_DATA_DIR%" mkdir "%EMANET_DATA_DIR%"
set "HOST=127.0.0.1"
set "PORT=3100"
set "OPEN_BROWSER=1"
set "WA_DISABLE=1"
echo Sunum adresi http://127.0.0.1:3100
node server.js
pause
