// Run with: npx tsx apps/api/test/review-password.test.ts
// The store reviewer's password check accepts the new PBKDF2 format and, until the secret is swapped, the old one.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, timingSafeEqual } from "node:crypto";

// Workers has crypto.subtle.timingSafeEqual; Node doesn't.
(crypto.subtle as unknown as { timingSafeEqual: (a: ArrayBufferView, b: ArrayBufferView) => boolean }).timingSafeEqual = (a, b) =>
  timingSafeEqual(Buffer.from(a.buffer, a.byteOffset, a.byteLength), Buffer.from(b.buffer, b.byteOffset, b.byteLength));
const { checkReviewPassword } = await import("../src/auth");

const pw = "a-long-test-password";
const pbkdf2 = execFileSync("node", ["scripts/review-hash.mjs"], { env: { ...process.env, REVIEW_LOGIN_PASSWORD: pw } }).toString();
const legacy = createHash("sha256").update(pw).digest("hex");

assert.match(pbkdf2, /^pbkdf2-sha256\$100000\$[\w-]{22}\$[\w-]{43}$/);
assert.equal(await checkReviewPassword(pw, pbkdf2), true);
assert.equal(await checkReviewPassword(pw + "x", pbkdf2), false);
assert.equal(await checkReviewPassword(pw, ` ${pbkdf2}\n`), true);
assert.equal(await checkReviewPassword(pw, legacy), true);
assert.equal(await checkReviewPassword(pw, legacy.toUpperCase()), true);
assert.equal(await checkReviewPassword("wrong", legacy), false);
assert.equal(await checkReviewPassword(pw, "pbkdf2-sha256$5000000$abc$def"), false); // refuses silly work factors
assert.equal(await checkReviewPassword(pw, ""), false);
assert.equal(await checkReviewPassword(pw, "plain-text"), false);
console.log("PASS  reviewer password: PBKDF2 and the old SHA-256 format both check correctly");
