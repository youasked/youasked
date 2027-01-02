// Run: npx tsx --test test/*.test.ts
import assert from "node:assert/strict";
import test from "node:test";
import { aboutSame, coveredBy, firstNotice, withoutAsked } from "../src/ask";
import type { Notice, WhatsNew } from "../src/client";

const n = (id: string, requestId: string, kind: string, ask?: boolean): Notice => ({ id, requestId, kind, ask, title: "", shipNote: null, reply: null });
const news = (...ids: string[]): WhatsNew => ({ total: ids.length + 2, items: ids.map((id) => ({ id, title: "", shipNote: null, shippedAt: 1, mine: true })) });

test("a question goes before everything else", () => {
  const all = [n("1", "a", "reply"), n("2", "b", "shipped"), n("3", "c", "shipped", true)];
  assert.equal(firstNotice(all, null)?.id, "3");
  assert.equal(firstNotice(all.slice(0, 2), null)?.id, "2");
  assert.equal(firstNotice(all.slice(0, 1), null)?.id, "1");
  assert.equal(firstNotice([], null), undefined);
});

test("what's new never hides a question", () => {
  assert.equal(coveredBy(news("a"), n("1", "a", "shipped")), true);
  assert.equal(coveredBy(news("a"), n("1", "a", "shipped", true)), false);
  assert.equal(firstNotice([n("1", "a", "shipped", true)], news("a"))?.id, "1");
});

test("a fix they're asked about isn't told again under what's new", () => {
  const left = withoutAsked(news("a", "b"), [n("1", "a", "shipped", true)]);
  assert.deepEqual(left?.items.map((i) => i.id), ["b"]);
  assert.equal(left?.total, 3);
  assert.equal(withoutAsked(news("a"), [n("1", "a", "shipped", true)]), null);
  assert.equal(withoutAsked(news("a"), [n("1", "a", "shipped")])?.items.length, 1);
  assert.equal(withoutAsked(null, []), null);
});

test("an answer clears everything about that request and nothing else", () => {
  const all = [n("1", "a", "reply"), n("2", "a", "shipped", true), n("3", "b", "reply")];
  assert.deepEqual(aboutSame(all, all[1]), ["1", "2"]);
});
