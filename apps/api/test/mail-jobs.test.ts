// Bundle with esbuild, run with node --test from apps/api. No external network.
// "Everyone who asked is told": what happens when there are more people than one run, one day or our provider can take.
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { readdirSync, readFileSync } from "node:fs";
import { linkRequests, setStatus, undoShip } from "../src/actions";
import { DAILY_CAP, emailShipped, resumeMail } from "../src/mail";

const DAY = 86_400_000;

function fixture(t: TestContext, people: number) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  for (const f of readdirSync("migrations").filter((x) => x.endsWith(".sql")).sort()) db.exec(readFileSync("migrations/" + f, "utf8"));
  // D1 takes ?1, ?2 and plain ?. Node's SQLite only binds plain ones by position, so spell them out in order.
  const q = (sql: string) => {
    const order: number[] = [];
    let top = 0;
    const st = db.prepare(sql.replace(/\?(\d*)/g, (_, n) => { const at = n ? Number(n) : top + 1; top = Math.max(top, at); order.push(at - 1); return "?"; }));
    const bound = (...a: any[]) => {
      const v = order.map((i) => a[i]);
      return {
        first: async () => st.get(...v) ?? null,
        all: async () => ({ results: st.all(...v) }),
        run: async () => ({ meta: { changes: Number(st.run(...v).changes) } }),
      };
    };
    return { bind: bound, first: () => bound().first(), all: () => bound().all(), run: () => bound().run() };
  };
  const DB = { prepare: q, batch: async (list: any[]) => { const out = []; for (const s of list) out.push(await s.run()); return out; } } as any;
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 11, 24, 3) });
  const now = Date.now();
  db.prepare("INSERT INTO apps (id, name, public_key, secret_key, always_live, created_at) VALUES ('app', 'Acme', 'ya_pub_1', 'x', 1, ?)").run(now);
  const user = db.prepare("INSERT INTO users (id, app_id, external_id, email, is_anon, created_at, last_seen_at) VALUES (?, 'app', ?, ?, 0, ?, 0)");
  const ask = (id: string, number: number, author: string, extra = "") => {
    db.prepare(`INSERT INTO requests (id, app_id, number, author_id, title, body, status, created_at, updated_at) VALUES (?, 'app', ?, ?, ?, '', 'open', ?, ?)`).run(id, number, author, "Dark mode" + extra, now, now);
  };
  for (let i = 0; i < people; i++) user.run("u" + i, "u:" + i, `p${i}@example.test`, now);
  ask("r1", 1, "u0");
  for (let i = 1; i < people; i++) db.prepare("INSERT INTO votes (request_id, user_id, created_at) VALUES ('r1', ?, ?)").run("u" + i, now);
  const got: string[] = [];
  const state = { ms: 0, status: 200 };
  t.mock.method(globalThis, "fetch", async (_: any, init: RequestInit) => {
    const req = _ instanceof Request ? _ : new Request(_, init);
    const body = JSON.parse(await req.text());
    t.mock.timers.setTime(Date.now() + state.ms);
    if (state.status !== 200) return new Response("busy", { status: state.status });
    got.push(body.Destination.ToAddresses[0]);
    return Response.json({});
  });
  const env = { DB, SES_ACCESS_KEY_ID: "x", SES_SECRET_ACCESS_KEY: "x", ADMIN_TOKEN: "x" } as any;
  const late: Promise<unknown>[] = [];
  const mail = { env, waitUntil: (p: Promise<unknown>) => void late.push(p) };
  const settle = async () => { while (late.length) await late.shift(); };
  const row = (id = "r1") => db.prepare("SELECT * FROM requests WHERE id = ?").get(id) as any;
  const jobs = () => (db.prepare("SELECT COUNT(*) AS n FROM mail_jobs").get() as any).n as number;
  const tick = async (minutes = 10) => { t.mock.timers.setTime(Date.now() + minutes * 60_000); await resumeMail(env); };
  return { db, DB, env, mail, settle, row, jobs, tick, got, state, ask };
}

test("a few people: everyone is told at once and nothing is left over", async (t) => {
  const f = fixture(t, 5);
  await setStatus(f.DB, f.row(), "shipped", null, f.mail);
  assert.equal(f.jobs(), 1, "saved in the same write that ships it");
  await f.settle();
  assert.deepEqual(f.got.sort(), ["p0", "p1", "p2", "p3", "p4"].map((p) => p + "@example.test"));
  assert.equal(f.jobs(), 0);
  await f.tick();
  assert.equal(f.got.length, 5, "nobody hears twice");
});

test("more than one run can reach: the timer carries on until everyone has been told, once each", async (t) => {
  const f = fixture(t, 250);
  f.state.ms = 300; // each send takes 0.3 s, so 20 seconds is about 66 people
  await setStatus(f.DB, f.row(), "shipped", null, f.mail);
  await f.settle();
  assert.ok(f.got.length > 40 && f.got.length < 100, `first run sent ${f.got.length}`);
  assert.equal(f.jobs(), 1);
  await f.tick();
  await f.tick();
  assert.equal(new Set(f.got).size, 250);
  assert.equal(f.got.length, 250);
  assert.equal(f.jobs(), 0);
});

test("past the day's limit the rest go out the next day", async (t) => {
  const f = fixture(t, DAILY_CAP + 50);
  await setStatus(f.DB, f.row(), "shipped", null, f.mail);
  await f.settle();
  await f.tick();
  assert.equal(f.got.length, DAILY_CAP);
  await f.tick(60);
  assert.equal(f.got.length, DAILY_CAP, "still the same day");
  assert.equal(f.jobs(), 1);
  t.mock.timers.setTime(Math.ceil(Date.now() / DAY) * DAY);
  await f.tick();
  assert.equal(new Set(f.got).size, DAILY_CAP + 50);
  assert.equal(f.got.length, DAILY_CAP + 50);
  assert.equal(f.jobs(), 0);
});

test("our email provider is down: tried again later", async (t) => {
  const f = fixture(t, 3);
  f.state.status = 503;
  await setStatus(f.DB, f.row(), "shipped", null, f.mail);
  await f.settle();
  assert.equal(f.got.length, 0);
  f.state.status = 200;
  await f.tick(40);
  assert.equal(new Set(f.got).size, 3);
  assert.equal(f.jobs(), 0);
});

test("an address our provider refuses isn't tried for ever", async (t) => {
  const f = fixture(t, 1);
  f.state.status = 400;
  await setStatus(f.DB, f.row(), "shipped", null, f.mail);
  await f.settle();
  assert.equal(f.jobs(), 0);
});

test("the worker dies before it sends anything: the timer still tells everyone", async (t) => {
  const f = fixture(t, 4);
  await setStatus(f.DB, f.row(), "shipped", null, { env: f.env, waitUntil: () => {} });
  assert.equal(f.got.length, 0);
  await f.tick();
  assert.equal(f.got.length, 4);
});

test("taken back before the rest went out: they aren't told", async (t) => {
  const f = fixture(t, 4);
  await setStatus(f.DB, f.row(), "shipped", null, { env: f.env, waitUntil: () => {} });
  await undoShip(f.DB, f.row(), "planned");
  await f.tick();
  assert.equal(f.got.length, 0);
  assert.equal(f.jobs(), 0);
});

test("private conversations filed under a request: each person hears about their own", async (t) => {
  const f = fixture(t, 3);
  f.db.prepare("DELETE FROM votes").run();
  for (const n of [1, 2]) {
    f.ask("c" + n, 10 + n, "u" + n, " please " + n);
    f.db.prepare("UPDATE requests SET private = 1 WHERE id = ?").run("c" + n);
  }
  await linkRequests(f.DB, f.row("c1"), f.row(), f.mail);
  await linkRequests(f.DB, f.row("c2"), f.row(), f.mail);
  f.state.ms = 25_000; // so slow that one email uses up the whole run
  await setStatus(f.DB, f.row(), "shipped", null, f.mail);
  await f.settle();
  assert.equal(f.got.length, 1);
  assert.ok(f.jobs() >= 1);
  await f.tick();
  assert.equal(new Set(f.got).size, 3);
  assert.equal(f.jobs(), 0);
});

test("a second run at the same moment doesn't send twice", async (t) => {
  const f = fixture(t, 30);
  f.db.prepare("UPDATE requests SET status = 'shipped' WHERE id = 'r1'").run();
  await Promise.all([emailShipped(f.env, f.row()), emailShipped(f.env, f.row())]);
  assert.equal(f.got.length, 30);
  assert.equal(new Set(f.got).size, 30);
});
