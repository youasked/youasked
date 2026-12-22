#!/bin/sh
# Fresh local database, mock servers, worker, then the scenario. Run from apps/api: sh test/run.sh
set -e
# Uses fake secrets from test/dev.vars.example (copied to the ignored test/.dev.vars on first run).
cd "$(dirname "$0")/.."
# Only what an earlier run of this script left behind: the other suites have their own servers and may be running.
for port in 18733 19333 19711; do
  lsof -ti "tcp:$port" -sTCP:LISTEN 2>/dev/null | xargs kill 2>/dev/null || true
  n=0; while lsof -ti "tcp:$port" -sTCP:LISTEN > /dev/null 2>&1; do sleep 1; n=$((n+1)); [ $n -gt 15 ] && { echo "Port $port is still in use"; exit 1; }; done
done
# npx starts wrangler, which starts workerd: stop all of them, however this script ends.
stop() { for c in $(pgrep -P "$1" 2>/dev/null); do stop "$c"; done; kill "$1" 2>/dev/null || true; }
trap 'for p in $DEV $MOCK; do stop "$p"; done' EXIT
trap 'exit 1' INT TERM HUP ALRM
[ -f test/.dev.vars ] || cp test/dev.vars.example test/.dev.vars
rm -rf /tmp/ya-state
npx wrangler d1 migrations apply youasked --local --config test/wrangler.test.jsonc --persist-to /tmp/ya-state > /dev/null
MOCK_PORT=19711 node test/mock.mjs > /tmp/ya-mock.log 2>&1 &
MOCK=$!
npx wrangler dev --local --config test/wrangler.test.jsonc --persist-to /tmp/ya-state --port 18733 --inspector-port 19333 --test-scheduled > /tmp/ya-dev.log 2>&1 &
DEV=$!
n=0; until curl -s localhost:18733/ > /dev/null; do sleep 1; n=$((n+1)); [ $n -gt 60 ] && { cat /tmp/ya-dev.log; exit 1; }; done
node test/scenario.mjs
node test/private.mjs
node test/closed.mjs
node test/private-message.mjs
node test/persona.mjs
node test/events.mjs
node test/app-user-id.mjs
node test/client-info.mjs
node test/reply-images.mjs "$@"
