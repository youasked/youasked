#!/bin/sh
# Checks for the 18 Dec 2026 security fixes (headers, reviewer password, CLI sign-up cap, MCP consent warning,
# Telegram token encryption), against a fresh local worker. Run from apps/api: sh test/security.sh
set -e
cd "$(dirname "$0")/.."
STATE="$(mktemp -d "${TMPDIR:-/tmp}/ya-security.XXXXXX")"
PORT=18766
CFG=test/wrangler.test.jsonc
[ -f test/.dev.vars ] || cp test/dev.vars.example test/.dev.vars
cleanup() { [ -n "$PID" ] && kill "$PID" 2>/dev/null; wait 2>/dev/null; rm -rf "$STATE"; }
trap cleanup EXIT
npx wrangler d1 migrations apply youasked --local --config $CFG --persist-to "$STATE" > /dev/null
node test/mcp-e2e.mjs seed > "$STATE/seed.sql"
npx wrangler d1 execute youasked --local --config $CFG --persist-to "$STATE" --file "$STATE/seed.sql" > /dev/null
# The store reviewer's sign-in, with the new PBKDF2 hash format. A test password, nothing real.
HASH=$(REVIEW_LOGIN_PASSWORD=security-test-password node scripts/review-hash.mjs)
npx wrangler dev --local --config $CFG --persist-to "$STATE" --port $PORT --inspector-port 19366 --test-scheduled \
  --var REVIEW_LOGIN_EMAIL:reviewer@example.com --var "REVIEW_LOGIN_HASH:$HASH" > "$STATE/dev.log" 2>&1 &
PID=$!
n=0; until curl -s localhost:$PORT/ > /dev/null; do sleep 1; n=$((n+1)); [ $n -gt 60 ] && { cat "$STATE/dev.log"; exit 1; }; done
D1="npx wrangler d1 execute youasked --local --config $CFG --persist-to $STATE --json --command"
API=http://localhost:$PORT STATE="$STATE" D1="$D1" node test/security.mjs
npx tsx test/review-password.test.ts
