// Bundle with esbuild, run with node --test from apps/api. No external network.
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { Hono } from "hono";
import { createHmac, timingSafeEqual } from "node:crypto";
import { billing, stripeHook } from "../src/billing";
import { readdirSync, readFileSync } from "node:fs";

function fixture(t: TestContext) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  for (const file of readdirSync("migrations").filter(f => f.endsWith(".sql")).sort())
    db.exec(readFileSync("migrations/" + file, "utf8"));
  for (const wid of ["a", "b"]) {
    db.prepare("INSERT INTO workspaces(id,name,created_at) VALUES (?,?,0)").run(wid, wid);
    db.prepare("INSERT INTO members VALUES (?, 'owner','owner',0)").run(wid);
  }
  const env = { STRIPE_WEBHOOK_SECRET: "test-only", STRIPE_SECRET_KEY: "fixture", STRIPE_API: "https://mock.invalid/v1", DB: { prepare(sql: string) {
    const statement = db.prepare(sql);
    const query = (...args: any[]) => ({ first: () => statement.get(...args), run: () => ({ meta: statement.run(...args) }) });
    return Object.assign(query(), { bind: query });
  } } };
  const app = new Hono<any>();
  app.use("*", async (c, next) => { c.set("account", { id: "owner", email: "owner@example.test" }); await next(); });
  app.onError((err,c) => {
    if ("getResponse" in err) return (err as any).getResponse();
    if (err.message !== "lost response") throw err;
    return c.json({},500);
  });
  app.route("/", billing);
  const sessions = new Map<string, any>(), requests = new Map<string, { body: string; snapshot: object }>();
  const state = { lose: false, hidden: false, failExpire: false, sub: "active", price: "1", changed: false };
  t.mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
    const url = new URL(input), path = url.pathname.slice(3);
    assert.equal(url.origin, "https://mock.invalid");
    const form = new URLSearchParams(init.body as string);
    const key = new Headers(init.headers).get("Idempotency-Key");
    if (path === "/prices") {
      const lookup_key = url.searchParams.get("lookup_keys[0]");
      if (state.changed) db.exec("UPDATE workspaces SET lifetime_plan='pro' WHERE id='a'");
      return Response.json({ data: [{ id: lookup_key + state.price, lookup_key }] });
    }
    if (path === "/customers") return Response.json({ id: "cus_" + form.get("metadata[workspace_id]") });
    if (path === "/checkout/sessions") {
      if (init.method === "GET") {
        const data = [...sessions.values()].filter(s => s.customer === url.searchParams.get("customer"));
        return Response.json({ data: state.hidden ? [] : data, has_more: false });
      }
      const k = key ?? crypto.randomUUID();
      const previous = requests.get(k);
      if (previous) {
        assert.equal(previous.body, init.body);
        return Response.json(previous.snapshot);
      }
      const id = "cs_" + (sessions.size + 1);
      const s = { id, status: "open", customer: form.get("customer"), price: form.get("line_items[0][price]"),
        metadata: { checkout_attempt: form.get("metadata[checkout_attempt]") }, mode: form.get("mode"),
        url: "https://example.test/" + id };
      sessions.set(id, s);
      requests.set(k, { body: String(init.body), snapshot: { ...s } });
      if (state.lose) { state.lose = false; throw Error("lost response"); }
      return Response.json(s);
    }
    if (path.startsWith("/subscriptions/")) return Response.json({ status: state.sub });
    const [, , , id, action] = path.split("/");
    const session = sessions.get(id);
    assert.ok(session);
    if (action === "expire") {
      if (state.failExpire) return Response.json({}, { status: 409 });
      session.status = "expired";
    }
    return Response.json(session);
  });
  const open = (plan = "pro", interval = "month", wid = "a") =>
    app.request("/workspaces/" + wid + "/checkout", { method: "POST", body: JSON.stringify({ plan, interval }) }, env, { waitUntil() {}, passThroughOnException() {} } as any);
  const hook = async (type: string, object: object) => {
    Object.assign(crypto.subtle, { timingSafeEqual });
    const body = JSON.stringify({ type, data: { object } });
    const now = Math.floor(Date.now() / 1000);
    const sig = createHmac("sha256", env.STRIPE_WEBHOOK_SECRET).update(now + "." + body).digest("hex");
    return stripeHook.request("/stripe", { method: "POST", headers: { "stripe-signature": `t=${now},v1=${sig}` }, body }, env);
  };
  return { open, hook, state, db, sessions, first: () => sessions.get("cs_1") };
}

for (const interval of ["month", "lifetime"]) test("two fresh tabs share one " + interval + " session", async t => {
  const { open, sessions } = fixture(t);
  const [a,b] = await Promise.all([open("pro",interval),open("pro",interval)]);
  assert.deepEqual([a.status,b.status], [200,200]);
  assert.equal(sessions.size, 1);
  assert.deepEqual(await a.json(), await b.json());
});

test("lost response replays the exact request after a price change", async t => {
  const { open, state, sessions } = fixture(t);
  state.lose = true;
  assert.equal((await open()).status, 500);
  state.price = "2";
  const [a,b] = await Promise.all([open(),open()]);
  assert.deepEqual([a.status,b.status], [200,200]);
  assert.deepEqual(await a.json(), await b.json());
  assert.equal(sessions.size, 1);
});

test("lost response near expiry waits for provider history", async t => {
  const { open, db, state, sessions } = fixture(t);
  state.lose = true;
  assert.equal((await open()).status, 500);
  const deadline = Number(db.prepare("SELECT expires_at FROM pending_checkouts").get()!.expires_at);
  t.mock.method(Date, "now", () => (deadline - 900) * 1000);
  state.hidden = true;
  assert.equal((await open("solo")).status, 503);
  state.hidden = false;
  assert.equal((await open()).status, 200);
  assert.equal(sessions.size, 1);
});

test("plan, cadence and payment mode changes retire the previous URL first", async t => {
  const { open, sessions, state } = fixture(t);
  assert.equal((await open()).status, 200);
  state.failExpire = true;
  assert.equal((await open("solo")).status, 502);
  assert.equal(sessions.size, 1);
  state.failExpire = false;
  for (const interval of ["month","year","lifetime","month"]) {
    const prev = sessions.get("cs_" + sessions.size);
    assert.equal((await open("solo", interval)).status, 200);
    assert.equal(prev.status, "expired");
    assert.equal([...sessions.values()].filter(s => s.status === "open").length, 1);
    assert.match(sessions.get("cs_" + sessions.size).price, new RegExp("solo_" + interval));
  }
});

test("a completed session blocks both modes during webhook lag, even on create replay", async t => {
  const { open, state, sessions, first } = fixture(t);
  state.lose = true;
  assert.equal((await open()).status, 500);
  Object.assign(first(), { status: "complete", subscription: "sub" });
  assert.equal((await open()).status, 409);
  assert.equal((await open("pro","lifetime")).status, 409);
  assert.equal(sessions.size, 1);
  state.sub = "canceled";
  assert.equal((await open()).status, 200);
});

test("a pending lifetime payment blocks another charge", async t => {
  const { open, first, sessions } = fixture(t);
  assert.equal((await open("solo","lifetime")).status, 200);
  first().status = "complete";
  assert.equal((await open("solo","lifetime")).status, 409);
  assert.equal((await open()).status, 409);
  assert.equal(sessions.size, 1);
});

test("a synced subscription still permits the existing lifetime purchase", async t => {
  const { open, db, first } = fixture(t);
  assert.equal((await open()).status, 200);
  Object.assign(first(), { status: "complete", subscription: "sub" });
  db.exec("UPDATE workspaces SET stripe_subscription_id='sub', plan='pro', subscription_status='active'");
  assert.equal((await open()).status, 409);
  assert.equal((await open("pro","lifetime")).status, 200);
});

test("a webhook during price lookup prevents a stale reservation", async t => {
  const { open, state, sessions } = fixture(t);
  state.changed = true;
  assert.equal((await open()).status, 409);
  assert.equal(sessions.size, 0);
});

test("unrelated workspaces advance independently", async t => {
  const { open, sessions } = fixture(t);
  const [a,b] = await Promise.all([open(),open("pro","month","b")]);
  assert.deepEqual([a.status,b.status], [200,200]);
  assert.notDeepEqual(await a.json(),await b.json());
  assert.equal(sessions.size, 2);
  assert.equal((await open("solo")).status, 200);
  assert.equal([...sessions.values()].find(s => s.customer === "cus_b").status, "open");
});

test("empty provider history only releases an ambiguous attempt after its deadline", async t => {
  const { open, state, db, sessions } = fixture(t);
  state.lose = true;
  assert.equal((await open()).status, 500);
  sessions.clear(); // Simulate a create that never reached the provider.
  const deadline = Number(db.prepare("SELECT expires_at FROM pending_checkouts").get()!.expires_at);
  let now = deadline - 1;
  t.mock.method(Date, "now", () => now * 1000);
  assert.equal((await open()).status, 503);
  now++;
  assert.equal((await open()).status, 200);
  assert.equal(sessions.size, 1);
});

test("only the matching terminal bank event releases a lifetime reservation", async t => {
  const { open, hook, first, sessions, db } = fixture(t);
  assert.equal((await open("solo", "lifetime")).status, 200);
  const s = first();
  s.status = "complete";
  s.metadata = { ...s.metadata, lifetime_plan: "solo", workspace_id: "a" };
  const unpaid = { ...s, payment_status: "unpaid" };
  assert.equal((await hook("checkout.session.completed", unpaid)).status, 200);
  assert.equal((await open()).status, 409);
  assert.equal((await hook("checkout.session.async_payment_failed", unpaid)).status, 200);
  assert.equal((await open("pro","lifetime")).status, 200);
  const current = sessions.get("cs_2");
  const pending = () => db.prepare("SELECT attempt FROM pending_checkouts").get()?.attempt;
  assert.equal((await hook("checkout.session.async_payment_failed", unpaid)).status, 200);
  assert.equal(pending(), current.metadata.checkout_attempt);
  const paid = { ...current, status: "complete", payment_status: "paid", payment_intent: "pi_fixture",
    metadata: { ...current.metadata, lifetime_plan: "pro", workspace_id: "a" } };
  assert.equal((await hook("checkout.session.async_payment_succeeded", paid)).status, 200);
  assert.equal(pending(), undefined);
  assert.equal((await open("pro", "lifetime")).status, 409);
  assert.equal((await open("studio")).status, 200);
});
