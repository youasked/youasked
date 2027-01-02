import assert from "node:assert/strict";
import { test } from "node:test";
import { keepTyped } from "../src/typed";

const none = { name: "", intro: "" };

test("turning a switch on doesn't wipe words that aren't saved yet", () => {
  assert.deepEqual(keepTyped({ name: "Tom", intro: "I made this" }, none, none), { name: "Tom", intro: "I made this" });
});

test("the first load fills in what was saved, and a save keeps it", () => {
  assert.deepEqual(keepTyped(none, none, { name: "Tom", intro: "Hi" }), { name: "Tom", intro: "Hi" });
  assert.deepEqual(keepTyped({ name: "Tom", intro: "Hi!" }, { name: "Tom", intro: "Hi" }, { name: "Tom", intro: "Hi!" }), { name: "Tom", intro: "Hi!" });
});

test("only the words they changed stay, when somebody else saved others", () => {
  assert.deepEqual(keepTyped({ name: "Tom", intro: "My draft" }, { name: "Tom", intro: "Hi" }, { name: "Thomas", intro: "Hi" }), { name: "Thomas", intro: "My draft" });
});
