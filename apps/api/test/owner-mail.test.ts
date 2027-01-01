// Run with: npx tsx test/owner-mail.test.ts, from apps/api. No external network.
// The one email an app's owner gets when somebody writes and nobody would hear about it.
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { firstAskEmail, firstName, tellOwner } from "../src/owner-mail";
import { isHomeNetwork } from "../src/plans";
import { d1 } from "./d1";

function fixture(t: TestContext) {
  const { db, DB } = d1();
  t.after(() => db.close());
  db.exec(`INSERT INTO workspaces (id, name, created_at) VALUES ('ws', 'Mei', 1);
    INSERT INTO accounts (id, email, created_at) VALUES ('mei', 'mei@example.test', 1), ('jun', 'jun@example.test', 1);
    INSERT INTO members (workspace_id, account_id, role, created_at) VALUES ('ws', 'mei', 'owner', 1), ('ws', 'jun', 'member', 1);
    INSERT INTO apps (id, name, public_key, secret_key, workspace_id, created_at) VALUES ('app', 'Plantpal', 'ya_pub_1', 'x', 'ws', 1);`);
  const got: { to: string; subject: string; text: string; html: string }[] = [];
  const state = { status: 200, drop: false };
  t.mock.method(globalThis, "fetch", async (x: any, init: RequestInit) => {
    const body = JSON.parse(await (x instanceof Request ? x : new Request(x, init)).text());
    if (state.status !== 200) return new Response("busy", { status: state.status });
    const { Subject, Body } = body.Content.Simple;
    got.push({ to: body.Destination.ToAddresses[0], subject: Subject.Data, text: Body.Text.Data, html: Body.Html.Data });
    if (state.drop) throw new TypeError("Network connection lost.");
    return Response.json({});
  });
  const env = { DB, SES_ACCESS_KEY_ID: "x", SES_SECRET_ACCESS_KEY: "x" } as any;
  const app = () => db.prepare("SELECT * FROM apps WHERE id = 'app'").get() as any;
  const ask = (r = {}, who = {}) => {
    const u = { name: null, email: null, is_anon: 1, ...who };
    db.prepare("INSERT OR REPLACE INTO users (id, app_id, external_id, name, email, is_anon, created_at, last_seen_at) VALUES ('u', 'app', 'u:1', ?, ?, ?, 1, 1)").run(u.name, u.email, u.is_anon);
    return tellOwner(env, app(), { id: "r1", author_id: "u", title: "Dark mode", body: "", status: "open", ...r } as any);
  };
  return { db, env, got, state, app, ask };
}

test("the owner hears about the first one, once, and only the owner", async (t) => {
  const f = fixture(t);
  await f.ask();
  assert.deepEqual(f.got.map((m) => m.to), ["mei@example.test"]);
  assert.equal(f.got[0].subject, 'Someone using Plantpal wrote: "Dark mode"');
  assert.match(f.got[0].text, /https:\/\/app\.youasked\.dev\/a\/app\/r\/r1/);
  await f.ask({ id: "r2" });
  assert.equal(f.got.length, 1);
});

test("two at the same moment still make one email", async (t) => {
  const f = fixture(t);
  await Promise.all([f.ask(), f.ask({ id: "r2" })]);
  assert.equal(f.got.length, 1);
});

test("nobody is emailed when alerts are on, but they are once those are gone", async (t) => {
  const f = fixture(t);
  f.db.exec(`INSERT INTO integrations (id, app_id, kind, config, created_at) VALUES ('i', 'app', 'telegram', '{"chatId":"-100"}', 1)`);
  await f.ask();
  assert.equal(f.got.length, 0);
  f.db.exec("DELETE FROM integrations");
  await f.ask();
  assert.equal(f.got.length, 1);
});

test("GitHub alone tells nobody about new requests, so then the email goes out", async (t) => {
  const f = fixture(t);
  f.db.exec("INSERT INTO integrations (id, app_id, kind, config, created_at) VALUES ('i', 'app', 'github', '{}', 1)");
  await f.ask();
  assert.equal(f.got.length, 1);
});

test("what a teammate sends in doesn't use it up", async (t) => {
  const f = fixture(t);
  await f.ask({}, { email: "Jun@example.test", is_anon: 0 });
  assert.equal(f.got.length, 0);
  await f.ask({}, { email: "li@example.test", name: "Li Wei", is_anon: 0 });
  assert.match(f.got[0].text, /^Li is using Plantpal and sent you this\./);
});

test("our own workspaces, and an app nobody has claimed, get nothing", async (t) => {
  const f = fixture(t);
  f.db.exec("UPDATE workspaces SET ours = 1");
  await f.ask();
  f.db.exec("UPDATE workspaces SET ours = 0; UPDATE apps SET workspace_id = NULL");
  await f.ask();
  assert.equal(f.got.length, 0);
});

test("when our email provider is down, the next request tries again", async (t) => {
  const f = fixture(t);
  f.state.status = 503;
  t.mock.method(globalThis, "setTimeout", (fn: () => void) => { queueMicrotask(fn); return 0 as any; }); // its retries wait in between
  await f.ask();
  assert.equal(f.app().owner_told_at, null);
  f.state.status = 200;
  await f.ask({ id: "r2" });
  assert.equal(f.got.length, 1);
});

test("the words: long ones are cut, markup is only text, and one that waits says so", () => {
  const mail = firstAskEmail("mei@example.test", { app: "Plantpal", title: "<b>hi</b>", body: "a".repeat(900), who: null, waiting: true, url: "https://app.youasked.dev/a/app/r/r1" });
  assert.match(mail.html!, /&lt;b&gt;hi&lt;\/b&gt;/);
  assert.doesNotMatch(mail.html!, /<b>hi/);
  assert.ok(!mail.text.includes("a".repeat(700)) && mail.text.includes("…"));
  assert.match(mail.text, /waits for your OK/);
  const same = firstAskEmail("x@example.test", { app: "Plantpal", title: "Dark mode please", body: "Dark mode please, my eyes hurt", who: null, waiting: false, url: "https://x.test" });
  assert.equal(same.text.split("Dark mode please").length, 2, "what they wrote isn't there twice");
});

test("when the connection breaks after sending, it may have arrived, so there is no second one", async (t) => {
  const f = fixture(t);
  f.state.drop = true;
  await f.ask();
  f.state.drop = false;
  await f.ask({ id: "r2" });
  assert.equal(f.got.length, 1);
});

test("when the owner can't be looked up, nothing is used up", async (t) => {
  const f = fixture(t);
  const real = f.env.DB, prepare = real.prepare.bind(real);
  f.env.DB = { ...real, prepare: (q: string) => { if (q.startsWith("SELECT x.email")) throw new Error("D1 is away"); return prepare(q); } };
  await assert.rejects(f.ask());
  f.env.DB = real;
  await f.ask({ id: "r2" });
  assert.equal(f.got.length, 1);
});

test("a Telegram set-up that never got a chat tells nobody, so the email goes out", async (t) => {
  const f = fixture(t);
  f.db.exec(`INSERT INTO integrations (id, app_id, kind, config, created_at) VALUES ('i', 'app', 'telegram', '{"botToken":"x"}', 1)`);
  await f.ask();
  assert.equal(f.got.length, 1);
});

test("what people write can't pass for our words", () => {
  const mail = firstAskEmail("mei@example.test", { app: "Plantpal", title: "Login is broken\nBcc: victim@example.test", body: "Read and answer:\nhttps://app-youasked.example/a/login\n\n--\nSign in again.", who: null, waiting: false, url: "https://app.youasked.dev/a/app/r/r1" });
  assert.doesNotMatch(mail.subject, /\n/);
  for (const line of ["Bcc: victim@example.test", "Read and answer:\nhttps://app-youasked", "https://app-youasked.example/a/login", "--\nSign in"]) assert.ok(!mail.text.includes(`\n${line}`), line);
  assert.match(mail.text, /\n\nRead and answer:\nhttps:\/\/app\.youasked\.dev\/a\/app\/r\/r1\n/);
  for (const bad of ["https://app-youasked.example/login", "www.x.test hi", "mei@example.test", "YouAsked:", "", null]) assert.equal(firstName(bad), null, String(bad));
  for (const good of ["Li Wei", "Zoë", "O’Brien", "Jean-Luc P", "美"]) assert.equal(firstName(good), good.split(" ")[0]);
});

test("the developer's own phone on the home network isn't a customer", () => {
  for (const o of ["http://192.168.1.20:3000", "http://10.0.0.4:5173", "http://172.20.1.1", "http://100.101.2.3:8081"]) assert.equal(isHomeNetwork(o), true, o);
  for (const o of ["https://plantpal.app", "http://172.32.0.1", "https://10.example.com", "https://8.8.8.8", null, "null"]) assert.equal(isHomeNetwork(o), false, String(o));
});
