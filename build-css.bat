@echo off
cd /d "%~dp0"
if not exist tailwindcss.exe (
  echo Downloading Tailwind CLI, first time only...
  curl -L -o tailwindcss.exe https://github.com/tailwindlabs/tailwindcss/releases/download/v3.4.17/tailwindcss-windows-x64.exe
)
tailwindcss.exe -c tailwind.config.js -i input.css -o tailwind.css --minify
powershell -NoProfile -Command "$v=Get-Date -Format yyyyMMddHHmmss; Get-ChildItem *.html | ForEach-Object { $c=[IO.File]::ReadAllText($_.FullName); $n=[regex]::Replace($c,'tailwind\.css\?v=\w+','tailwind.css?v='+$v); if($n -ne $c){[IO.File]::WriteAllText($_.FullName,$n,(New-Object Text.UTF8Encoding $false))} }"
echo.
echo Done. Upload tailwind.css and the .html files to GitHub.
pause
