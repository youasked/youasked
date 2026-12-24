// Daily totals for our own funnel (table `counts`). Never who someone is: no address, cookie id or account goes in.
import type { Env } from "./types";

/** The Singapore day, which is how the numbers are read. */
export const countDay = (t: number = Date.now()) => new Date(t + 8 * 3_600_000).toISOString().slice(0, 10);

const STEPS = new Set(["visit", "page", "missing", "copied", "signin", "checkout", "limit", "connect"]);
const TIDY = /^[a-z0-9/][a-z0-9:/._-]{0,79}$/;

/** Adds one. Anything untidy is dropped, and a failure never reaches the person waiting. */
export async function count(env: Pick<Env, "DB">, step: string, what: string, who = "person"): Promise<void> {
  if (!STEPS.has(step) || !TIDY.test(what) || !TIDY.test(who)) return;
  try {
    await env.DB.prepare("INSERT INTO counts (day, step, what, who, n) VALUES (?, ?, ?, ?, 1) ON CONFLICT (day, step, what, who) DO UPDATE SET n = n + 1")
      .bind(countDay(), step, what, who)
      .run();
  } catch (err) {
    console.error("[counts]", err instanceof Error ? err.message : err);
  }
}

/** Set on youasked.dev for people in our own workspaces, so our visits don't count. */
export const TEAM_COOKIE = "ya_team=1; Domain=youasked.dev; Path=/; Max-Age=31536000; Secure; SameSite=Lax";
export const isTeam = (cookie: string | null | undefined) => /(?:^|;\s*)ya_team=1(?:;|$)/.test(cookie ?? "");
