// Signed-in dashboard routes (/v1/dash/*): who I am, workspaces, apps, team, claiming, billing, and
// the session proxy that lets the dashboard call every admin route for an app it belongs to.
import { Hono } from "hono";
import {
  acceptPendingInvites,
  dashCors,
  fail,
  requireAccount,
  sendInvite,
  workspaceStatements,
  type AuthVars,
} from "./auth";
import { billing, foundingLeft, lifetimeLeft } from "./billing";
import { cleanText, newId, replierName } from "./lib";
import { adminOnly, forwardPath, proxiedPath } from "./dash-guard";
import { cliDash } from "./cli-connect";
import { connections } from "./mcp-oauth";
import { alert } from "./alert";
import { TEAM_COOKIE, count, isTeam } from "./counts";
import { FREE, appLive, freeAppId, isLive, limitsOf, planOf, subscriptionLive, type WorkspaceRow } from "./plans";
import { emptyApp, setupOf } from "./setup";
import type { AppRow, Env } from "./types";

type Ctx = { Bindings: Env; Variables: AuthVars & { app: AppRow } };
type C = import("hono").Context<Ctx>;

const DAY = 24 * 60 * 60 * 1000;
const MAX_OWNED_WORKSPACES = 10;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Role = "owner" | "admin" | "member";
const canManage = (role: Role) => role === "owner" || role === "admin";

/** The signed-in account's role in a workspace. 404 (not 403) for strangers, so ids don't leak. */
async function membership(c: C, wid: string): Promise<{ ws: WorkspaceRow; role: Role }> {
  const row = await c.env.DB.prepare(
    "SELECT w.*, m.role AS role FROM workspaces w JOIN members m ON m.workspace_id = w.id WHERE w.id = ? AND m.account_id = ?",
  )
    .bind(wid, c.get("account").id)
    .first<WorkspaceRow & { role: Role }>();
  if (!row) fail(404, "not_found");
  const { role, ...ws } = row;
  return { ws, role };
}

/** What a workspace may hold right now. null means unlimited. Unpaid workspaces are on the free plan. */
function limitsFor(ws: WorkspaceRow) {
  const p = limitsOf(ws);
  if (p) {
    return {
      plan: planOf(ws),
      apps: Number.isFinite(p.apps) ? p.apps : null,
      members: p.members,
      listeningApps: p.listeningApps,
      removeBranding: p.removeBranding,
      linear: p.linear,
      customDomain: p.customDomain,
    };
  }
  return { plan: null, apps: FREE.apps, members: FREE.members, listeningApps: 0, removeBranding: false, linear: false, customDomain: false };
}

const maskSecret = (key: string) => `ya_sec_…${key.slice(-4)}`;

const appView = (a: Pick<AppRow, "id" | "name" | "public_key" | "always_live" | "private_mode"> & { created_at?: number }, live: boolean) => ({
  id: a.id,
  name: a.name,
  publicKey: a.public_key,
  live: live || Boolean(a.always_live),
  alwaysLive: Boolean(a.always_live),
  createdAt: a.created_at,
  privateMode: Boolean(a.private_mode),
});

async function usage(db: D1Database, wid: string) {
  const [apps, members, invites] = await db.batch<{ n: number }>([
    db.prepare("SELECT COUNT(*) AS n FROM apps WHERE workspace_id = ?").bind(wid),
    db.prepare("SELECT COUNT(*) AS n FROM members WHERE workspace_id = ?").bind(wid),
    db.prepare("SELECT COUNT(*) AS n FROM invites WHERE workspace_id = ? AND accepted_at IS NULL AND expires_at > ?").bind(wid, Date.now()),
  ]);
  return { apps: apps.results[0].n, members: members.results[0].n, pendingInvites: invites.results[0].n };
}

const upgrade = (message: string): never => fail(402, message, { upgrade: true });

/** Room for one more app? Paid plans use their limit, unpaid workspaces the free plan's one app. */
async function checkAppRoom(env: Env, ws: WorkspaceRow) {
  const limit = limitsFor(ws).apps;
  if (limit === null) return;
  const { apps } = await usage(env.DB, ws.id);
  if (apps < limit) return;
  if (!ws.ours) await count(env, "limit", `apps-${planOf(ws) ?? "free"}`);
  upgrade(isLive(ws) ? "app_limit_reached" : "app_limit_reached_free_plan");
}

// ---------------------------------------------------------------- the router

/**
 * `dispatch` runs a request through the whole Worker (so the admin router, and any routes other
 * streams add to it, answer exactly as they do for a secret key). It's injected to avoid importing index.ts.
 */
export function createDash(dispatch: (req: Request, env: Env, ctx: any) => Response | Promise<Response>) {
  const dash = new Hono<Ctx>();
  dash.use("*", ...dashCors());
  dash.use("*", requireAccount);

  /** The answer to "How did you hear about YouAsked?", asked once on a new account. "skip" hides it. */
  dash.patch("/me", async (c) => {
    const body = await c.req.json<{ heardFrom?: string }>().catch(() => ({}) as { heardFrom?: string });
    const heard = cleanText(body.heardFrom, 120).replace(/\n/g, " ");
    if (!heard) fail(400, "heard_from_required");
    await c.env.DB.prepare("UPDATE accounts SET heard_from = ? WHERE id = ?").bind(heard, c.get("account").id).run();
    if (heard !== "skip") {
      const a = c.get("account");
      c.executionCtx.waitUntil(alert(c.env, `heard:${a.id}`, `${a.email} heard about YouAsked from: ${heard}${a.ref ? ` (landed with ref ${a.ref})` : ""}.`, 60_000).catch(() => {}));
    }
    return c.json({ ok: true });
  });

  dash.get("/me", async (c) => {
    const a = c.get("account");
    const { results } = await c.env.DB.prepare(
      "SELECT w.id, w.name, w.plan, w.subscription_status, w.lifetime_plan, w.ours, m.role, (SELECT COUNT(*) FROM apps x WHERE x.workspace_id = w.id) AS live_apps FROM workspaces w JOIN members m ON m.workspace_id = w.id WHERE m.account_id = ? ORDER BY m.created_at",
    )
      .bind(a.id)
      .all<{ id: string; name: string; plan: WorkspaceRow["plan"]; subscription_status: string | null; lifetime_plan: string | null; ours: number; role: Role; live_apps: number }>();
    if (results.some((w) => w.ours) && !isTeam(c.req.header("cookie"))) c.header("set-cookie", TEAM_COOKIE, { append: true });
    return c.json({
      account: { id: a.id, email: a.email, name: a.name, avatarUrl: a.avatar_url, createdAt: a.created_at, heardFrom: a.heard_from ?? null },
      workspaces: results.map((w) => ({ id: w.id, name: w.name, role: w.role, plan: planOf(w), live: isLive(w), appLive: w.live_apps > 0 })),
    });
  });

  /** The install prompt or command was copied. A daily total, nothing about who. */
  dash.post("/copied", async (c) => {
    const { what } = await c.req.json<{ what?: string }>().catch(() => ({}) as { what?: string });
    if (/^(prompt|init|connect)$/.test(what ?? "") && !isTeam(c.req.header("cookie"))) c.executionCtx.waitUntil(count(c.env, "copied", `dashboard-${what}`));
    return c.json({ ok: true });
  });

  dash.post("/workspaces", async (c) => {
    const body = await c.req.json<{ name?: string }>().catch(() => ({}) as { name?: string });
    const name = cleanText(body.name, 80).replace(/\n/g, " ");
    if (name.length < 2) fail(400, "name_too_short");
    const owned = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM members WHERE account_id = ? AND role = 'owner'").bind(c.get("account").id).first<{ n: number }>();
    if ((owned?.n ?? 0) >= MAX_OWNED_WORKSPACES) fail(429, "too_many_workspaces");
    const made = workspaceStatements(c.env.DB, c.get("account").id, name, Date.now());
    await c.env.DB.batch(made.statements);
    return c.json({ workspace: { id: made.id, name, role: "owner", plan: null, live: false } }, 201);
  });

  dash.get("/workspaces/:wid", async (c) => {
    const { ws } = await membership(c, c.req.param("wid"));
    const live = isLive(ws);
    const [members, invites, apps, used, left, lifeLeft, freeId] = await Promise.all([
      c.env.DB.prepare(
        "SELECT a.id, a.email, a.name, m.role FROM members m JOIN accounts a ON a.id = m.account_id WHERE m.workspace_id = ? ORDER BY m.created_at",
      )
        .bind(ws.id)
        .all<{ id: string; email: string; name: string | null; role: Role }>(),
      c.env.DB.prepare("SELECT id, email, role, created_at, expires_at FROM invites WHERE workspace_id = ? AND accepted_at IS NULL AND expires_at > ? ORDER BY created_at")
        .bind(ws.id, Date.now())
        .all<{ id: string; email: string; role: Role; created_at: number; expires_at: number }>(),
      c.env.DB.prepare("SELECT id, name, public_key, secret_key, always_live, private_mode, created_at FROM apps WHERE workspace_id = ? ORDER BY created_at")
        .bind(ws.id)
        .all<AppRow & { created_at: number }>(),
      usage(c.env.DB, ws.id),
      foundingLeft(c.env.DB),
      lifetimeLeft(c.env.DB),
      live ? null : freeAppId(c.env.DB, ws.id),
    ]);
    return c.json({
      workspace: {
        id: ws.id,
        name: ws.name,
        plan: planOf(ws),
        // The subscription, if there is one. A lifetime licence has no interval or renewal date.
        subscriptionPlan: subscriptionLive(ws) ? ws.plan : null,
        interval: subscriptionLive(ws) ? ws.billing_interval : null,
        status: ws.subscription_status,
        live,
        founding: Boolean(ws.founding),
        currentPeriodEnd: subscriptionLive(ws) ? ws.current_period_end : null,
        lifetimePlan: ws.lifetime_plan ?? null,
        hasBilling: Boolean(ws.stripe_customer_id),
      },
      limits: limitsFor(ws),
      usage: { apps: used.apps, members: used.members },
      members: members.results.map((m) => ({ accountId: m.id, email: m.email, name: m.name, role: m.role })),
      invites: invites.results.map((i) => ({ id: i.id, email: i.email, role: i.role, createdAt: i.created_at, expiresAt: i.expires_at })),
      apps: apps.results.map((a) => ({ ...appView(a, appLive(a, live, freeId)), secretKeyHint: maskSecret(a.secret_key) })),
      foundingLeft: left,
      lifetimeLeft: lifeLeft,
    });
  });

  dash.patch("/workspaces/:wid", async (c) => {
    const { ws, role } = await membership(c, c.req.param("wid"));
    if (!canManage(role)) fail(403, "forbidden");
    const body = await c.req.json<{ name?: string }>().catch(() => ({}) as { name?: string });
    const name = cleanText(body.name, 80).replace(/\n/g, " ");
    if (name.length < 2) fail(400, "name_too_short");
    await c.env.DB.prepare("UPDATE workspaces SET name = ? WHERE id = ?").bind(name, ws.id).run();
    return c.json({ ok: true });
  });

  // ------------------------------------------------------------ apps

  dash.post("/workspaces/:wid/apps", async (c) => {
    const { ws, role } = await membership(c, c.req.param("wid"));
    if (!canManage(role)) fail(403, "forbidden");
    const body = await c.req.json<{ name?: string }>().catch(() => ({}) as { name?: string });
    const name = cleanText(body.name, 80).replace(/\n/g, " ");
    if (name.length < 2 || !/[\p{L}\p{N}]/u.test(name)) fail(400, "name_too_short");
    if (/https?:\/\//i.test(name)) fail(400, "bad_name");
    await checkAppRoom(c.env, ws);
    const app = { id: newId("app"), publicKey: newId("ya_pub", 24), secretKey: newId("ya_sec", 32) };
    const t = Date.now();
    await c.env.DB.prepare("INSERT INTO apps (id, name, public_key, secret_key, workspace_id, created_at, claimed_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(app.id, name, app.publicKey, app.secretKey, ws.id, t, t)
      .run();
    // The only time the full secret key is returned.
    const live = isLive(ws) || (await freeAppId(c.env.DB, ws.id)) === app.id;
    return c.json({ app: { id: app.id, name, publicKey: app.publicKey, secretKey: app.secretKey, live } }, 201);
  });

  /** The app, if the signed-in account belongs to its workspace. */
  async function appFor(c: C, appId: string) {
    const app = await c.env.DB.prepare("SELECT * FROM apps WHERE id = ?").bind(appId).first<AppRow>();
    if (!app?.workspace_id) fail(404, "not_found");
    const { role } = await membership(c, app.workspace_id);
    return { app, role };
  }

  dash.post("/apps/:appId/rotate-secret", async (c) => {
    const { app, role } = await appFor(c, c.req.param("appId"));
    if (!canManage(role)) fail(403, "forbidden");
    const secretKey = newId("ya_sec", 32);
    await c.env.DB.prepare("UPDATE apps SET secret_key = ? WHERE id = ?").bind(secretKey, app.id).run();
    return c.json({ secretKey });
  });

  dash.post("/claim", async (c) => {
    const body = await c.req.json<{ claimToken?: string; secretKey?: string; workspaceId?: string; replace?: string }>().catch(() => ({}) as Record<string, string>);
    if (!body.workspaceId || (!body.claimToken && !body.secretKey)) fail(400, "bad_request");
    const { ws, role } = await membership(c, body.workspaceId);
    if (!canManage(role)) fail(403, "forbidden");
    const app = body.claimToken
      ? await c.env.DB.prepare("SELECT * FROM apps WHERE claim_token = ?").bind(String(body.claimToken)).first<AppRow>()
      : await c.env.DB.prepare("SELECT * FROM apps WHERE secret_key = ?").bind(String(body.secretKey)).first<AppRow>();
    if (!app) fail(404, "not_found");
    if (app.workspace_id) fail(409, "already_claimed");

    // Someone who named an app on the website and then ran `npx youasked init` has two, and the first is empty.
    // Offer to swap them instead of asking for money. Only an app nothing ever happened in can go.
    const limit = limitsFor(ws).apps;
    const full = limit !== null && (await usage(c.env.DB, ws.id)).apps >= limit;
    const spare = full ? await emptyApp(c.env.DB, ws.id) : null;
    if (spare && body.replace !== spare.id) fail(409, "empty_app_in_the_way", { empty: spare });
    if (!spare) await checkAppRoom(c.env, ws);

    // The WHERE guard makes a double claim (two tabs) a no-op for the second one. The token stays, so the same link
    // can say "this is already yours" later; it opens nothing any more.
    const moved = await c.env.DB.prepare("UPDATE apps SET workspace_id = ?, claimed_at = ? WHERE id = ? AND workspace_id IS NULL").bind(ws.id, Date.now(), app.id).run();
    if (!moved.meta.changes) fail(409, "already_claimed");
    if (spare) await c.env.DB.prepare("DELETE FROM apps WHERE id = ? AND workspace_id = ? AND NOT EXISTS (SELECT 1 FROM users WHERE app_id = apps.id) AND NOT EXISTS (SELECT 1 FROM requests WHERE app_id = apps.id)").bind(spare.id, ws.id).run();
    return c.json({ app: appView(app, isLive(ws) || (await freeAppId(c.env.DB, ws.id)) === app.id), setup: await setupOf(c.env.DB, app.id) });
  });

  // ------------------------------------------------------------ team

  dash.post("/workspaces/:wid/invites", async (c) => {
    const { ws, role } = await membership(c, c.req.param("wid"));
    if (!canManage(role)) fail(403, "forbidden");
    const body = await c.req.json<{ email?: string; role?: string }>().catch(() => ({}) as { email?: string; role?: string });
    const email = cleanText(body.email, 320).toLowerCase();
    if (!EMAIL_RE.test(email)) fail(400, "bad_email");
    const inviteRole = body.role === "admin" ? "admin" : "member";

    const already = await c.env.DB.prepare("SELECT 1 AS x FROM members m JOIN accounts a ON a.id = m.account_id WHERE m.workspace_id = ? AND a.email = ?").bind(ws.id, email).first();
    if (already) fail(409, "already_member");
    const used = await usage(c.env.DB, ws.id);
    const limit = limitsFor(ws).members;
    if (used.members + used.pendingInvites >= limit && !ws.ours) await count(c.env, "limit", `people-${planOf(ws) ?? "free"}`);
    if (used.members + used.pendingInvites >= limit) upgrade(isLive(ws) ? "member_limit_reached" : "member_limit_reached_free_plan");

    const t = Date.now();
    const id = newId("inv");
    await c.env.DB.batch([
      c.env.DB.prepare("DELETE FROM invites WHERE workspace_id = ? AND lower(email) = ? AND accepted_at IS NULL").bind(ws.id, email),
      c.env.DB.prepare("INSERT INTO invites (id, workspace_id, email, role, invited_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(
        id,
        ws.id,
        email,
        inviteRole,
        c.get("account").id,
        t,
        t + 14 * DAY,
      ),
    ]);
    const me = c.get("account");
    await sendInvite(c.env, email, { workspace: ws.name, inviter: me.name ?? me.email, inviteId: id });
    return c.json({ invite: { id, email, role: inviteRole, expiresAt: t + 14 * DAY } }, 201);
  });

  dash.delete("/workspaces/:wid/invites/:id", async (c) => {
    const { ws, role } = await membership(c, c.req.param("wid"));
    if (!canManage(role)) fail(403, "forbidden");
    await c.env.DB.prepare("DELETE FROM invites WHERE id = ? AND workspace_id = ? AND accepted_at IS NULL").bind(c.req.param("id"), ws.id).run();
    return c.json({ ok: true });
  });

  /** What an invite is for, so the page can say "Join Acme". Only the invited address can see it. */
  dash.get("/invites/:id", async (c) => {
    const inv = await c.env.DB.prepare(
      "SELECT i.id, i.email, i.role, i.accepted_at, i.expires_at, w.name AS workspace FROM invites i JOIN workspaces w ON w.id = i.workspace_id WHERE i.id = ?",
    )
      .bind(c.req.param("id"))
      .first<{ id: string; email: string; role: Role; accepted_at: number | null; expires_at: number; workspace: string }>();
    if (!inv || inv.email.toLowerCase() !== c.get("account").email.toLowerCase()) fail(404, "not_found");
    return c.json({ invite: { id: inv.id, workspace: inv.workspace, role: inv.role, accepted: Boolean(inv.accepted_at), expired: inv.expires_at < Date.now() } });
  });

  dash.post("/invites/:id/accept", async (c) => {
    const me = c.get("account");
    const [invite] = await acceptPendingInvites(c.env.DB, me.id, me.email, c.req.param("id"));
    if (!invite) fail(404, "not_found");
    return c.json({ workspaceId: invite.workspace_id });
  });

  dash.delete("/workspaces/:wid/members/:accountId", async (c) => {
    const { ws, role } = await membership(c, c.req.param("wid"));
    const target = c.req.param("accountId");
    const leaving = target === c.get("account").id;
    if (!leaving && !canManage(role)) fail(403, "forbidden");
    const row = await c.env.DB.prepare("SELECT role FROM members WHERE workspace_id = ? AND account_id = ?").bind(ws.id, target).first<{ role: Role }>();
    if (!row) fail(404, "not_found");
    if (row.role === "owner") {
      // Owners can only be removed by themselves, and the last one can't leave.
      if (!leaving) fail(403, "forbidden");
      const owners = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM members WHERE workspace_id = ? AND role = 'owner'").bind(ws.id).first<{ n: number }>();
      if ((owners?.n ?? 0) < 2) fail(409, "last_owner");
    }
    await c.env.DB.prepare("DELETE FROM members WHERE workspace_id = ? AND account_id = ?").bind(ws.id, target).run();
    return c.json({ ok: true });
  });

  // ------------------------------------------------------------ billing
  dash.route("/", billing);

  // ------------------------------------------------------------ AI assistant connections (MCP)
  dash.route("/", connections);
  dash.route("/", cliDash);

  // ------------------------------------------------------------ session proxy

  // Registered last, so the app-level routes above (rotate-secret) win. Everything else under
  // /apps/:appId/ is handed to the admin router with the app's own secret key, which is never
  // sent to the browser. Feature streams add admin routes and they appear here with no extra work.
  // Who may call what lives in dash-guard.ts (ADMIN_ONLY), with the one decoded path both the check and the
  // admin router read.

  dash.all("/apps/:appId/*", async (c) => {
    const { app, role } = await appFor(c, c.req.param("appId"));
    c.set("app", app);
    const url = new URL(c.req.url);
    // decoded once: the check below and the admin router must read the very same path (dash-guard.ts)
    const full = proxiedPath(url.pathname);
    const prefix = `/v1/dash/apps/${app.id}`;
    if (full === null || !(full === prefix || full.startsWith(`${prefix}/`))) fail(400, "bad_path");
    const rest = full.slice(prefix.length);
    if (!canManage(role) && adminOnly(rest, c.req.method)) fail(403, "forbidden");
    const headers = new Headers(c.req.raw.headers);
    for (const h of ["cookie", "origin", "referer", "authorization", "x-youasked-as"]) headers.delete(h);
    headers.set("authorization", `Bearer ${app.secret_key}`);
    // A reply from the dashboard is signed with the member's own first name (reply emails lead with it).
    const who = replierName(c.get("account").name);
    if (who) headers.set("x-youasked-as", encodeURIComponent(who));
    const hasBody = !["GET", "HEAD"].includes(c.req.method);
    const forwarded = new Request(`${url.origin}/v1/admin${forwardPath(rest)}${url.search}`, {
      method: c.req.method,
      headers,
      body: hasBody ? c.req.raw.body : undefined,
    });
    const res = await dispatch(forwarded, c.env, c.executionCtx);
    // Fresh headers: the admin router's own CORS ("*") must not leak into this credentialed response.
    const out = new Response(res.body, res);
    for (const h of [...out.headers.keys()]) if (h.startsWith("access-control-")) out.headers.delete(h);
    return out;
  });

  return dash;
}
