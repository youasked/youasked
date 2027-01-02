// Bundle with esbuild, run with node --test from apps/api.
// Someone who found us inside an assistant: connected, signed in, and no app yet. The assistant takes them the rest of the way.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test, type TestContext } from "node:test";
import { Hono } from "hono";
import { sha256Hex } from "../src/auth";
import { createMcp } from "../src/mcp";
import { BUILT_WITH, setupCode } from "../src/setup-code";
import { d1 } from "./d1";

const API = "https://api.youasked.dev";

async function world(t: TestContext) {
  const { db, DB } = d1();
  t.after(() => db.close());
  const env = { API_URL: API, DASHBOARD_URL: "https://app.youasked.dev", DB } as any;
  const app = new Hono<any>();
  app.route("/", createMcp(() => Response.json({ requests: [] })));
  const now = Date.now();
  db.prepare("INSERT INTO oauth_clients (id, name, redirect_uris, created_at) VALUES ('cl', 'ChatGPT', '[]', ?)").run(now);

  /** A connected person with a workspace of their own. */
  const person = async (id: string, ws: Record<string, string | number> = {}) => {
    db.prepare("INSERT INTO accounts (id, email, created_at) VALUES (?, ?, ?)").run(id, `${id}@example.com`, now);
    if (ws !== null) workspace(`ws_${id}`, id, "owner", ws);
    const token = `yamcp_at_${(await sha256Hex(id)).slice(0, 64)}`;
    db.prepare("INSERT INTO oauth_grants (id, account_id, client_id, resource, created_at) VALUES (?, ?, 'cl', ?, ?)").run(`g_${id}`, id, `${API}/mcp`, now);
    db.prepare("INSERT INTO oauth_tokens (token_hash, kind, grant_id, expires_at, created_at) VALUES (?, 'access', ?, ?, ?)").run(await sha256Hex(token), `g_${id}`, now + 9e6, now);
    const rpc = async (method: string, params: object) => {
      const r = await app.request(`${API}/mcp`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }, env, { waitUntil() {}, passThroughOnException() {} } as any);
      assert.equal(r.status, 200);
      return ((await r.json()) as any).result;
    };
    return {
      rpc,
      call: async (name: string, args: object = {}) => {
        const r = await rpc("tools/call", { name, arguments: args });
        return { text: r.content.map((c: any) => c.text).join("\n") as string, isError: Boolean(r.isError) };
      },
    };
  };
  const workspace = (id: string, account: string, role: string, ws: Record<string, string | number> = {}) => {
    db.prepare("INSERT OR IGNORE INTO workspaces (id, name, created_at, plan, subscription_status, ours) VALUES (?, ?, ?, ?, ?, ?)").run(id, `${id} workspace`, now, ws.plan ?? null, ws.plan ? "active" : null, ws.ours ?? 0);
    db.prepare("INSERT INTO members (workspace_id, account_id, role, created_at) VALUES (?, ?, ?, ?)").run(id, account, role, now);
  };
  const apps = (ws: string) => db.prepare("SELECT name FROM apps WHERE workspace_id = ? ORDER BY created_at, id").all(ws).map((r: any) => r.name);
  /** Somebody opened the app with the widget in it, and maybe asked for something. */
  const opened = (name: string, asked = false) => {
    const id = (db.prepare("SELECT id FROM apps WHERE name = ?").get(name) as any).id;
    db.prepare("INSERT INTO users (id, app_id, external_id, is_anon, created_at, last_seen_at) VALUES (?, ?, 'a:visitor', 1, ?, ?)").run(`usr_${id}`, id, now, now);
    if (asked) db.prepare("INSERT INTO requests (id, app_id, number, author_id, title, body, status, created_at, updated_at) VALUES (?, ?, 1, ?, 'Dark mode', '', 'open', ?, ?)").run(`req_${id}`, id, `usr_${id}`, now, now);
  };
  const counted = (step: string) => db.prepare("SELECT what, who, n FROM counts WHERE step = ? ORDER BY rowid").all(step).map((r: any) => `${r.what} ${r.who} ${r.n}`);
  return { db, person, workspace, apps, opened, counted };
}
const STRANGERS = /written by end users/;

test("from no app to a working widget, without leaving the chat", async (t) => {
  const w = await world(t);
  const mei = await w.person("mei");
  for (const [tool, args] of [["list_apps", {}], ["catch_up", {}], ["list_requests", {}], ["search", { query: "dark mode" }], ["check_setup", {}]] as const) {
    assert.match((await mei.call(tool, args)).text, /no apps yet\. create_app makes one/, tool);
  }

  const made = await mei.call("create_app", { name: " Plantpal ", built_with: "nextjs" });
  assert.equal(made.isError, false);
  assert.deepEqual(w.apps("ws_mei"), ["Plantpal"]);
  const key = (w.db.prepare("SELECT public_key FROM apps").get() as any).public_key;
  assert.match(made.text, /^Made Plantpal in YouAsked \(id app_\w+\), for mei@example\.com\. It's live/);
  assert.ok(made.text.includes(`npx youasked init --key ${key}`));
  assert.ok(made.text.includes(`<YouAsked appKey="${key}">{children}</YouAsked>`));
  assert.doesNotMatch(made.text, /ya_sec_/);
  assert.doesNotMatch(made.text, STRANGERS, "nothing in it came from a stranger");
  assert.deepEqual(w.counted("connect"), ["app chatgpt 1"]);

  assert.match((await mei.call("check_setup")).text, /^Not yet: nobody has opened Plantpal/);
  w.opened("Plantpal");
  assert.match((await mei.call("check_setup")).text, /^YouAsked is working in Plantpal: .*Nobody has asked for anything yet/);
});

test("who can read what people write: asked for, or picked and said out loud", async (t) => {
  const w = await world(t);
  const mei = await w.person("mei", { plan: "studio" });
  const mode = (name: string) => (w.db.prepare("SELECT private_mode AS m FROM apps WHERE name = ?").get(name) as any).m;
  const quiet = (await mei.call("create_app", { name: "Plantpal" })).text;
  assert.equal(mode("Plantpal"), 1);
  assert.match(quiet, /Who can read what people write: only the team\..*Nobody chose this, so tell the person\. They can change it at https:\/\/app\.youasked\.dev\/a\/app_\w+\/settings/);
  const open = (await mei.call("create_app", { name: "Board", who_can_read: "everyone" })).text;
  assert.equal(mode("Board"), 0);
  assert.match(open, /Who can read what people write: everyone\./);
  assert.doesNotMatch(open, /Nobody chose this/);
  assert.match((await mei.call("create_app", { name: "board", who_can_read: "only_you" })).text, /already in YouAsked.*Nothing was changed\.[^]*everyone\..*That's how this app was already/);
  assert.equal(mode("Board"), 0, "an app that's here is never switched");
  assert.equal((await mei.call("create_app", { name: "Nope", who_can_read: "friends" })).isError, true);
});

test("asked twice, it finds the same app", async (t) => {
  const w = await world(t);
  const mei = await w.person("mei");
  await mei.call("create_app", { name: "Plantpal" });
  const again = await mei.call("create_app", { name: "plantpal", built_with: "web" });
  assert.match(again.text, /^Plantpal is already in YouAsked .*Nothing was changed/);
  assert.match(again.text, /cdn\.jsdelivr\.net/);
  assert.deepEqual(w.apps("ws_mei"), ["Plantpal"]);
  assert.deepEqual(w.counted("connect"), ["app chatgpt 1"], "counted once");
});

test("no room for another: an unused app is offered, a used one stays put", async (t) => {
  const w = await world(t);
  const mei = await w.person("mei");
  await mei.call("create_app", { name: "My app" });
  const spare = await mei.call("create_app", { name: "Plantpal", built_with: "android" });
  assert.equal(spare.isError, false);
  assert.match(spare.text, /^Nothing new was made: mei@example\.com already has My app .*nobody has used yet.*Use that one for Plantpal/);
  assert.match(spare.text, /YouAskedHost\(appName = "Plantpal"\)/);
  assert.deepEqual(w.apps("ws_mei"), ["My app"], "its name is theirs to change");
  assert.deepEqual(w.counted("limit"), []);

  w.opened("My app", true);
  const full = await mei.call("create_app", { name: "Plantpal" });
  assert.equal(full.isError, true);
  assert.match(full.text, /app limit is reached \(My app\).*nothing was made.*npx youasked init/);
  assert.doesNotMatch(full.text, /\$|checkout|upgrade/i);
  assert.deepEqual(w.apps("ws_mei"), ["My app"]);
  assert.deepEqual(w.counted("limit"), ["apps-free person 1"]);
});

test("a plan with room makes a second app, and never swaps one for another", async (t) => {
  const w = await world(t);
  const mei = await w.person("mei", { plan: "solo" });
  for (const name of ["One", "Two", "Three"]) assert.match((await mei.call("create_app", { name })).text, new RegExp(`^Made ${name} `));
  assert.match((await mei.call("create_app", { name: "Four" })).text, /^Nothing new was made/);
  assert.equal(w.apps("ws_mei").length, 3);
});

test("whose workspace it goes in", async (t) => {
  const w = await world(t);
  const [mei, sam] = [await w.person("mei"), await w.person("sam")];
  w.workspace("ws_mei", "sam", "admin");
  await sam.call("create_app", { name: "Sam's app" });
  assert.deepEqual([w.apps("ws_sam"), w.apps("ws_mei")], [["Sam's app"], []], "their own before one they help run");

  w.db.prepare("DELETE FROM members WHERE account_id = 'sam' AND workspace_id = 'ws_sam'").run();
  w.db.prepare("UPDATE members SET role = 'member' WHERE account_id = 'sam'").run();
  const no = await sam.call("create_app", { name: "Another" });
  assert.equal(no.isError, true);
  assert.match(no.text, /can answer requests in ws_mei workspace but not add apps there/);
  assert.deepEqual(w.apps("ws_mei"), []);

  const other = (w.db.prepare("SELECT id FROM apps WHERE name = 'Sam''s app'").get() as any).id;
  await mei.call("create_app", { name: "Mei's" });
  assert.match((await mei.call("check_setup", { app: other })).text, /^No app matches that/, "nobody can look at someone else's app");
});

test("our own workspaces stay out of the numbers", async (t) => {
  const w = await world(t);
  await (await w.person("us", { ours: 1 })).call("create_app", { name: "Demo" });
  assert.deepEqual(w.counted("connect"), []);
});

test("names and arguments that don't work say why", async (t) => {
  const w = await world(t);
  const mei = await w.person("mei");
  for (const [args, why] of [[{}, /2 to 80 characters/], [{ name: "!!" }, /2 to 80 characters/], [{ name: "https://plantpal.app" }, /web address/], [{ name: "Plantpal", built_with: "cobol" }, /built_with must be one of: nextjs, react/]] as const) {
    const r = await mei.call("create_app", args);
    assert.equal(r.isError, true);
    assert.match(r.text, why);
  }
  assert.deepEqual(w.apps("ws_mei"), []);
});

test("is it working: test mode, requests and alerts", async (t) => {
  const w = await world(t);
  const mei = await w.person("mei");
  await mei.call("create_app", { name: "First" });
  w.opened("First", true);
  const first = (await mei.call("check_setup")).text;
  assert.match(first, /people have asked for things\. list_requests shows them/);
  assert.match(first, /It's live/);
  assert.match(first, /app\.youasked\.dev\/a\/app_\w+\/integrations/);
  assert.doesNotMatch(first, /npx youasked/, "no code once it works");
  assert.match((await mei.call("check_setup", { built_with: "ios" })).text, /\.youAsked\(\)/, "unless it's asked for");

  // An app moved in from elsewhere, one more than the free plan has room for.
  w.db.prepare("INSERT INTO apps (id, name, public_key, secret_key, workspace_id, created_at) VALUES ('app_2', 'Second', 'ya_pub_2', 'ya_sec_2', 'ws_mei', ?)").run(Date.now() + 5);
  w.db.prepare("INSERT INTO integrations (id, app_id, kind, config, created_at) VALUES ('int_1', 'app_2', 'telegram', '{}', 1)").run();
  const second = (await mei.call("check_setup", { app: "second" })).text;
  assert.match(second, /It's in test mode: it shows on localhost/);
  assert.match(second, /announced in a chat/);
  assert.match((await mei.call("check_setup")).text, /more than one app/);
});

test("what assistants read about each tool", async (t) => {
  const w = await world(t);
  const { tools } = await (await w.person("mei")).rpc("tools/list", {});
  assert.deepEqual(tools.slice(0, 2).map((x: any) => x.name), ["create_app", "check_setup"]);
  for (const tool of tools) {
    assert.ok(tool.title && tool.annotations.title === tool.title, tool.name);
    assert.equal(typeof tool.annotations.readOnlyHint, "boolean");
    assert.equal(typeof tool.annotations.destructiveHint, "boolean");
    assert.doesNotMatch(tool.description, /\$|pricing|discount|trial/i, `${tool.name}: the directories refuse prices and offers`);
  }
  const make = tools[0];
  assert.deepEqual([make.annotations.readOnlyHint, make.annotations.destructiveHint, make.annotations.idempotentHint], [false, false, true]);
  assert.match((await (await w.person("sam")).rpc("initialize", {})).instructions, /create_app makes it and gives the code/);
});

test("the code is the code in the guides", () => {
  const plain = (s: string) => s.replace(/\{(process|import\.meta)\.env\.\w+!?\}/g, '"KEY"').replace(/ya_pub_…/g, "KEY").replace(/"Acme"/g, '"Plantpal"').replace(/\s+/g, " ");
  // Lines that are a sentence around the code rather than the code.
  const code = (line: string) => line.replace(/^\d\. .*?: ?(?=\S)/, "").trim();
  for (const kind of BUILT_WITH) {
    const page = plain(readFileSync(`../site/src/docs/pages/${kind}.md`, "utf8"));
    const lines = setupCode("KEY", "Plantpal", kind).split("\n").slice(1);
    const checked = lines.map(code).filter((l) => /[<({]|^import |\.youAsked/.test(l) && !/^(With|It installs|Or |The code|One tag|Guide|\d\.)/.test(l) && !/^\(|around|inside/.test(l));
    assert.ok(checked.length >= 2, `${kind}: found ${checked.length} lines of code`);
    for (const line of checked) assert.ok(page.includes(plain(line)), `${kind}.md doesn't have: ${line}`);
    assert.ok(setupCode("KEY", "Plantpal", kind).includes(`https://youasked.dev/docs/${kind}`));
    for (const [version] of setupCode("KEY", "Plantpal", kind).matchAll(/\d+\.\d+\.\d+/g)) assert.ok(page.includes(version), `${kind}.md is on another version than ${version}`);
  }
  assert.match(setupCode("KEY", 'Cash$flow "Pro"', "android"), /appName = "Cash\\\$flow \\"Pro\\""/, "a dollar sign or a quote in the name is still a Kotlin string");
});
