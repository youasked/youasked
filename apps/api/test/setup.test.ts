// Bundle with esbuild, run with node --test from apps/api.
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { test } from "node:test";
import { readdirSync, readFileSync } from "node:fs";
import { Hono } from "hono";
import auth, { sha256Hex } from "../src/auth";
import { createDash } from "../src/dash";
import { setupOf } from "../src/setup";
import signup from "../src/signup";

const TOKEN = "ab".repeat(32);

async function world() {
  const db = new DatabaseSync(":memory:");
  for (const f of readdirSync("migrations").filter((x) => x.endsWith(".sql")).sort()) db.exec(readFileSync("migrations/" + f, "utf8"));
  const prepare = (sql: string) => {
    const run = (given: any[]) => {
      // node:sqlite treats ?1 as a name; D1 takes both kinds in order.
      const args = /\?\d/.test(sql) && given.length ? [Object.fromEntries(given.map((v, i) => [`?${i + 1}`, v]))] : given;
      return {
        first: async () => db.prepare(sql).get(...args) ?? null,
        all: async () => ({ results: db.prepare(sql).all(...args) }),
        run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
        // D1 answers every statement in a batch with rows, whatever it was.
        row: async () => (/^\s*(select|with)/i.test(sql) ? { results: db.prepare(sql).all(...args) } : { results: [], meta: db.prepare(sql).run(...args) }),
      };
    };
    return Object.assign(run([]), { bind: (...a: any[]) => run(a) });
  };
  const env = { DASHBOARD_URL: "http://localhost:1", DB: { prepare, batch: (xs: any[]) => Promise.all(xs.map((x) => x.row())) } } as any;
  const t = Date.now();
  db.prepare("INSERT INTO accounts (id, email, created_at) VALUES ('acc', 'sam@example.com', ?)").run(t);
  db.prepare("INSERT INTO workspaces (id, name, created_at) VALUES ('ws', 'Sam''s workspace', ?)").run(t);
  db.prepare("INSERT INTO members (workspace_id, account_id, role, created_at) VALUES ('ws', 'acc', 'owner', ?)").run(t);
  db.prepare("INSERT INTO sessions (id, account_id, created_at, expires_at) VALUES (?, 'acc', ?, ?)").run(await sha256Hex(TOKEN), t, t + 9e6);
  const addApp = (id: string, ws: string | null, at = t) => db.prepare("INSERT INTO apps (id, name, public_key, secret_key, workspace_id, claim_token, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").run(id, id.toUpperCase(), `ya_pub_${id}`, `ya_sec_${id}`, ws, ws ? null : `claim_${id}`, at);
  const person = (app: string, ext: string) => db.prepare("INSERT INTO users (id, app_id, external_id, is_anon, created_at, last_seen_at) VALUES (?, ?, ?, 1, ?, ?)").run(`usr_${app}_${ext}`, app, ext, t, t);
  const app = new Hono<any>();
  app.onError((err, c) => ("getResponse" in err ? (err as any).getResponse() : (console.error(err), c.json({ error: String(err) }, 500))));
  app.route("/v1/auth", auth);
  app.route("/v1/dash", createDash(() => new Response("no")));
  const call = async (method: string, path: string, body?: object) => {
    const r = await app.request("http://localhost" + path, { method, headers: { cookie: `ya_session=${TOKEN}`, "content-type": "application/json" }, body: body && JSON.stringify(body) }, env, { waitUntil() {}, passThroughOnException() {} } as any);
    return { status: r.status, body: (await r.json()) as any };
  };
  const apps = () => db.prepare("SELECT id FROM apps WHERE workspace_id = 'ws' ORDER BY id").all().map((r: any) => r.id);
  return { db, env, addApp, person, call, apps };
}

test("a claim link says which app it's for, until it's used", async () => {
  const w = await world();
  w.addApp("plantpal", null);
  assert.deepEqual((await w.call("GET", "/v1/auth/claim?token=claim_plantpal")).body, { app: { name: "PLANTPAL", privateMode: false }, setup: { seen: false, asked: false, alerts: false, cli: false } });
  assert.equal((await w.call("GET", "/v1/auth/claim?token=nope")).status, 404);
  assert.equal((await w.call("GET", "/v1/auth/claim")).status, 404);
  const r = await w.call("POST", "/v1/dash/claim", { claimToken: "claim_plantpal", workspaceId: "ws" });
  assert.equal(r.status, 200);
  assert.equal(r.body.app.live, true);
  const again = await w.call("GET", "/v1/auth/claim?token=claim_plantpal");
  assert.equal(again.status, 409);
  assert.deepEqual(again.body, { error: "already_claimed", app: { id: "plantpal", name: "PLANTPAL" } });
  assert.equal((await w.call("POST", "/v1/dash/claim", { claimToken: "claim_plantpal", workspaceId: "ws" })).status, 409, "a used link can't move the app");
  w.db.prepare("DELETE FROM members").run();
  assert.deepEqual((await w.call("GET", "/v1/auth/claim?token=claim_plantpal")).body, { error: "already_claimed" }, "nobody else hears whose it is");
});

test("who can read it: the claim page shows what the app was made with, and only a choice changes it", async () => {
  const w = await world();
  const mode = (id: string) => (w.db.prepare("SELECT private_mode AS m FROM apps WHERE id = ?").get(id) as any).m;
  const made = async (body: object) => ((await (await signup.request("/signup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Plant Pal", ...body }) }, w.env)).json()) as any).claimUrl.split("token=")[1] as string;
  const page = async (token: string) => (await w.call("GET", `/v1/auth/claim?token=${token}`)).body.app.privateMode;
  w.db.prepare("UPDATE workspaces SET plan = 'studio', subscription_status = 'active'").run(); // room for all of these

  const quiet = await made({});
  assert.equal(await page(quiet), true, "an older CLI doesn't say, so only the team reads");
  assert.equal((await w.call("POST", "/v1/dash/claim", { claimToken: quiet, workspaceId: "ws" })).body.app.privateMode, true);

  const open = await made({ privateMode: false });
  assert.equal(await page(open), false);
  assert.equal((await w.call("POST", "/v1/dash/claim", { claimToken: open, workspaceId: "ws" })).body.app.privateMode, false, "an older page doesn't send a choice, so it stays");

  const changed = await made({});
  assert.equal((await w.call("POST", "/v1/dash/claim", { claimToken: changed, workspaceId: "ws", privateMode: false })).body.app.privateMode, false);

  // Apps from before this choice existed.
  w.addApp("older", null);
  assert.equal(await page("claim_older"), false);
  assert.equal((await w.call("POST", "/v1/dash/claim", { claimToken: "claim_older", workspaceId: "ws" })).status, 200);
  assert.equal(mode("older"), 0, "an app that was already here keeps what it has");

  const dash = async (body: object) => (await w.call("POST", "/v1/dash/workspaces/ws/apps", body)).body.app.privateMode;
  assert.equal(await dash({ name: "One" }), true);
  assert.equal(await dash({ name: "Two", privateMode: false }), false);
});

test("an empty app made on the website steps aside, but only when they say so", async () => {
  const w = await world();
  w.addApp("web", "ws", 1);
  w.addApp("real", null);
  w.person("real", "a:12345678-abcd");
  const asked = await w.call("POST", "/v1/dash/claim", { claimToken: "claim_real", workspaceId: "ws" });
  assert.equal(asked.status, 409);
  assert.deepEqual(asked.body, { error: "empty_app_in_the_way", empty: { id: "web", name: "WEB" } });
  assert.deepEqual(w.apps(), ["web"], "nothing moved yet");
  assert.equal((await w.call("POST", "/v1/dash/claim", { claimToken: "claim_real", workspaceId: "ws", replace: "something-else" })).status, 409);
  const done = await w.call("POST", "/v1/dash/claim", { claimToken: "claim_real", workspaceId: "ws", replace: "web" });
  assert.equal(done.status, 200);
  assert.deepEqual(w.apps(), ["real"]);
  assert.equal(done.body.app.live, true, "the one that's in use is the live one");
  assert.deepEqual(done.body.setup, { seen: true, asked: false, alerts: false, cli: false });
});

test("an app anyone has used is never offered up", async () => {
  for (const use of ["person", "request", "alert"] as const) {
    const w = await world();
    w.addApp("busy", "ws", 1);
    w.addApp("real", null);
    if (use === "person") w.person("busy", "a:12345678-abcd");
    if (use === "alert") w.db.prepare("INSERT INTO integrations (id, app_id, kind, config, created_at) VALUES ('i', 'busy', 'telegram', '{}', 1)").run();
    if (use === "request") {
      w.person("busy", "i:imported");
      w.db.prepare("INSERT INTO requests (id, app_id, author_id, title, created_at, updated_at, number) VALUES ('r', 'busy', 'usr_busy_i:imported', 'Dark mode', 1, 1, 1)").run();
    }
    const r = await w.call("POST", "/v1/dash/claim", { claimToken: "claim_real", workspaceId: "ws", replace: "busy" });
    assert.equal(r.status, 402, use);
    assert.equal(r.body.error, "app_limit_reached_free_plan");
    assert.deepEqual(w.apps(), ["busy"]);
  }
});

test("on the website first, then the claim: with room to spare nothing is swapped", async () => {
  const w = await world();
  w.db.prepare("UPDATE workspaces SET plan = 'solo', subscription_status = 'active' WHERE id = 'ws'").run();
  w.addApp("web", "ws", 1);
  w.addApp("real", null);
  assert.equal((await w.call("POST", "/v1/dash/claim", { claimToken: "claim_real", workspaceId: "ws" })).status, 200);
  assert.deepEqual(w.apps(), ["real", "web"]);
});

test("what counts as installed", async () => {
  const w = await world();
  w.addApp("one", "ws");
  const now = () => setupOf(w.env.DB, "one");
  assert.deepEqual(await now(), { seen: false, asked: false, alerts: false, cli: false });
  w.person("one", "a:youasked-doctor");
  w.person("one", "i:imported");
  w.person("one", "sys:reddit");
  assert.equal((await now()).seen, false, "the doctor, an import and Heard elsewhere aren't the widget");
  w.person("one", "u:42");
  assert.equal((await now()).seen, true);
  w.db.prepare("INSERT INTO integrations (id, app_id, kind, config, created_at) VALUES ('i', 'one', 'webhook', '{}', 1)").run();
  assert.equal((await now()).alerts, true);
  assert.equal((await now()).cli, false);
  w.db.prepare("INSERT INTO signups (id, app_id, ip, created_at) VALUES ('s', 'one', '', 1)").run();
  assert.equal((await now()).cli, true);
});

test("new apps from one address: a busy office gets through, a script doesn't, and we can see when it happens", async () => {
  const w = await world();
  const make = (ip: string) => signup.request("/signup", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": ip }, body: JSON.stringify({ name: "Plant Pal", kind: "vite", agent: "codex" }) }, w.env);
  for (let i = 0; i < 25; i++) assert.equal((await make("203.0.113.9")).status, 201);
  const no = await make("203.0.113.9");
  assert.equal(no.status, 429);
  assert.deepEqual(await no.json(), { error: "too_many_apps" });
  assert.equal((await make("203.0.113.10")).status, 201, "everyone else carries on");
  assert.deepEqual({ ...(w.db.prepare("SELECT what, n FROM counts WHERE step = 'limit'").get() as object) }, { what: "new-apps-address", n: 1 });
});
