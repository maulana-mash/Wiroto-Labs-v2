@echo off
setlocal
cd /d "%~dp0"
set PORT=8096
python serve.py --catalog --open
if errorlevel 1 pause
