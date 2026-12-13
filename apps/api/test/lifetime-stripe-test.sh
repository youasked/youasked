#!/bin/sh
# Opens a real Stripe test-mode Checkout for a Pro lifetime licence from a local worker, to prove Stripe
# accepts the session (the mock in lifetime.sh doesn't check parameters). Needs STRIPE_TEST_SECRET_KEY,
# read from ~/.config/youasked/stripe.env. Run from apps/api: sh test/lifetime-stripe-test.sh
set -e
cd "$(dirname "$0")/.."
set -a; . "$HOME/.config/youasked/stripe.env"; set +a
STATE=/tmp/ya-life-stripe-state
[ -d "$STATE" ] && find "$STATE" -mindepth 1 -delete
npx wrangler d1 migrations apply youasked --local --config test/wrangler.test.jsonc --persist-to "$STATE" > /dev/null
EMAIL=owner@lifetime.test
PASSWORD=lifetime-test-password
HASH=$(printf %s "$PASSWORD" | shasum -a 256 | cut -d' ' -f1)
npx wrangler dev --local --config test/wrangler.test.jsonc --persist-to "$STATE" --port 18755 --inspector-port 19355 \
  --var STRIPE_SECRET_KEY:"$STRIPE_TEST_SECRET_KEY" --var REVIEW_LOGIN_EMAIL:$EMAIL --var REVIEW_LOGIN_HASH:$HASH > /tmp/ya-life-stripe-dev.log 2>&1 &
DEV=$!
trap 'kill $DEV 2>/dev/null || true' EXIT
until curl -s localhost:18755/ > /dev/null; do sleep 1; done
COOKIE=$(curl -s -o /dev/null -D - -X POST localhost:18755/v1/auth/password --data-urlencode "email=$EMAIL" --data-urlencode "password=$PASSWORD" --data-urlencode "next=/" | grep -i '^set-cookie: ya_session' | sed 's/^[Ss]et-[Cc]ookie: //; s/;.*//')
WID=$(curl -s localhost:18755/v1/dash/me -H "cookie: $COOKIE" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).workspaces[0].id))')
for PLAN in pro solo; do
  curl -s -X POST "localhost:18755/v1/dash/workspaces/$WID/checkout" -H "cookie: $COOKIE" -H 'content-type: application/json' -d "{\"plan\":\"$PLAN\",\"interval\":\"lifetime\"}" \
    | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s);console.log(process.argv[1], r.url?.startsWith("https://checkout.stripe.com/") ? "PASS  Stripe test mode accepted the lifetime checkout" : "FAIL  "+s)})' "$PLAN"
done
