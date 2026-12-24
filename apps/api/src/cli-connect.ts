// Connecting a project folder from the terminal, with no key to copy.
//
// `npx youasked watch`, `connect` and `init --key` start a tiny server on 127.0.0.1 and open the dashboard. Someone signed in picks the app and
// taps Connect; the browser goes back to 127.0.0.1 with a one-time code, and the command swaps it for the app's key.
// The code only works together with a secret the command never sends to the browser (PKCE), and it only ever goes to
// the computer the browser is on. So a link sent to someone else can't hand their key to the sender.
import { Hono } from "hono";
import { dashboardBase, fail, sha256Hex, type AuthVars } from "./auth";
import type { AppRow, Env } from "./types";

const GRANT_MS = 2 * 60_000;
const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf as ArrayBuffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** The signed-in half, mounted under /v1/dash (which has already checked the session and the origin). */
export const cliDash = new Hono<{ Bindings: Env; Variables: AuthVars }>();

/** Apps this person may hand a key out for: owners and admins only, like making a new key. */
const MANAGED = "SELECT a.* FROM apps a JOIN members m ON m.workspace_id = a.workspace_id WHERE m.account_id = ?1 AND m.role IN ('owner','admin')";

cliDash.get("/cli/apps", async (c) => {
  const { results } = await c.env.DB.prepare(`${MANAGED} ORDER BY a.created_at`).bind(c.get("account").id).all<AppRow>();
  return c.json({ apps: results.map((a) => ({ id: a.id, name: a.name, publicKey: a.public_key })) });
});

cliDash.post("/cli/grant", async (c) => {
  const body = await c.req.json<{ appId?: string; challenge?: string }>().catch(() => ({}) as { appId?: string; challenge?: string });
  if (!/^[\w-]{43}$/.test(String(body.challenge ?? ""))) fail(400, "bad_request");
  const app = await c.env.DB.prepare(`${MANAGED} AND a.id = ?2`).bind(c.get("account").id, String(body.appId ?? "")).first<AppRow>();
  if (!app) fail(404, "not_found");
  const code = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const t = Date.now();
  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM cli_grants WHERE expires_at < ?").bind(t),
    c.env.DB.prepare("INSERT INTO cli_grants (code_hash, app_id, account_id, challenge, expires_at) VALUES (?, ?, ?, ?, ?)").bind(await sha256Hex(code), app.id, c.get("account").id, String(body.challenge), t + GRANT_MS),
  ]);
  return c.json({ code });
});

/** The command's half, mounted under /v1. */
export const cli = new Hono<{ Bindings: Env }>();

cli.get("/cli", (c) => c.json({ dashboard: dashboardBase(c.env) }));

cli.post("/cli/token", async (c) => {
  const body = await c.req.json<{ code?: string; verifier?: string }>().catch(() => ({}) as { code?: string; verifier?: string });
  // Used up by the first try, right or wrong.
  const g = await c.env.DB.prepare("DELETE FROM cli_grants WHERE code_hash = ? RETURNING *")
    .bind(await sha256Hex(String(body.code ?? "")))
    .first<{ app_id: string; challenge: string; expires_at: number }>();
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(body.verifier ?? ""))));
  if (!g || g.expires_at < Date.now() || g.challenge !== challenge) fail(400, "bad_code");
  const app = await c.env.DB.prepare("SELECT * FROM apps WHERE id = ?").bind(g.app_id).first<AppRow>();
  if (!app) fail(400, "bad_code");
  c.header("cache-control", "no-store");
  return c.json({ app: { id: app.id, name: app.name, publicKey: app.public_key }, secretKey: app.secret_key });
});
