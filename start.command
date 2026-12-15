#!/bin/bash
# Tahoe Gym — one-click start (double-click in Finder). Sets up everything on the first run.
cd "$(dirname "$0")" || exit 1
PORT=8000
URL="http://localhost:$PORT"

if curl -fs "$URL/api/status" >/dev/null 2>&1; then
  echo "Tahoe Gym is already running — opening $URL"
  open "$URL"; exit 0
fi
if [ ! -x .venv/bin/python ]; then
  echo "First run: creating .venv and installing requirements (a few minutes)..."
  python3 -m venv .venv && .venv/bin/pip install -q -r requirements.txt || { echo "Install failed"; read -r; exit 1; }
fi
if [ ! -f webapp/static/vendor/vision_bundle.mjs ] || [ ! -f webapp/static/vendor/fonts/montserrat.css ]; then
  echo "Downloading MediaPipe models and fonts (once)..."
  .venv/bin/python webapp/fetch_assets.py || { echo "Download failed: check the internet connection"; read -r; exit 1; }
fi
( for _ in $(seq 1 60); do curl -fs "$URL/api/status" >/dev/null 2>&1 && { open "$URL"; break; }; sleep 1; done ) &
echo "Starting Tahoe Gym at $URL  (close this window or press Ctrl+C to stop)"
exec .venv/bin/python -u webapp/server.py "$PORT"
