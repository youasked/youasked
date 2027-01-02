#!/bin/sh
# Fresh local database, mock servers, worker, then the scenario. Run from apps/api: sh test/run.sh
set -e
# Uses fake secrets from test/dev.vars.example (copied to the ignored test/.dev.vars on first run).
cd "$(dirname "$0")/.."
# npx starts wrangler, which starts workerd: stop all of them, however this script ends.
stop() { for c in $(pgrep -P "$1" 2>/dev/null); do stop "$c"; done; kill "$1" 2>/dev/null || true; }
# A run that was cut short leaves its servers behind. Stop those, by the numbers it saved, and never anything else.
LEFT=/tmp/ya-run.pids
for p in $(cat $LEFT 2>/dev/null); do case "$(ps -o command= -p "$p" 2>/dev/null)" in *ya-state*|*test/mock.mjs*) stop "$p";; esac; done
for port in 18733 19333 19711; do
  n=0; while lsof -ti "tcp:$port" -sTCP:LISTEN > /dev/null 2>&1; do sleep 1; n=$((n+1)); [ $n -gt 15 ] && { echo "Something else is using port $port"; exit 1; }; done
done
trap 'for p in $DEV $MOCK; do stop "$p"; done' EXIT
trap 'exit 1' INT TERM HUP ALRM
[ -f test/.dev.vars ] || cp test/dev.vars.example test/.dev.vars
rm -rf /tmp/ya-state
npx wrangler d1 migrations apply youasked --local --config test/wrangler.test.jsonc --persist-to /tmp/ya-state > /dev/null
MOCK_PORT=19711 node test/mock.mjs > /tmp/ya-mock.log 2>&1 &
MOCK=$!; echo $MOCK > $LEFT
npx wrangler dev --local --config test/wrangler.test.jsonc --persist-to /tmp/ya-state --port 18733 --inspector-port 19333 --test-scheduled > /tmp/ya-dev.log 2>&1 &
DEV=$!; echo $DEV >> $LEFT
n=0; until curl -s localhost:18733/ > /dev/null; do sleep 1; n=$((n+1)); [ $n -gt 60 ] && { cat /tmp/ya-dev.log; exit 1; }; done
node test/scenario.mjs
node test/private.mjs
node test/readers.mjs
node test/leaves.mjs
node test/closed.mjs
node test/private-message.mjs
node test/persona.mjs
node test/events.mjs
node test/app-user-id.mjs
node test/client-info.mjs
node test/many.mjs
node test/reply-images.mjs "$@"
