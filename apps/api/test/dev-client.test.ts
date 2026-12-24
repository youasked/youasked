// Who an app in test mode answers.
import assert from "node:assert/strict";
import { test } from "node:test";
import { isDevClient } from "../src/plans";

const from = (headers: Record<string, string>) => isDevClient(new Headers(headers));

test("test mode answers local pages, files opened with a double-click, Electron apps and dev builds, and nobody else", () => {
  for (const origin of ["http://localhost:3000", "https://localhost", "http://127.0.0.1:8000", "http://[::1]:5173", "http://shop.localhost", "http://mac.local:3000", "null", "file://"]) assert.equal(from({ origin }), true, origin);
  for (const origin of ["https://example.com", "https://localhost.example.com", "https://notlocalhost", "file.example", "file://example.com", "nullable.com"]) assert.equal(from({ origin }), false, origin);
  assert.equal(from({ "x-youasked-dev": "1" }), true);
  assert.equal(from({ origin: "https://example.com", "x-youasked-dev": "1" }), false);
  assert.equal(from({}), false);
});
