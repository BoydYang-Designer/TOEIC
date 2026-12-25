@echo off
cd /d "%~dp0"
if not exist "D:\kokoro-env\Scripts\python.exe" (
  echo Cannot find D:\kokoro-env\Scripts\python.exe
  pause
  exit /b 1
)
for %%F in (auto_speech_*.py) do "D:\kokoro-env\Scripts\python.exe" "%%F" --kokoro
if errorlevel 1 pause
