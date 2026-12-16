@echo off
cd /d "%~dp0"
if "%~1"=="" (
  python -B bridge.py --snapshot "Website-%RANDOM%-%RANDOM%"
) else (
  python -B bridge.py --snapshot "Website-%RANDOM%-%RANDOM%" --review "%~f1"
)
pause
