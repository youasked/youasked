import assert from "node:assert/strict";
import { test } from "node:test";
import { boardPage } from "../worker/board";

const app = (shipped: number) => ({ name: "Acme", slug: "acme", description: "", counts: { requests: shipped, votes: shipped, open: 0, planned: 0, in_progress: 0, shipped } }) as unknown as Parameters<typeof boardPage>[1];
const top = (shipped: number) => JSON.stringify(boardPage("https://x.test", app(shipped), "top", { requests: [] }));

test("a public board with nothing open doesn't say nobody has asked when things have shipped", () => {
  assert.match(top(3), /No open requests/);
  assert.doesNotMatch(top(3), /No requests yet/);
  assert.match(top(0), /No requests yet/);
});
