// Making an app in a workspace. The dashboard, connected assistants and `npx youasked init` share the name rules,
// and the first two share the plan limits.
import { count } from "./counts";
import { cleanText, newId } from "./lib";
import { FREE, freeAppId, isLive, limitsOf, planOf, type WorkspaceRow } from "./plans";
import { emptyApp } from "./setup";
import type { AppRow, Env } from "./types";

/** The name, tidied, or what's wrong with it. */
export function checkName(raw: unknown): { name: string; error?: undefined } | { name?: undefined; error: "name_too_short" | "bad_name" } {
  const name = cleanText(raw, 80).replace(/\n/g, " ");
  if (name.length < 2 || !/[\p{L}\p{N}]/u.test(name)) return { error: "name_too_short" };
  if (/https?:\/\//i.test(name)) return { error: "bad_name" };
  return { name };
}

/** Room for one more app? Paid plans have their own limit, everyone else the free plan's one app. */
export async function roomLeft(db: D1Database, ws: WorkspaceRow): Promise<boolean> {
  const limit = limitsOf(ws)?.apps ?? FREE.apps;
  if (!Number.isFinite(limit)) return true;
  const used = await db.prepare("SELECT COUNT(*) AS n FROM apps WHERE workspace_id = ?").bind(ws.id).first<{ n: number }>();
  return (used?.n ?? 0) < limit;
}

/** Somebody wanted one more app than their plan has: worth knowing how often. */
export async function countFull(env: Env, ws: WorkspaceRow): Promise<void> {
  if (!ws.ours) await count(env, "limit", `apps-${planOf(ws) ?? "free"}`);
}

/**
 * Who can read what people write in a new app: only the team, unless the person making it says everyone. Apps that are
 * here already keep what they have; it changes only in Settings.
 */
export const onlyTeamReads = (privateMode: unknown) => privateMode !== false;

export async function addApp(db: D1Database, ws: WorkspaceRow, name: string, privateMode = true) {
  const app = { id: newId("app"), publicKey: newId("ya_pub", 24), secretKey: newId("ya_sec", 32) };
  const t = Date.now();
  await db
    .prepare("INSERT INTO apps (id, name, public_key, secret_key, workspace_id, created_at, claimed_at, private_mode) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(app.id, name, app.publicKey, app.secretKey, ws.id, t, t, privateMode ? 1 : 0)
    .run();
  return { ...app, name, privateMode, live: isLive(ws) || (await freeAppId(db, ws.id)) === app.id };
}

type Known = { id: string; name: string; publicKey: string; ours: boolean; privateMode: boolean };
export type AppForAssistant =
  /** made: new. had: they already have one by this name. spare: no room for another, but one of theirs has never been used. */
  | { how: "made" | "had" | "spare"; app: Known }
  | { how: "full"; apps: string[] }
  | { how: "not_theirs"; workspaces: string[] };

/**
 * The app an assistant was asked to set up, in the first workspace this person may add apps to (their own before one
 * they help run). It only ever adds: nothing they have is renamed, changed or removed.
 */
export async function appForAssistant(env: Env, accountId: string, name: string, privateMode = true): Promise<AppForAssistant> {
  const { results: mine } = await env.DB.prepare(
    `SELECT a.id, a.name, a.public_key, a.private_mode, w.ours FROM apps a JOIN workspaces w ON w.id = a.workspace_id JOIN members m ON m.workspace_id = w.id WHERE m.account_id = ? ORDER BY a.created_at`,
  )
    .bind(accountId)
    .all<Pick<AppRow, "id" | "name" | "public_key" | "private_mode"> & { ours: number }>();
  const known = (a: (typeof mine)[number]): Known => ({ id: a.id, name: a.name, publicKey: a.public_key, ours: Boolean(a.ours), privateMode: Boolean(a.private_mode) });
  const same = mine.find((a) => a.name.trim().toLowerCase() === name.toLowerCase());
  if (same) return { how: "had", app: known(same) };

  const { results: all } = await env.DB.prepare(
    `SELECT w.*, m.role FROM workspaces w JOIN members m ON m.workspace_id = w.id WHERE m.account_id = ? ORDER BY m.role = 'owner' DESC, w.created_at, w.id LIMIT 20`,
  )
    .bind(accountId)
    .all<WorkspaceRow & { role: string }>();
  const theirs = all.filter((w) => w.role !== "member");
  if (!theirs.length) return { how: "not_theirs", workspaces: all.map((w) => w.name) };

  for (const ws of theirs) {
    if (!(await roomLeft(env.DB, ws))) continue;
    const { id, publicKey } = await addApp(env.DB, ws, name, privateMode);
    return { how: "made", app: { id, name, publicKey, ours: Boolean(ws.ours), privateMode } };
  }
  for (const ws of theirs) {
    const spare = await emptyApp(env.DB, ws.id);
    const row = spare && mine.find((a) => a.id === spare.id);
    if (row) return { how: "spare", app: known(row) };
  }
  await countFull(env, theirs[0]);
  return { how: "full", apps: mine.map((a) => a.name) };
}
