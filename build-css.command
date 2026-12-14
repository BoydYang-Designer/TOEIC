#!/bin/bash
cd "$(dirname "$0")"
if [ ! -f tailwindcss ]; then
  echo "Downloading Tailwind CLI, first time only..."
  if [ "$(uname -m)" = "arm64" ]; then P=macos-arm64; else P=macos-x64; fi
  curl -L -o tailwindcss "https://github.com/tailwindlabs/tailwindcss/releases/download/v3.4.17/tailwindcss-$P"
  chmod +x tailwindcss
fi
./tailwindcss -c tailwind.config.js -i input.css -o tailwind.css --minify
V=$(date +%Y%m%d%H%M%S)
for f in *.html; do sed -i '' -E "s/tailwind\.css\?v=[0-9A-Za-z]+/tailwind.css?v=$V/" "$f"; done
echo
echo "Done. Upload tailwind.css and the .html files to GitHub."
