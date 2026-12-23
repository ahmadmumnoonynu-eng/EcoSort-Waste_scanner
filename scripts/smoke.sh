#!/usr/bin/env bash
# Quick check that a running stack answers. Run after "docker compose up -d".
# It adds one row to the database (the can photo), so delete it from History.
set -e
cd "$(dirname "$0")/.."
base=${1:-http://localhost:8000}

echo "health:"
curl -fsS "$base/api/health"; echo

echo "model:"
curl -fsS "$base/api/model"; echo

echo "one photo:"
curl -fsS -F "file=@frontend/photos/can.jpg" "$base/api/scans"; echo

echo "stats:"
curl -fsS "$base/api/stats"; echo
