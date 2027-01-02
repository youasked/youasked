// Who opened the app on a quiet day. Run from apps/api: npx tsx --test test/opened.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { openedSince } from "../src/setup";
import { d1 } from "./d1";

const H = 3_600_000;
const now = Date.now();
const since = now - 30 * H;

function world() {
  const { db, DB } = d1();
  db.prepare("INSERT INTO accounts (id, email, created_at) VALUES ('acc', 'Sam@Example.com', 1)").run();
  db.prepare("INSERT INTO workspaces (id, name, created_at) VALUES ('ws', 'Sam', 1)").run();
  db.prepare("INSERT INTO members (workspace_id, account_id, role, created_at) VALUES ('ws', 'acc', 'owner', 1)").run();
  const app = (id: string, o: { claimed?: number | null; live?: number | null; nudge?: string | null } = {}) =>
    db.prepare("INSERT INTO apps (id, name, public_key, secret_key, workspace_id, created_at, claimed_at, live_at, nudge) VALUES (?, ?, ?, ?, 'ws', 1, ?, ?, ?)")
      .run(id, id, `pk_${id}`, `sk_${id}`, o.claimed === undefined ? now - 100 * H : o.claimed, o.live === undefined ? now - 90 * H : o.live, o.nudge ?? null);
  let n = 0;
  const person = (appId: string, seen: number, o: { ext?: string; first?: number; email?: string } = {}) =>
    db.prepare("INSERT INTO users (id, app_id, external_id, email, is_anon, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(`u${++n}`, appId, o.ext ?? `a:device-${n}`, o.email ?? null, o.ext?.startsWith("u:") ? 0 : 1, o.first ?? seen, seen);
  return { db, app, person, count: async (id: string, from = since) => (await openedSince(DB, id, from)).people, opened: (id: string) => openedSince(DB, id, since) };
}

test("nobody, one and many, each app on its own", async () => {
  const w = world();
  for (const id of ["none", "one", "many"]) w.app(id);
  w.person("one", now - H);
  for (let i = 0; i < 14; i++) w.person("many", now - i * H);
  assert.deepEqual([await w.count("none"), await w.count("one"), await w.count("many")], [0, 1, 14]);
});

test("the moment asked for is the line, and someone who comes back counts once", async () => {
  const w = world();
  w.app("a");
  w.person("a", since - 1);
  assert.equal(await w.count("a"), 0);
  w.person("a", since);
  w.person("a", now, { first: now - 80 * H });
  assert.equal(await w.count("a"), 2);
});

test("the doctor, an import's people and a teammate signed in with their own address don't count", async () => {
  const w = world();
  w.app("a");
  w.person("a", now, { ext: "a:youasked-doctor" });
  w.person("a", now, { ext: "import:canny:12" });
  w.person("a", now, { ext: "u:1", email: "sam@example.com" });
  assert.equal(await w.count("a"), 0);
  w.person("a", now, { ext: "u:2", email: "ana@example.com" });
  assert.equal(await w.count("a"), 1);
});

test("the maker's tries on localhost, from before the app was live, don't count even when they come back", async () => {
  const w = world();
  w.app("a", { live: now - 20 * H });
  w.person("a", now - H, { first: now - 25 * H });
  assert.equal(await w.count("a"), 0);
  // The very first visitor is saved at the same moment as the date itself.
  w.person("a", now - H, { first: now - 20 * H - 40 });
  assert.equal(await w.count("a"), 1);
});

test("a quiet day still says when the last visit was, without the maker's own", async () => {
  const w = world();
  w.app("a", { live: now - 80 * H });
  assert.deepEqual(await w.opened("a"), { people: 0, liveSince: now - 80 * H, last: null, message: false, mail: true });
  w.person("a", now - 75 * H);
  w.person("a", now - 78 * H);
  w.person("a", now - H, { first: now - 90 * H });
  assert.deepEqual(await w.opened("a"), { people: 0, liveSince: now - 80 * H, last: now - 75 * H, message: false, mail: true });
});

test("never opened outside localhost: nobody, and it says so", async () => {
  const w = world();
  w.app("a", { live: null });
  w.person("a", now);
  assert.deepEqual(await w.opened("a"), { people: 0, liveSince: null, last: null, message: false, mail: true });
});

test("an app from before we kept the date keeps the people it already had", async () => {
  const w = world();
  w.app("old", { claimed: null, live: now - 20 * H });
  w.person("old", now - H, { first: now - 2000 * H });
  assert.equal(await w.count("old"), 1);
});

test("says whether the message in the corner is on", async () => {
  const w = world();
  w.app("off");
  w.app("on", { nudge: "{}" });
  assert.equal((await w.opened("off")).message, false);
  assert.equal((await w.opened("on")).message, true);
});

test("the email about a first message is only promised while it's still to come", async () => {
  const w = world();
  w.app("new");
  w.app("told");
  w.db.prepare("UPDATE apps SET owner_told_at = 5 WHERE id = 'told'").run();
  assert.equal((await w.opened("new")).mail, true);
  assert.equal((await w.opened("told")).mail, false);
});
