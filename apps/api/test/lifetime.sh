#!/bin/sh
# Lifetime licences, on their own worker and database. Run from apps/api: sh test/lifetime.sh
set -e
cd "$(dirname "$0")/.."
pkill -f "wrangler dev --local --config test/wrangler.test.jsonc --persist-to /tmp/ya-life-state" 2>/dev/null || true
[ -f test/.dev.vars ] || cp test/dev.vars.example test/.dev.vars
STATE=/tmp/ya-life-state
[ -d "$STATE" ] && find "$STATE" -mindepth 1 -delete
npx wrangler d1 migrations apply youasked --local --config test/wrangler.test.jsonc --persist-to "$STATE" > /dev/null
MOCK_PORT=19712 node test/mock.mjs > /tmp/ya-life-mock.log 2>&1 &
MOCK=$!
LOGIN_EMAIL=owner@lifetime.test
LOGIN_PASSWORD=lifetime-test-password
HASH=$(printf %s "$LOGIN_PASSWORD" | shasum -a 256 | cut -d' ' -f1)
npx wrangler dev --local --config test/wrangler.test.jsonc --persist-to "$STATE" --port 18744 --inspector-port 19344 \
  --var STRIPE_SECRET_KEY:sk_test_lifetime --var STRIPE_WEBHOOK_SECRET:whsec_lifetime_test \
  --var STRIPE_API:http://127.0.0.1:19712/stripe/v1 \
  --var REVIEW_LOGIN_EMAIL:$LOGIN_EMAIL --var REVIEW_LOGIN_HASH:$HASH > /tmp/ya-life-dev.log 2>&1 &
DEV=$!
trap 'kill $DEV $MOCK 2>/dev/null || true' EXIT
until curl -s localhost:18744/ > /dev/null; do sleep 1; done
LOGIN_EMAIL=$LOGIN_EMAIL LOGIN_PASSWORD=$LOGIN_PASSWORD node test/lifetime.mjs
# The ?ref= cookie at sign-up is kept on the new account.
REF=$(npx wrangler d1 execute youasked --local --config test/wrangler.test.jsonc --persist-to "$STATE" --json --command "SELECT ref FROM accounts WHERE email = '$LOGIN_EMAIL'" 2>/dev/null | grep -o '"ref": *"[^"]*"')
case "$REF" in *badge-acme*) echo "PASS  lifetime: the sign-up kept where it came from (badge-acme)";; *) echo "FAIL  lifetime: sign-up ref not saved: $REF"; exit 1;; esac
