@echo off
chcp 65001 >nul
cd /d "%~dp0"
set "PY=python"
where py >nul 2>nul && set "PY=py"
%PY% -c "import runpy,sys;sys.argv=['\u5168.py'];runpy.run_path('\u5168.py',run_name='__main__')"
if errorlevel 1 pause
