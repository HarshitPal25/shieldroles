@echo off
setlocal
cd /d "%~dp0"
set "SHIELDROLES_PORT=4175"
echo Starting ShieldRoles at http://127.0.0.1:4175/
echo Keep this window open while using the board. Press Ctrl+C to stop.
call npm.cmd start
if errorlevel 1 pause
endlocal
