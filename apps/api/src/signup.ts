// Self-serve app creation for the CLI (`npx youasked init`). No account needed; instead there's a daily
// limit per address, and one for everyone together. These apps only answer localhost until they're claimed.
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { alert } from "./alert";
import { dashboardBase } from "./auth";
import { count } from "./counts";
import { cleanText, newId } from "./lib";
import { checkName, onlyTeamReads } from "./new-app";
import type { Env } from "./types";

const signup = new Hono<{ Bindings: Env }>();

// Coding agents that run in the cloud share a few addresses between everyone who uses them, and so do offices.
const PER_IP_PER_DAY = 25;
// For everyone together. This only stops a botnet filling the database; we hear about it well before that.
const ALL_PER_DAY = 1000;
const TELL_US_AT = 100;
const DAY = 24 * 60 * 60 * 1000;

function fail(status: 400 | 429, error: string): never {
  throw new HTTPException(status, { res: Response.json({ error }, { status }) });
}

/** privateMode: false makes it a list everyone can read. Left out (an older CLI), only the team can, and the claim page asks. */
type Body = { name?: string; email?: string; kind?: string; agent?: string; privateMode?: boolean };

signup.post("/signup", async (c) => {
  const body = await c.req.json<Body>().catch(() => ({}) as Body);
  const privateMode = onlyTeamReads(body.privateMode);
  const tag = (v: unknown) => (typeof v === "string" && /^[a-z][a-z0-9-]{1,23}$/.test(v) ? v : null);
  const { name, error } = checkName(body.name);
  if (error) fail(400, error);
  const email = cleanText(body.email, 320) || null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, "bad_email");

  // Behind Cloudflare this is always set. Without it (local dev) everyone shares one bucket.
  const ip = c.req.header("cf-connecting-ip") ?? "unknown";
  const t = Date.now();
  const recent = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM signups WHERE ip = ? AND created_at > ?")
    .bind(ip, t - DAY)
    .first<{ n: number }>();
  if ((recent?.n ?? 0) >= PER_IP_PER_DAY) {
    await count(c.env, "limit", "new-apps-address");
    fail(429, "too_many_apps");
  }
  const all = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM signups WHERE created_at > ?").bind(t - DAY).first<{ n: number }>();
  if ((all?.n ?? 0) >= ALL_PER_DAY) {
    await count(c.env, "limit", "new-apps-all");
    await alert(c.env, "signup-cap", `CLI sign-ups hit the daily cap (${ALL_PER_DAY} new apps in 24 hours). New ones get "too_many_apps" until it eases. Could be real demand or a bot.`, 6 * 60 * 60_000);
    fail(429, "too_many_apps");
  }
  if ((all?.n ?? 0) === TELL_US_AT) await alert(c.env, "signup-busy", `${TELL_US_AT} new apps from the CLI in 24 hours. The cap is ${ALL_PER_DAY}. Could be real demand or a bot.`, 6 * 60 * 60_000);

  const app = { id: newId("app"), publicKey: newId("ya_pub", 24), secretKey: newId("ya_sec", 32) };
  // Whoever holds the claim link can move this app into their workspace, so it's long and random.
  const claimToken = newId("claim", 32);
  await c.env.DB.batch([
    c.env.DB.prepare("INSERT INTO apps (id, name, public_key, secret_key, claim_token, created_at, private_mode) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(
      app.id,
      name,
      app.publicKey,
      app.secretKey,
      claimToken,
      t,
      privateMode ? 1 : 0,
    ),
    c.env.DB.prepare("INSERT INTO signups (id, app_id, ip, email, created_at, kind, agent) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(newId("sgn"), app.id, ip, email, t, tag(body.kind), tag(body.agent)),
  ]);
  const dashboard = dashboardBase(c.env);
  return c.json(
    { publicKey: app.publicKey, secretKey: app.secretKey, dashboardUrl: dashboard, claimUrl: `${dashboard}/claim?token=${claimToken}`, privateMode },
    201,
  );
});

/** The address only serves the one-day limit above, so it goes once that day is over. */
export async function forgetAddresses(env: Env) {
  await env.DB.prepare("UPDATE signups SET ip = '' WHERE ip != '' AND created_at < ?")
    .bind(Date.now() - DAY)
    .run();
}

export default signup;
