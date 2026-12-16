@echo off
cd /d "%~dp0"
if not exist "site\vendor\engine-07.js" (
  call npm ci --ignore-scripts --omit=dev --no-audit --no-fund
  if errorlevel 1 goto failed
  call npm run vendor
  if errorlevel 1 goto failed
)
python -B bridge.py
if not errorlevel 1 exit /b
:failed
pause
