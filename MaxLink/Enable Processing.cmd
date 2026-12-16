@echo off
cd /d "%~dp0"
call npm ci --ignore-scripts --omit=dev --no-audit --no-fund
if errorlevel 1 goto failed
call npm run vendor
if errorlevel 1 goto failed
echo MaxLink processing dependencies installed. Restart Max if Node.js was just installed.
pause
exit /b 0
:failed
echo Installation failed. Check Node.js, npm, and the network connection.
pause
exit /b 1
