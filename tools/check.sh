#!/usr/bin/env bash
# The one check: syntax, lint, unit tests, browser smoke test. CI runs it before deploying.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== syntax"
node --check app.js
node --check collection.js

echo "== lint"
npx --yes eslint@10.15.0 app.js collection.js

echo "== unit tests"
node --test tests/*.test.js

echo "== smoke test"
PORT=$((8800 + RANDOM % 100))
python3 -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>&1 &
SERVER=$!
trap 'kill "$SERVER" 2>/dev/null || true' EXIT
for _ in $(seq 50); do curl -sf "http://127.0.0.1:$PORT/" >/dev/null && break; sleep 0.1; done
node tests/smoke.mjs "http://127.0.0.1:$PORT/"
