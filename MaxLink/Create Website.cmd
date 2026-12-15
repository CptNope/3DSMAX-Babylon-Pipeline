@echo off
cd /d "%~dp0"
python -B bridge.py --snapshot "Website-%RANDOM%-%RANDOM%"
pause
