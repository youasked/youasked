// Someone writes in while the computer is off. This starts the owner's own coding agent in the cloud, with their repo
// and their plan, so a cause and a drafted reply are waiting when they look. Today that's a Claude Code cloud task with
// an API trigger: https://platform.claude.com/docs/en/api/claude-code/routines-fire
//
// The agent is told which conversations to open, never what they say: what people write is read through the tools, where
// it's marked as theirs, and can't arrive as the instruction that starts a run.
import { Hono } from "hono";
import { lastMessage, ref } from "./actions";
import { fail, requireApp, type AppEnv } from "./app-auth";
import { decryptToken, encryptToken } from "./crypto";
import { waiting } from "./drafts";
import type { Env } from "./types";

type Wake = { app_id: string; url: string; token_enc: string; broken: number; error: string | null; woke_at: number | null; session_url: string | null };

const MIN = 60_000;
/** Messages that come close together are one run. */
const SPACING = 10 * MIN;
/** Each run uses the owner's plan, so somebody writing all day can't use it up. */
const A_DAY = 24;
const FIRE_URL = /^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/trig_\w{8,80}\/fire$/;
// For tests. A deployed Worker can't reach it anyway.
const LOCAL_URL = /^http:\/\/localhost:\d+\/[\w/]+$/;

/** A person wrote in. Starts the agent now, or marks it to start once the last run has had some time. */
export async function wakeAgent(env: Env, appId: string): Promise<void> {
  const on = await env.DB.prepare("UPDATE wakes SET due = 1 WHERE app_id = ? AND broken = 0 RETURNING app_id").bind(appId).first();
  if (on) await start(env, appId);
}

/** Every ten minutes: the ones that had to wait. */
export async function wakeDue(env: Env): Promise<void> {
  const { results } = await env.DB.prepare("SELECT app_id FROM wakes WHERE due = 1 AND broken = 0 AND next_at <= ? LIMIT 50").bind(Date.now()).all<{ app_id: string }>();
  await Promise.all(results.map((w) => start(env, w.app_id).catch((err) => console.error("wake", w.app_id, err))));
}

async function start(env: Env, appId: string, test = false): Promise<void> {
  const db = env.DB;
  const t = Date.now();
  const day = new Date(t).toISOString().slice(0, 10);
  // One statement claims it, so two messages in the same second start one run.
  const w = await db
    .prepare(
      `UPDATE wakes SET due = 0, next_at = ?1, today = CASE WHEN day = ?2 THEN today + 1 ELSE 1 END, day = ?2
       WHERE app_id = ?3 AND broken = 0 AND (?4 = 1 OR (due = 1 AND next_at <= ?5)) AND (day IS NOT ?2 OR today < ${A_DAY}) RETURNING *`,
    )
    .bind(t + SPACING, day, appId, test ? 1 : 0, t)
    .first<Wake>();
  if (!w) return;
  const app = await db.prepare("SELECT name FROM apps WHERE id = ?").bind(appId).first<{ name: string }>();
  const name = (app?.name ?? "your app").replace(/\s+/g, " ").slice(0, 80);
  const refs = test ? [] : await unread(db, appId, t);
  // Answered, or drafted by an agent that's already running, since it was marked.
  if (!test && !refs.length) {
    await db.prepare("UPDATE wakes SET next_at = 0, today = today - 1 WHERE app_id = ?").bind(appId).run();
    return;
  }
  const text = test
    ? `This is a test from YouAsked for ${name}. Call catch_up for this app, say in one sentence who is waiting, and stop. Don't draft or change anything.`
    : `New in ${name} on YouAsked: ${refs.join(", ")}. Handle ${refs.length === 1 ? "it" : "them"} the way your instructions say.`;
  const save = (set: string, ...v: (string | number | null)[]) => db.prepare(`UPDATE wakes SET ${set} WHERE app_id = ?`).bind(...v, appId).run();
  let res: Response;
  try {
    if (!env.TOKEN_ENC_KEY) throw new Error("no key");
    res = await fetch(w.url, {
      method: "POST",
      headers: { authorization: `Bearer ${await decryptToken(env.TOKEN_ENC_KEY, w.token_enc)}`, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ text }),
      // Workers have no "error" here. A redirect isn't followed, so the token goes nowhere else.
      redirect: "manual",
      signal: AbortSignal.timeout(20_000),
    });
  } catch (err) {
    console.error("wake", appId, err instanceof Error ? `${err.name}: ${err.message}` : err);
    // It may have started all the same, and asking twice starts two. The next message tries again.
    await save("error = ?", "Claude didn't answer in time.");
    return;
  }
  if (res.ok) {
    const out = (await res.json().catch(() => ({}))) as { claude_code_session_url?: unknown };
    const url = typeof out.claude_code_session_url === "string" && out.claude_code_session_url.startsWith("https://claude.ai/") ? out.claude_code_session_url : null;
    await save("error = NULL, woke_at = ?, session_url = ?", t, url);
    return;
  }
  await res.body?.cancel();
  if (res.status === 429 || res.status >= 500) {
    // Nothing started: ask again when it says to, or in ten minutes.
    const after = Number(res.headers.get("retry-after"));
    await save("due = ?, next_at = ?, error = ?", test ? 0 : 1, t + Math.min(Math.max(after > 0 ? after * 1000 : SPACING, MIN), 60 * MIN), "Claude is busy or the hourly limit is used up. It will be tried again.");
    return;
  }
  // A paused task can be switched on again without telling us. A wrong token or a deleted task can't fix itself.
  const gone = [401, 403, 404].includes(res.status);
  await save("broken = ?, error = ?", gone ? 1 : 0, gone ? "Claude refused the task's link or token." : "The task looks paused in Claude.");
}

/** Conversations from the last day with nobody on them yet: no reply, and no draft or agent working on their newest message. */
async function unread(db: D1Database, appId: string, t: number): Promise<string[]> {
  const people = await waiting(db, appId, t - 24 * 60 * MIN);
  if (!people.length) return [];
  const { results } = await db.prepare("SELECT request_id, seen_at FROM drafts WHERE app_id = ? AND (state != 'working' OR claimed_at > ?) AND state != 'failed' AND seen_at > ?").bind(appId, t - SPACING, t - 24 * 60 * MIN).all<{ request_id: string; seen_at: number }>();
  const done = new Set(results.map((d) => `${d.request_id}:${d.seen_at}`));
  return people.filter((r) => !done.has(`${r.id}:${lastMessage(r).at}`)).map((r) => ref(r)).slice(0, 10);
}

export const wakeFor = (db: D1Database, appId: string) => db.prepare("SELECT * FROM wakes WHERE app_id = ?").bind(appId).first<Wake>();
const view = (w: Wake | null) => ({ on: Boolean(w && !w.broken), wokeAt: w?.woke_at ?? null, session: w?.session_url ?? null, error: w?.error ?? null });

const wake = new Hono<AppEnv>();
wake.use("/wake", requireApp);

wake.get("/wake", async (c) => c.json(view(await wakeFor(c.env.DB, c.get("app").id))));

/** Saves the task's link and token, then starts it once so the owner sees it work. */
wake.put("/wake", async (c) => {
  if (!c.env.TOKEN_ENC_KEY) fail(502, "encryption_not_configured");
  const input = await c.req.json<{ url?: unknown; token?: unknown }>().catch(() => ({}) as { url?: unknown; token?: unknown });
  const url = typeof input.url === "string" ? input.url.trim() : "";
  const token = typeof input.token === "string" ? input.token.trim() : "";
  if (!FIRE_URL.test(url) && !LOCAL_URL.test(url)) fail(400, "bad_url", { message: "That isn't a Claude task link. It starts with https://api.anthropic.com/v1/claude_code/routines/ and ends with /fire." });
  if (!/^sk-ant-oat01-[\w-]{8,400}$/.test(token)) fail(400, "bad_token", { message: "That isn't a task token. It starts with sk-ant-oat01-." });
  const id = c.get("app").id;
  await c.env.DB.prepare(
    `INSERT INTO wakes (app_id, url, token_enc, created_at) VALUES (?1, ?2, ?3, ?4)
     ON CONFLICT (app_id) DO UPDATE SET url = ?2, token_enc = ?3, due = 0, next_at = 0, broken = 0, error = NULL`,
  )
    .bind(id, url, await encryptToken(c.env.TOKEN_ENC_KEY, token), Date.now())
    .run();
  await start(c.env, id, true);
  // The test run shouldn't make the first real message wait.
  await c.env.DB.prepare("UPDATE wakes SET next_at = 0 WHERE app_id = ? AND error IS NULL").bind(id).run();
  return c.json(view(await wakeFor(c.env.DB, id)));
});

wake.delete("/wake", async (c) => {
  await c.env.DB.prepare("DELETE FROM wakes WHERE app_id = ?").bind(c.get("app").id).run();
  return c.json({ ok: true });
});

export default wake;
