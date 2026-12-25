@echo off
chcp 65001 >nul
cd /d "%~dp0"
set "PY=python"
where py >nul 2>nul && set "PY=py"
for %%F in (json_merge_*.py) do %PY% "%%F" unify
echo.
pause
