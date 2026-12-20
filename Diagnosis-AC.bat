@echo off
setlocal
cd /d "%~dp0"
set PORT=8096
python serve.py --diagnosis --open
if errorlevel 1 pause
