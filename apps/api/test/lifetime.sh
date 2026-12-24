#!/bin/sh
# Lifetime licences, on their own worker and database. Run from apps/api: sh test/lifetime.sh
set -e
cd "$(dirname "$0")/.."
stop() { for c in $(pgrep -P "$1" 2>/dev/null); do stop "$c"; done; kill "$1" 2>/dev/null || true; }
# A run that was cut short leaves its servers behind. Stop those, by the numbers it saved, and never anything else.
LEFT=/tmp/ya-life.pids
for p in $(cat $LEFT 2>/dev/null); do case "$(ps -o command= -p "$p" 2>/dev/null)" in *ya-life-state*|*test/mock.mjs*) stop "$p";; esac; done
[ -f test/.dev.vars ] || cp test/dev.vars.example test/.dev.vars
STATE=/tmp/ya-life-state
[ -d "$STATE" ] && find "$STATE" -mindepth 1 -delete
npx wrangler d1 migrations apply youasked --local --config test/wrangler.test.jsonc --persist-to "$STATE" > /dev/null
MOCK_PORT=19712 node test/mock.mjs > /tmp/ya-life-mock.log 2>&1 &
MOCK=$!; echo $MOCK > $LEFT
LOGIN_EMAIL=owner@lifetime.test
LOGIN_PASSWORD=lifetime-test-password
HASH=$(printf %s "$LOGIN_PASSWORD" | shasum -a 256 | cut -d' ' -f1)
npx wrangler dev --local --config test/wrangler.test.jsonc --persist-to "$STATE" --port 18777 --inspector-port 19377 \
  --var STRIPE_SECRET_KEY:sk_test_lifetime --var STRIPE_WEBHOOK_SECRET:whsec_lifetime_test \
  --var STRIPE_API:http://127.0.0.1:19712/stripe/v1 \
  --var REVIEW_LOGIN_EMAIL:$LOGIN_EMAIL --var REVIEW_LOGIN_HASH:$HASH > /tmp/ya-life-dev.log 2>&1 &
DEV=$!; echo $DEV >> $LEFT
trap 'stop $DEV; stop $MOCK' EXIT
until curl -s localhost:18777/ > /dev/null; do sleep 1; done
LOGIN_EMAIL=$LOGIN_EMAIL LOGIN_PASSWORD=$LOGIN_PASSWORD node test/lifetime.mjs
# The ?ref= cookie at sign-up is kept on the new account.
REF=$(npx wrangler d1 execute youasked --local --config test/wrangler.test.jsonc --persist-to "$STATE" --json --command "SELECT ref FROM accounts WHERE email = '$LOGIN_EMAIL'" 2>/dev/null | grep -o '"ref": *"[^"]*"')
case "$REF" in *badge-acme*) echo "PASS  lifetime: the sign-up kept where it came from (badge-acme)";; *) echo "FAIL  lifetime: sign-up ref not saved: $REF"; exit 1;; esac
