// Run with: npx tsx --test apps/api/test/forget.test.ts
// Counters that stop abuse hold network addresses, and we say they're gone within a few hours.
import assert from "node:assert/strict";
import { test } from "node:test";
import { forgetCounts, overLimit, tooManyHere } from "../src/spam";
import { d1 } from "./d1";

test("counts are forgotten after a few hours, and the daily email cap isn't", async (t) => {
  const { db: file, DB: db } = d1();
  t.after(() => file.close());
  const hour = Math.floor(Date.now() / 3_600_000), day = Math.floor(Date.now() / 86_400_000);
  const put = (key: string, bucket: number) => db.prepare("INSERT INTO rate_limits (key, bucket, n) VALUES (?, ?, 1)").bind(key, bucket).run();
  await put("vote:app_1:203.0.113.9", hour - 3);
  await put("mail:app_1", day);
  await put("mail:app_2", day - 3);
  await overLimit(db, "vote:app_1:203.0.113.9", 5);
  await forgetCounts(db);
  const { results } = await db.prepare("SELECT key, bucket FROM rate_limits ORDER BY key").all();
  assert.deepEqual(results.map((r: { key: string; bucket: number }) => [r.key, r.bucket]), [["mail:app_1", day], ["vote:app_1:203.0.113.9", hour]]);
});

test("a search is counted without a database", () => {
  assert.deepEqual([1, 2, 3].map(() => tooManyHere("similar:198.51.100.1", 2)), [false, false, true]);
  assert.equal(tooManyHere("similar:198.51.100.2", 2), false);
});
