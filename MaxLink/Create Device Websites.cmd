@echo off
cd /d "%~dp0"
if not exist "node_modules\meshoptimizer\package.json" (
  echo Run Enable Processing.cmd before creating device websites.
  pause
  exit /b 1
)
if "%~1"=="" (
  python -B bridge.py --variants "Website-%RANDOM%-%RANDOM%"
) else (
  python -B bridge.py --variants "Website-%RANDOM%-%RANDOM%" --review "%~f1"
)
pause
