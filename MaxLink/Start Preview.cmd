@echo off
cd /d "%~dp0"
if not exist "site\vendor\engine-13.js" goto setup
if exist "site\vendor\collection.txt" if exist "site\vendor\library.glb" goto ready
:setup
call npm ci --ignore-scripts --omit=dev --no-audit --no-fund
if errorlevel 1 goto failed
call npm run vendor
if errorlevel 1 goto failed
:ready
python -B bridge.py
if not errorlevel 1 exit /b
:failed
pause
