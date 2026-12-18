// Prints the REVIEW_LOGIN_HASH value for the store reviewer's password (PBKDF2-SHA256, 100,000 rounds, random salt).
// Reads the password from REVIEW_LOGIN_PASSWORD, never from the command line, so it stays out of shell history.
//   set -a; . ~/.config/youasked/reviewer.env; set +a
//   node scripts/review-hash.mjs | npx wrangler secret put REVIEW_LOGIN_HASH
import { webcrypto as crypto } from "node:crypto";

const password = process.env.REVIEW_LOGIN_PASSWORD;
if (!password) {
  console.error("Set REVIEW_LOGIN_PASSWORD first.");
  process.exit(1);
}
const ITER = 100_000; // the most Cloudflare Workers allows for PBKDF2
const b64url = (b) => Buffer.from(b).toString("base64url");
const salt = crypto.getRandomValues(new Uint8Array(16));
const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITER }, key, 256);
process.stdout.write(`pbkdf2-sha256$${ITER}$${b64url(salt)}$${b64url(new Uint8Array(bits))}`);
