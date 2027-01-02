import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyTab, popularPart } from "../src/empty";

test("with nothing open, what has shipped speaks for itself", () => {
  assert.equal(popularPart([], [1], false), "left out");
  assert.equal(popularPart([], [], false), "empty");
  assert.equal(popularPart([1], [1], false), "list");
});

test("nothing is said before it's known", () => {
  assert.equal(popularPart(null, [1], false), "loading");
  assert.equal(popularPart([], null, false), "loading");
  assert.equal(popularPart([1], null, false), "list");
  assert.equal(popularPart([], null, true), "empty");
});

test("an empty tab only says there are no requests when there never were any", () => {
  assert.equal(emptyTab("top", false)[0], "No requests yet");
  assert.deepEqual(emptyTab("new", true), ["No open requests", "See what's shipped, or ask for something new."]);
  assert.equal(emptyTab("top", undefined)[0], "No open requests");
  assert.equal(emptyTab("shipped", false)[0], "Nothing shipped yet");
});
