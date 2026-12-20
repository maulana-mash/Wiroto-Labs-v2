@echo off
setlocal
cd /d "%~dp0"
set PORT=0
python serve.py --ac --open
if errorlevel 1 pause
