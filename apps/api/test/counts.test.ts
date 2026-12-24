// Bundle with esbuild, run with node --test from apps/api.
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { test } from "node:test";
import { readdirSync, readFileSync } from "node:fs";
import { count, countDay, isTeam } from "../src/counts";

const db = new DatabaseSync(":memory:");
for (const f of readdirSync("migrations").filter((x) => x.endsWith(".sql")).sort()) db.exec(readFileSync("migrations/" + f, "utf8"));
const env = { DB: { prepare: (sql: string) => ({ bind: (...a: any[]) => ({ run: async () => db.prepare(sql).run(...a) }) }) } } as any;

test("totals add up by day, and only tidy, known words get in", async () => {
  await count(env, "visit", "google");
  await count(env, "visit", "google");
  await count(env, "page", "/docs/nextjs", "claude");
  await count(env, "email", "someone"); // not a step
  await count(env, "page", "/x?email=a@b.co", "claude"); // an address can't get in
  await count(env, "page", "/<script>", "person");
  assert.deepEqual(
    db.prepare("SELECT step, what, who, n FROM counts ORDER BY step").all().map((r) => ({ ...r })),
    [{ step: "page", what: "/docs/nextjs", who: "claude", n: 1 }, { step: "visit", what: "google", who: "person", n: 2 }],
  );
});

test("the day is Singapore's", () => {
  assert.equal(countDay(Date.UTC(2026, 11, 24, 15, 59)), "2026-12-24");
  assert.equal(countDay(Date.UTC(2026, 11, 24, 16, 0)), "2026-12-25");
});

test("a broken database never reaches the visitor", async () => {
  await count({ DB: { prepare: () => { throw new Error("down"); } } } as any, "visit", "google");
});

test("our own team", () => {
  assert.equal(isTeam("a=1; ya_team=1; b=2"), true);
  assert.equal(isTeam(undefined), false);
});
