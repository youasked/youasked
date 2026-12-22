#!/bin/sh
# The agent line end to end, all local: fresh D1, mock Telegram, wrangler dev, the real CLI with a stand-in for the agent.
# Run from apps/api: sh test/drafts.sh, or sh test/drafts.sh wake for just the cloud agent   (own ports and state, so it can run beside the other suites)
set -e
cd "$(dirname "$0")/.."
STATE="$(mktemp -d "${TMPDIR:-/tmp}/ya-drafts.XXXXXX")"
PORT=18755
MOCK=19755
CFG=test/wrangler.test.jsonc
[ -f test/.dev.vars ] || cp test/dev.vars.example test/.dev.vars
cleanup() { [ -n "$PID" ] && kill "$PID" 2>/dev/null; [ -n "$MPID" ] && kill "$MPID" 2>/dev/null; wait 2>/dev/null; rm -rf "$STATE"; }
trap cleanup EXIT
npx wrangler d1 migrations apply youasked --local --config $CFG --persist-to "$STATE" > /dev/null
node test/mcp-e2e.mjs seed > "$STATE/seed.sql"
npx wrangler d1 execute youasked --local --config $CFG --persist-to "$STATE" --file "$STATE/seed.sql" > /dev/null
MOCK_PORT=$MOCK node test/mock.mjs > "$STATE/mock.log" 2>&1 &
MPID=$!
npx wrangler dev --local --test-scheduled --config $CFG --persist-to "$STATE" --port $PORT --inspector-port 19356 --var "TELEGRAM_API:http://localhost:$MOCK" > "$STATE/dev.log" 2>&1 &
PID=$!
n=0; until curl -s localhost:$PORT/ > /dev/null; do sleep 1; n=$((n+1)); [ $n -gt 60 ] && { cat "$STATE/dev.log"; exit 1; }; done
[ "$1" = wake ] || API=http://localhost:$PORT MOCK=http://localhost:$MOCK node test/drafts.mjs
API=http://localhost:$PORT STATE="$STATE" node test/wake.mjs
