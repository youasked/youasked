import { WorkerEntrypoint } from "cloudflare:workers";
import { Hono, type Context } from "hono";
import { EVENT_TYPES, listDeliveries, newSecret, resend, sendTest, sweepDeliveries, type EventType, type EventsConfig } from "./events";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import {
  COUNT_COMMENT,
  LAST_MESSAGE_SQL,
  addTeamComment,
  lastMessageSql,
  onlyTeam,
  recount,
  lastMessage,
  linkRequests,
  loadRequestById,
  mergeRequests,
  needsReply,
  kindOf,
  sayKind,
  stuckAfterFix,
  rootOf,
  setDone,
  setStatus,
  unlinkRequest,
  type LastMessageCols,
} from "./actions";
import { adminPage } from "./admin-page";
import { clientInfo } from "./client-info";
import { adminMovedPage } from "./admin-moved";
import agent from "./agent";
import auth, { dashboardBase } from "./auth";
import { cli } from "./cli-connect";
import { pictureForAgent } from "./pictures";
import { stripeHook } from "./billing";
import { createDash } from "./dash";
import { createMcp } from "./mcp";
import { mcpCard } from "./mcp-card";
import { oauth } from "./mcp-oauth";
import { TEST_MODE_USERS, entitlements, isDevClient, isHomeNetwork } from "./plans";
import { tellOwner } from "./owner-mail";
import { alert } from "./alert";
import { count } from "./counts";
import build from "./build";
import listening, { runListening } from "./listening";
import { telegramConnect } from "./telegram-bot";
import signup, { forgetAddresses } from "./signup";
import hooks, { sendDigests } from "./hooks";
import { appUserId, cleanText, decodeBase64Url, newId, replierName, safeEqual, similarity, verifySignature } from "./lib";
import { deliver, handleEmail, inboundProof, inboxAddress, inboxDomain, logAddress, newInboxToken, type SetupMessage } from "./inbox";
import { checkSender, cleanSenderAddress, setSender } from "./sender";
import { resumeMail, type Mail } from "./mail";
import drafts, { ASK_SQL, STALE_REPLY_SQL, saveOutcome } from "./drafts";
import wake, { wakeAgent, wakeDue } from "./wake";
import quality, { findSimilar, purgeRequest, unsubscribe } from "./quality";
import { removeRequests, upsertRequests } from "./semantic";
import { forgetCounts, guardContent, limitIp, overLimit, reject, tooManyHere } from "./spam";
import publicBoards, { publicSettings, publicUrl, shareFields } from "./public";
import { botTokenFor, loadIntegrations, notifyTeam, sealBotToken, sealTelegramTokens, tg } from "./notify";
import {
  STATUSES,
  parseContext,
  type AppRow,
  type Env,
  type GithubConfig,
  type RequestRow,
  type RequestContext,
  type Status,
  type TelegramConfig,
  type UserRow,
  type WebhookConfig,
} from "./types";

type Vars = { app: AppRow; user: UserRow | null; mode: "test" | "live" };
type Ctx = Context<{ Bindings: Env; Variables: Vars }>;

/** Must match the daily trigger in wrangler.jsonc. */
// Every 10 minutes: due webhook retries, and the daily jobs when the tick lands on 02:30 UTC.
const TEN_MIN_CRON = "*/10 * * * *";

const ACTIVE: Status[] = ["open", "planned", "in_progress"];

const now = () => Date.now();

/** The occasional in-app prompt. Stored as JSON on apps.nudge; NULL means off. */
type Nudge = { everyDays: number; activeSeconds: number; skipVisits: number; message: string | null; position: "bottom" | "top" };
const NUDGE_DEFAULTS: Nudge = { everyDays: 7, activeSeconds: 30, skipVisits: 1, message: null, position: "bottom" };
const pick = <T,>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);

function readNudge(raw: string | null | undefined): Nudge | null {
  if (!raw) return null;
  try {
    return normaliseNudge(JSON.parse(raw));
  } catch {
    return null;
  }
}

function normaliseNudge(v: unknown): Nudge {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const message = typeof o.message === "string" ? cleanText(o.message, 200) : "";
  return {
    everyDays: pick(o.everyDays, [1, 3, 7, 14, 30] as const, NUDGE_DEFAULTS.everyDays),
    activeSeconds: pick(o.activeSeconds, [10, 30, 60, 120] as const, NUDGE_DEFAULTS.activeSeconds),
    skipVisits: pick(o.skipVisits, [0, 1, 2, 4] as const, NUDGE_DEFAULTS.skipVisits),
    message: message || null,
    position: pick(o.position, ["bottom", "top"] as const, NUDGE_DEFAULTS.position),
  };
}

/**
 * Who the widget's messages come from: the corner pop-up and the chat's first message read like a text
 * from this person. Stored as JSON on apps.persona; NULL means not set (the widget uses the app's icon and name).
 */
type Persona = { name: string | null; role: string | null; avatar: string | null; intro: string | null };

function readPersona(raw: string | null | undefined): Persona | null {
  if (!raw) return null;
  try {
    return normalisePersona(JSON.parse(raw));
  } catch {
    return null;
  }
}

function normalisePersona(v: unknown): Persona {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const text = (x: unknown, max: number) => (typeof x === "string" ? cleanText(x, max) : "") || null;
  // https only (plain http just for a local dev server).
  const avatar = typeof o.avatar === "string" && /^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/)[^\s"'<>]{1,490}$/.test(o.avatar) ? o.avatar : null;
  return { name: text(o.name, 40), role: text(o.role, 60), avatar, intro: text(o.intro, 600) };
}

/** The upload id of a photo we host, so replacing or removing it can delete the old file. */
const ownUpload = (url: string | null | undefined) => url?.match(/\/v1\/uploads\/(upl_[a-z0-9]{24})$/)?.[1] ?? null;

/** Lets actions.ts send "it shipped" and reply emails after the response. */
const mailOf = (c: Ctx): Mail => ({ env: c.env, waitUntil: (p) => c.executionCtx.waitUntil(p) });

/** What happens once a request is visible to the team: tell them, and hint at a similar one. */
async function announceNew(env: Env, ctx: Pick<ExecutionContext, "waitUntil">, a: AppRow, r: RequestRow, origin: string) {
  ctx.waitUntil(
    (async () => {
      const author = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(r.author_id).first<UserRow>();
      const similar = (await findSimilar(env, a.id, r.title, "", r.id)).find((x) => x.score >= 0.5)?.r ?? null;
      const attachments = (await attachmentsFor(env.DB, [r.id], origin)).get(r.id) ?? [];
      await Promise.all([notifyTeam(env, a.id, { kind: "request", appName: a.name, request: r, author, similar, attachments, origin }), wakeAgent(env, a.id)]);
    })(),
  );
}

function fail(status: 400 | 401 | 402 | 403 | 404 | 429 | 502, error: string, extra: Record<string, unknown> = {}): never {
  throw new HTTPException(status, { res: Response.json({ error, ...extra }, { status }) });
}

/** First name of an author who opted in to being thanked, once it has shipped. */
function creditName(r: RequestRow & { author_name?: string | null }): string | null {
  if (!r.credit || r.status !== "shipped" || !r.author_name) return null;
  return r.author_name.split(/\s+/)[0] || null;
}

/** What end users may see of the context: the topic the app gave it. The page, labels, email headers and the device are the team's. */
function publicContext(raw: string | null): RequestContext | null {
  const topic = parseContext(raw)?.topic;
  return topic ? { topic } : null;
}

function publicRequest(r: RequestRow & { voted?: number; author_name?: string | null }, me: UserRow | null, team = false) {
  return {
    id: r.id,
    number: r.number,
    title: r.title,
    body: r.body,
    status: r.status,
    votes: r.vote_count,
    // Somebody else's count leaves out what only the team can read.
    comments: team || (me && r.author_id === me.id) ? r.comment_count : r.comment_count - (r.private_comments ?? 0),
    shipNote: r.ship_note,
    shippedAt: r.shipped_at,
    context: team ? parseContext(r.context) : publicContext(r.context),
    ...(r.source ? { source: r.source, sourceUrl: r.source_url } : {}),
    ...(r.elsewhere_count ? { elsewhere: r.elsewhere_count } : {}),
    creditName: creditName(r),
    createdAt: r.created_at,
    voted: Boolean(r.voted),
    mine: me ? r.author_id === me.id : false,
    private: Boolean(r.private),
  };
}

/**
 * Whether this person may see a request in the widget. A private conversation (or anything in an app
 * that's in private mode) is only ever its author's; requests waiting for approval are too.
 */
function visibleTo(a: AppRow, r: RequestRow, me: UserRow | null): boolean {
  if (me && r.author_id === me.id) return true;
  if (a.private_mode || r.private) return false;
  return r.status !== "pending";
}

/** visibleTo as SQL, for lists. `me` is the bound parameter holding the person's id ("" when anonymous). */
const visibleSql = (a: AppRow, me: string) => (a.private_mode ? `r.author_id = ${me}` : `(r.private = 0 OR r.author_id = ${me})`);

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
const MAX_UPLOAD = 2 * 1024 * 1024;
const MAX_ATTACHMENTS = 3;
/** Team replies may carry a few more than a request does: "send me screenshots like these". */
const MAX_REPLY_IMAGES = 4;

/** Checks the first bytes, so a file can't claim to be an image and be something else. */
function sniffImage(b: Uint8Array): string | null {
  if (b.length > 12 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) {
    return "image/webp";
  }
  return null;
}

const uploadUrl = (origin: string, id: string) => `${origin}/v1/uploads/${id}`;

/** Where the request came from. The path never carries a query string or hash. */
function cleanContext(raw: unknown, trusted = false): RequestContext | null {
  if (!raw || typeof raw !== "object") return null;
  const { path, topic, meta, via, from, subject } = raw as { path?: unknown; topic?: unknown; meta?: unknown; via?: unknown; from?: unknown; subject?: unknown };
  const out: RequestContext = {};
  const p = cleanText(path, 200).split(/[?#]/)[0];
  if (p.startsWith("/")) out.path = p;
  const t = cleanText(topic, 60);
  if (t) out.topic = t;
  // Short labels from the app's own server, e.g. which wedding or which assistant it came through.
  if (meta && typeof meta === "object" && !Array.isArray(meta)) {
    const m: Record<string, string> = {};
    for (const [k, v] of Object.entries(meta as Record<string, unknown>).slice(0, 6)) {
      const key = cleanText(k, 40).replace(/[^\w .-]/g, "");
      const val = typeof v === "string" || typeof v === "number" ? cleanText(String(v), 120) : "";
      if (key && val) m[key] = val;
    }
    if (Object.keys(m).length) out.meta = m;
  }
  // Only the email inbox handler may say a message arrived by email, and from whom.
  if (trusted && via === "email") {
    out.via = "email";
    const f = cleanText(from, 200).toLowerCase();
    if (f) out.from = f;
    const sub = cleanText(subject, 200);
    if (sub) out.subject = sub;
  }
  return Object.keys(out).length ? out : null;
}

// Lists of ids go in as one JSON value: D1 refuses a query with more than 100 values, and an app passes 100 requests sooner or later.
// The + keeps SQLite on the request_id index; without it, it reads every app's pictures.
async function attachmentsFor(db: D1Database, requestIds: string[], origin: string): Promise<Map<string, { id: string; url: string }[]>> {
  const out = new Map<string, { id: string; url: string }[]>();
  if (!requestIds.length) return out;
  const { results } = await db
    .prepare(`SELECT id, request_id FROM uploads WHERE +comment_id IS NULL AND request_id IN (SELECT value FROM json_each(?)) ORDER BY created_at`)
    .bind(JSON.stringify(requestIds))
    .all<{ id: string; request_id: string }>();
  for (const u of results) out.set(u.request_id, [...(out.get(u.request_id) ?? []), { id: u.id, url: uploadUrl(origin, u.id) }]);
  return out;
}

/** Images on replies, by comment id. Same shape as a request's attachments. */
async function commentFilesFor(db: D1Database, commentIds: string[], origin: string): Promise<Map<string, { id: string; url: string }[]>> {
  const out = new Map<string, { id: string; url: string }[]>();
  if (!commentIds.length) return out;
  const { results } = await db
    .prepare(`SELECT id, comment_id FROM uploads WHERE comment_id IN (SELECT value FROM json_each(?)) ORDER BY created_at, id`)
    .bind(JSON.stringify(commentIds))
    .all<{ id: string; comment_id: string }>();
  for (const u of results) out.set(u.comment_id, [...(out.get(u.comment_id) ?? []), { id: u.id, url: uploadUrl(origin, u.id) }]);
  return out;
}

async function upsertUser(
  db: D1Database,
  appId: string,
  externalId: string,
  isAnon: boolean,
  email: string | null,
  name: string | null,
  limitKey?: string,
): Promise<UserRow> {
  const existing = await db
    .prepare("SELECT * FROM users WHERE app_id = ? AND external_id = ?")
    .bind(appId, externalId)
    .first<UserRow>();
  const t = now();
  if (!existing) {
    // Each new person is a row; cap how many one IP can mint per app per hour.
    if (limitKey && (await overLimit(db, limitKey, 60))) fail(429, "slow_down");
    await db
      .prepare(
        "INSERT INTO users (id, app_id, external_id, email, name, is_anon, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (app_id, external_id) DO NOTHING",
      )
      .bind(newId("usr"), appId, externalId, email, name, isAnon ? 1 : 0, t, t)
      .run();
    // A concurrent first request may have won the insert; read back whichever row exists.
    return (await db
      .prepare("SELECT * FROM users WHERE app_id = ? AND external_id = ?")
      .bind(appId, externalId)
      .first<UserRow>())!;
  }
  const changed = (email && email !== existing.email) || (name && name !== existing.name);
  if (changed || t - existing.last_seen_at > 60 * 60 * 1000) {
    await db
      .prepare("UPDATE users SET email = COALESCE(?, email), name = COALESCE(?, name), last_seen_at = ? WHERE id = ?")
      .bind(email, name, t, existing.id)
      .run();
  }
  return existing;
}

/**
 * Identity comes from headers:
 * - x-youasked-user: base64url JSON {id, email?, name?}, plus x-youasked-sig = hex HMAC-SHA256(secret key, id)
 * - x-youasked-anon: a random device id the widget keeps in localStorage
 * `onlyLook` finds the person without saving anything about them: for a search while they type.
 */
async function resolveUser(db: D1Database, app: AppRow, headers: Headers, onlyLook = false): Promise<UserRow | null> {
  const person = (externalId: string, isAnon: boolean, email: string | null, name: string | null) =>
    onlyLook
      ? db.prepare("SELECT * FROM users WHERE app_id = ? AND external_id = ?").bind(app.id, externalId).first<UserRow>()
      : upsertUser(db, app.id, externalId, isAnon, email, name, `newuser:${app.id}:${headers.get("cf-connecting-ip") ?? "unknown"}`);
  const rawUser = headers.get("x-youasked-user");
  if (rawUser) {
    let parsed: { id?: unknown; email?: unknown; name?: unknown };
    try {
      parsed = JSON.parse(decodeBase64Url(rawUser));
    } catch {
      fail(400, "bad_user_header");
    }
    const id = typeof parsed.id === "string" || typeof parsed.id === "number" ? String(parsed.id) : "";
    if (!id || id.length > 200) fail(400, "bad_user_id");
    const sig = headers.get("x-youasked-sig");
    const claimed = cleanText(parsed.email, 320) || null;
    // We only ever email an address the developer's server vouched for: the signature has to cover the
    // email as well as the id (signUser(secret, id, email)). A signature over the id alone still proves
    // who they are, but the email is dropped, so nobody can make us mail an address they typed in.
    let email: string | null = null;
    if (sig) {
      if (claimed && (await verifySignature(app.secret_key, id, sig, claimed))) email = claimed;
      else if (!(await verifySignature(app.secret_key, id, sig))) fail(401, "bad_signature");
    } else if (app.require_signature) {
      fail(401, "signature_required");
    }
    const name = cleanText(parsed.name, 120) || null;
    return person(`u:${id}`, false, email, name);
  }
  const anon = headers.get("x-youasked-anon");
  if (anon && /^[A-Za-z0-9-]{8,64}$/.test(anon)) {
    return person(`a:${anon}`, true, null, null);
  }
  return null;
}

function requireUser(c: Ctx): UserRow {
  const user = c.get("user");
  if (!user) fail(401, "identity_required");
  return user;
}

async function loadRequest(c: Ctx, id: string): Promise<RequestRow> {
  const row = await loadRequestById(c.env.DB, c.get("app").id, id);
  if (!row) fail(404, "not_found");
  return row;
}

const app = new Hono<{ Bindings: Env; Variables: Vars }>();

app.onError((err, c) => {
  if (err instanceof HTTPException) return err.getResponse();
  console.error(err);
  // The route pattern, not the raw path, so ids don't make every error its own alert.
  const route = `${c.req.method} ${c.req.routePath || new URL(c.req.url).pathname}`;
  const message = err instanceof Error ? err.message : String(err);
  // D1 refuses every query for the ~10s the nightly backup's export runs (scripts/backup-d1.sh, 03:15 SGT).
  // That's expected and brief: tell the caller to retry instead of alerting on a 500.
  if (/long-running export/i.test(message)) {
    c.header("Retry-After", "15");
    return c.json({ error: "busy" }, 503);
  }
  c.executionCtx.waitUntil(alert(c.env, `error:${route}:${message.slice(0, 80)}`, `500 on ${route}\n${message.slice(0, 500)}`));
  return c.json({ error: "internal" }, 500);
});

app.get("/", (c) => c.text("youasked api"));
// OpenAI's app portal checks that we control the MCP host by fetching this; the body is the token alone.
app.get("/.well-known/openai-apps-challenge", (c) =>
  c.env.OPENAI_APPS_CHALLENGE ? c.text(c.env.OPENAI_APPS_CHALLENGE.trim()) : c.text("not found", 404),
);
// Claude and ChatGPT show the MCP host's favicon next to the connector, so point it at the site's.
app.get("/favicon.ico", (c) => c.redirect("https://youasked.dev/favicon.ico", 301));
app.get("/admin", (c) => c.html(adminMovedPage(dashboardBase(c.env))));
app.get("/admin/legacy", (c) => c.html(adminPage));
app.route("/v1/hooks", hooks);
app.route("/v1/hooks", stripeHook);
app.route("/v1/auth", auth);
// Hosted MCP connector: OAuth server (metadata, registration, authorize, token) and the /mcp endpoint.
app.route("/", oauth);
app.route("/", mcpCard);
app.route("/", createMcp((req, env, ctx) => app.fetch(req, env, ctx)));
app.route("/v1", signup);
app.route("/v1", cli);

// ---------------------------------------------------------------- bootstrap

app.post("/v1/apps", async (c) => {
  const token = c.req.header("authorization")?.replace(/^Bearer /, "");
  if (!safeEqual(token, c.env.ADMIN_TOKEN)) fail(401, "unauthorized");
  const body = await c.req.json<{ name?: string; privateMode?: boolean }>().catch(() => ({}) as { name?: string; privateMode?: boolean });
  const name = cleanText(body.name, 80);
  if (!name) fail(400, "name_required");
  const row = {
    id: newId("app"),
    public_key: newId("ya_pub", 24),
    secret_key: newId("ya_sec", 32),
  };
  await c.env.DB.prepare(
    "INSERT INTO apps (id, name, public_key, secret_key, created_at, private_mode) VALUES (?, ?, ?, ?, ?, ?)",
  )
    .bind(row.id, name, row.public_key, row.secret_key, now(), body.privateMode === true ? 1 : 0)
    .run();
  return c.json({ id: row.id, name, publicKey: row.public_key, secretKey: row.secret_key });
});

// ---------------------------------------------------------------- admin (secret key)

const admin = new Hono<{ Bindings: Env; Variables: Vars }>();

admin.use("*", async (c, next) => {
  const key = c.req.header("authorization")?.replace(/^Bearer /, "");
  if (!key?.startsWith("ya_sec_")) fail(401, "unauthorized");
  const row = await c.env.DB.prepare("SELECT * FROM apps WHERE secret_key = ?").bind(key).first<AppRow>();
  if (!row) fail(401, "unauthorized");
  c.set("app", row);
  c.set("user", null);
  await next();
});

admin.get("/app", (c) => {
  const a = c.get("app");
  return c.json({
    id: a.id,
    name: a.name,
    watermark: Boolean(a.watermark),
    requireSignature: Boolean(a.require_signature),
    allowedOrigins: a.allowed_origins ? JSON.parse(a.allowed_origins) : null,
    moderation: a.moderation ?? "off",
    slug: a.slug,
    publicBoard: Boolean(a.public_board),
    description: a.description,
    publicUrl: publicUrl(c.env, a),
    nudge: readNudge(a.nudge),
    persona: readPersona(a.persona),
    privateMode: Boolean(a.private_mode),
    emailInbox: emailInboxInfo(c.env, a),
    appUrl: a.app_url ?? null,
    // Whoever holds the secret key was given this link when the app was made. Here again in case it got lost.
    ...(!a.workspace_id && a.claim_token ? { claimUrl: `${dashboardBase(c.env)}/claim?token=${a.claim_token}` } : {}),
  });
});

function emailInboxInfo(env: Env, a: AppRow) {
  let setup: SetupMessage | null = null;
  try {
    setup = a.email_setup ? (JSON.parse(a.email_setup) as SetupMessage) : null;
  } catch {
    setup = null;
  }
  return {
    enabled: Boolean(a.email_inbox),
    address: inboxAddress(env, a),
    domain: inboxDomain(env),
    lastEmailAt: a.email_last_at ?? null,
    setup,
    // replies go out from this address once verified (GET /app/sender checks live)
    sender: a.email_from ? { address: a.email_from, verified: Boolean(a.email_from_verified) } : null,
    // BCC on a reply sent from your own mailbox; {n} is the conversation number
    logAddress: logAddress(env, a, 0)?.replace("+l0@", "+l{n}@") ?? null,
  };
}

/** Reply from your own address: where it stands and the DNS records to add. */
admin.get("/app/sender", async (c) => c.json({ sender: await checkSender(c.env, c.get("app")) }));

admin.put("/app/sender", async (c) => {
  const body = await c.req.json<{ address?: string | null }>().catch(() => ({}) as { address?: string | null });
  const a = c.get("app");
  if (body.address === null || body.address === "") return c.json({ sender: await checkSender(c.env, await setSender(c.env, a, null)) });
  const address = cleanSenderAddress(body.address);
  if (!address) fail(400, "bad_address", { message: "Enter an email address like hello@yourapp.com." });
  const domain = address.split("@")[1];
  if (domain === "youasked.dev" || domain.endsWith(".youasked.dev") || /^(gmail|googlemail|outlook|hotmail|live|yahoo|icloud|me|proton|protonmail)\./.test(domain)) {
    fail(400, "own_domain_only", { message: "Use an address on your own domain, like hello@yourapp.com." });
  }
  const owner = await c.env.DB.prepare("SELECT app_id FROM sender_domains WHERE domain = ?").bind(domain).first<{ app_id: string }>();
  if (owner && owner.app_id !== a.id) fail(403, "domain_taken", { message: `${domain} is already used by another app on YouAsked.` });
  return c.json({ sender: await checkSender(c.env, await setSender(c.env, a, address)) });
});

/** Emails the spam check held back, with their text, newest first (the last 60 days). */
admin.get("/app/inbound/filtered", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT id, from_email, subject, body, reason, created_at FROM inbound_emails WHERE app_id = ? AND status = 'rejected' AND body IS NOT NULL AND created_at > ? ORDER BY created_at DESC LIMIT 50",
  )
    .bind(c.get("app").id, Date.now() - 60 * 86_400_000)
    .all<{ id: string; from_email: string; subject: string | null; body: string; reason: string | null; created_at: number }>();
  return c.json({ emails: (results ?? []).map((r) => ({ id: r.id, from: r.from_email, subject: r.subject, body: r.body, reason: r.reason, at: r.created_at })) });
});

/** Not spam after all: turn a filtered email into its conversation (or the reply it was). */
admin.post("/app/inbound/:id/restore", async (c) => {
  const a = c.get("app");
  const row = await c.env.DB.prepare("SELECT * FROM inbound_emails WHERE id = ? AND app_id = ? AND status = 'rejected' AND body IS NOT NULL")
    .bind(c.req.param("id"), a.id)
    .first<{ id: string; from_email: string; subject: string | null; body: string; message_id: string | null }>();
  if (!row) fail(404, "not_found");
  const out = await deliver(c.env, a, (req) => Promise.resolve(app.fetch(req, c.env, c.executionCtx)), {
    from: row.from_email, name: null, subject: row.subject ?? "", messageId: null, text: row.body, note: "", t: Date.now(), trusted: true,
  });
  if (!out.ok) fail(502, "restore_failed", { message: "Couldn't bring this email back. Try again." });
  await c.env.DB.prepare("UPDATE inbound_emails SET status = 'restored', request_id = ? WHERE id = ?").bind(out.requestId, row.id).run();
  return c.json({ ok: true, requestId: out.requestId });
});

/** An https link to the app for reply emails, or null when it isn't one. */
function appLink(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 300) return null;
  try {
    const u = new URL(value.trim());
    return u.protocol === "https:" && u.hostname.includes(".") && !u.username && !u.password ? u.toString() : null;
  } catch {
    return null;
  }
}

admin.patch("/app", async (c) => {
  const body = await c.req.json<{
    name?: string;
    watermark?: boolean;
    requireSignature?: boolean;
    allowedOrigins?: string[] | null;
    moderation?: string;
    slug?: string | null;
    publicBoard?: boolean;
    description?: string | null;
    /** Settings for the occasional prompt, or null to turn it off. */
    nudge?: Partial<Nudge> | null;
    /** Each person sees only their own conversations with the team. */
    privateMode?: boolean;
    /** Forwarded support email becomes private conversations (paid plans). */
    emailInbox?: boolean;
    /** Who the widget's messages come from, or null to clear it. The photo is set with POST /app/avatar. */
    persona?: Partial<Persona> | null;
    /** Where the button in reply emails opens the app (an https link), or null for no button. */
    appUrl?: string | null;
  }>();
  if (body.moderation !== undefined && body.moderation !== "off" && body.moderation !== "approve") fail(400, "bad_moderation");
  const a = c.get("app");
  const name = body.name === undefined ? a.name : cleanText(String(body.name), 60);
  if (!name) fail(400, "name_required");
  // The "Feedback by YouAsked" line comes off on the paid plans only.
  if (body.watermark === false && a.watermark && !a.always_live) {
    const { limits } = await entitlements(c.env, a);
    if (!limits?.removeBranding) fail(402, "upgrade_required", { upgrade: true, message: "Removing the YouAsked line is on the paid plans." });
  }
  const pubSettings = await publicSettings(c.env, a, body);
  const origins =
    body.allowedOrigins === undefined
      ? a.allowed_origins
      : body.allowedOrigins === null
        ? null
        : JSON.stringify(body.allowedOrigins.filter((o) => typeof o === "string").slice(0, 20));
  await c.env.DB.prepare("UPDATE apps SET name = ?, watermark = ?, require_signature = ?, allowed_origins = ?, moderation = ? WHERE id = ?")
    .bind(
      name,
      body.watermark === undefined ? a.watermark : body.watermark ? 1 : 0,
      body.requireSignature === undefined ? a.require_signature : body.requireSignature ? 1 : 0,
      origins,
      body.moderation ?? a.moderation ?? "off",
      a.id,
    )
    .run();
  if (body.nudge !== undefined) {
    const nudge = body.nudge === null ? null : JSON.stringify(normaliseNudge({ ...readNudge(a.nudge), ...body.nudge }));
    await c.env.DB.prepare("UPDATE apps SET nudge = ? WHERE id = ?").bind(nudge, a.id).run();
  }
  if (body.persona !== undefined) {
    const before = readPersona(a.persona);
    const next = body.persona === null ? null : normalisePersona({ ...before, ...body.persona });
    const empty = next && !next.name && !next.role && !next.avatar && !next.intro;
    await c.env.DB.prepare("UPDATE apps SET persona = ? WHERE id = ?").bind(next && !empty ? JSON.stringify(next) : null, a.id).run();
    // A photo we host that is no longer used goes.
    const old = ownUpload(before?.avatar);
    if (old && old !== ownUpload(next?.avatar)) c.executionCtx.waitUntil(c.env.UPLOADS.delete(old));
  }
  if (body.appUrl !== undefined) {
    const url = body.appUrl === null || body.appUrl === "" ? null : appLink(body.appUrl);
    if (body.appUrl && !url) fail(400, "bad_app_url");
    await c.env.DB.prepare("UPDATE apps SET app_url = ? WHERE id = ?").bind(url, a.id).run();
  }
  if (body.privateMode !== undefined) {
    // Conversations written while private stay private (requests.private) if this is switched off later.
    await c.env.DB.prepare("UPDATE apps SET private_mode = ? WHERE id = ?").bind(body.privateMode ? 1 : 0, a.id).run();
  }
  if (pubSettings) {
    await c.env.DB.prepare("UPDATE apps SET slug = ?, public_board = ?, description = ? WHERE id = ?")
      .bind(pubSettings.slug, pubSettings.public_board, pubSettings.description, a.id)
      .run();
  }
  if (body.emailInbox !== undefined) {
    if (body.emailInbox) {
      const paid = a.always_live ? true : (await entitlements(c.env, a)).paid;
      if (!paid) fail(402, "plan_required", { message: "The email inbox is part of the paid plans." });
    }
    // The address stays the same when it's switched off and on again, so forwarding rules keep working.
    const token = a.email_token ?? newInboxToken();
    await c.env.DB.prepare("UPDATE apps SET email_inbox = ?, email_token = ? WHERE id = ?").bind(body.emailInbox ? 1 : 0, token, a.id).run();
    return c.json({ ok: true, emailInbox: emailInboxInfo(c.env, { ...a, email_inbox: body.emailInbox ? 1 : 0, email_token: token }) });
  }
  return c.json({ ok: true });
});

/**
 * The photo for the widget's messages. Raw image body (png, jpeg or webp, up to 2 MB), like the widget's
 * uploads. Saved straight onto the app's persona; the previous photo is deleted. Returns its URL.
 */
admin.post("/app/avatar", async (c) => {
  const a = c.get("app");
  if (await overLimit(c.env.DB, `avatar:${a.id}`, 30)) fail(429, "slow_down");
  if (Number(c.req.header("content-length") ?? 0) > MAX_UPLOAD) fail(400, "too_large");
  const declared = (c.req.header("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!IMAGE_TYPES.includes(declared)) fail(400, "bad_image");
  const bytes = await c.req.arrayBuffer();
  if (bytes.byteLength > MAX_UPLOAD) fail(400, "too_large");
  if (sniffImage(new Uint8Array(bytes)) !== declared) fail(400, "bad_image");
  // Not in the uploads table, so the sweep for abandoned screenshots never touches it.
  const id = newId("upl", 24);
  await c.env.UPLOADS.put(id, bytes, { httpMetadata: { contentType: declared } });
  const url = uploadUrl(new URL(c.req.url).origin, id);
  const before = readPersona(a.persona);
  const next = normalisePersona({ ...before, avatar: url });
  await c.env.DB.prepare("UPDATE apps SET persona = ? WHERE id = ?").bind(JSON.stringify(next), a.id).run();
  const old = ownUpload(before?.avatar);
  if (old) c.executionCtx.waitUntil(c.env.UPLOADS.delete(old));
  return c.json({ url, persona: next }, 201);
});

admin.get("/requests", async (c) => {
  const status = c.req.query("status");
  const where = status && status !== "all" ? "AND r.status = ?" : "AND r.status != 'merged'";
  const stmt = c.env.DB.prepare(
    `SELECT r.*, u.email AS author_email, u.name AS author_name, u.is_anon AS author_anon, u.external_id AS author_ext,
            (SELECT COUNT(*) FROM early_access e WHERE e.request_id = r.id) AS early_count, ${LAST_MESSAGE_SQL}
     FROM requests r LEFT JOIN users u ON u.id = r.author_id
     WHERE r.app_id = ? ${where}
     ORDER BY CASE r.status WHEN 'in_progress' THEN 0 WHEN 'planned' THEN 1 WHEN 'open' THEN 2 ELSE 3 END,
              r.vote_count DESC, r.created_at DESC
     LIMIT 500`,
  );
  const { results } = await (status && status !== "all"
    ? stmt.bind(c.get("app").id, status)
    : stmt.bind(c.get("app").id)
  ).all<RequestRow & LastMessageCols & { author_email: string | null; author_name: string | null; author_anon: number; author_ext: string | null; early_count: number }>();
  const origin = new URL(c.req.url).origin;
  const files = await attachmentsFor(c.env.DB, results.map((r) => r.id), origin);
  return c.json({
    requests: results.map((r) => ({
      ...publicRequest(r, null, true),
      ...shareFields(c.env, c.get("app"), r),
      attachments: files.get(r.id) ?? [],
      earlyAccess: r.early_count,
      credit: Boolean(r.credit),
      author: { id: r.author_id, email: r.author_email, name: r.author_name, anonymous: Boolean(r.author_anon), appUserId: appUserId(r.author_ext) },
      updatedAt: r.updated_at,
      ...conversationFields(r),
    })),
  });
});

admin.get("/requests/:id", async (c) => {
  const r = await loadRequest(c, c.req.param("id"));
  const { results: comments } = await c.env.DB.prepare(
    `SELECT c.id, c.body, c.is_team, c.created_at, u.name, u.email FROM comments c
     LEFT JOIN users u ON u.id = c.user_id WHERE c.request_id = ? ORDER BY c.created_at`,
  )
    .bind(r.id)
    .all<{ id: string; body: string; is_team: number; created_at: number; name: string | null; email: string | null }>();
  const replyFiles = await commentFilesFor(c.env.DB, comments.map((cm) => cm.id), new URL(c.req.url).origin);
  const { results: voters } = await c.env.DB.prepare(
    `SELECT u.email, u.name, u.is_anon FROM votes v JOIN users u ON u.id = v.user_id
     WHERE v.request_id = ? ORDER BY v.created_at LIMIT 200`,
  )
    .bind(r.id)
    .all();
  const { results: early } = await c.env.DB.prepare(
    `SELECT u.email, u.name, u.is_anon FROM early_access e JOIN users u ON u.id = e.user_id
     WHERE e.request_id = ? ORDER BY e.created_at LIMIT 200`,
  )
    .bind(r.id)
    .all();
  const files = await attachmentsFor(c.env.DB, [r.id], new URL(c.req.url).origin);
  const conv = (await c.env.DB.prepare(`SELECT r.*, ${LAST_MESSAGE_SQL} FROM requests r WHERE r.id = ?`).bind(r.id).first<RequestRow & LastMessageCols>())!;
  const working = (await c.env.DB.prepare("SELECT COUNT(*) AS n FROM outcomes WHERE request_id = ? AND answer = 'working'").bind(r.id).first<{ n: number }>())?.n ?? 0;
  const author = await c.env.DB.prepare(
    `SELECT u.id, u.email, u.name, u.is_anon, u.external_id,
            (SELECT COUNT(*) FROM requests x WHERE x.author_id = u.id AND x.status != 'merged') AS conversations
     FROM users u WHERE u.id = ?`,
  )
    .bind(r.author_id)
    .first<{ id: string; email: string | null; name: string | null; is_anon: number; external_id: string; conversations: number }>();
  return c.json({
    request: { ...publicRequest(r, null, true), ...shareFields(c.env, c.get("app"), r), ...conversationFields(conv) },
    attachments: files.get(r.id) ?? [],
    comments: comments.map((cm) => ({ ...cm, attachments: replyFiles.get(cm.id) ?? [] })),
    voters,
    earlyAccess: early,
    author: author ? { id: author.id, email: author.email, name: author.name, anonymous: Boolean(author.is_anon), appUserId: appUserId(author.external_id), conversations: author.conversations } : null,
    linked: await linkedFor(c.env.DB, c.get("app").id, r),
    // Something that was broken: how many people answered "Working now" since the fix went out.
    fix: r.status === "shipped" && (kindOf(conv) === "broken" || working) ? { working } : null,
    // BCC this on a reply sent from your own mailbox and it's saved here (inbox.ts logTeamReply)
    logAddress: c.get("app").email_inbox ? logAddress(c.env, c.get("app"), r.number) : null,
  });
});

/** Inbox fields: the last message, whether the person is waiting on a reply, and how it's filed. */
function conversationFields(r: RequestRow & LastMessageCols) {
  return {
    last: lastMessage(r),
    needsReply: needsReply(r),
    stuck: stuckAfterFix(r),
    kind: kindOf(r),
    closedAt: r.closed_at ?? null,
    linkedTo: r.linked_to ?? null,
    linkedCount: r.linked_count ?? 0,
  };
}

/**
 * The request this conversation is filed under (if any), and every conversation filed under that
 * request, so the team can see all the people who asked for the same thing in one place.
 */
async function linkedFor(db: D1Database, appId: string, r: RequestRow) {
  const root = await rootOf(db, r);
  const { results } = await db
    .prepare(
      `SELECT r.*, u.email AS author_email, u.name AS author_name, u.is_anon AS author_anon, u.external_id AS author_ext, ${LAST_MESSAGE_SQL}
       FROM requests r LEFT JOIN users u ON u.id = r.author_id
       WHERE r.app_id = ?1 AND (r.id = ?2 OR r.linked_to = ?2) ORDER BY r.created_at`,
    )
    .bind(appId, root.id)
    .all<RequestRow & LastMessageCols & { author_email: string | null; author_name: string | null; author_anon: number; author_ext: string | null }>();
  if (results.length < 2) return null;
  return {
    root: { id: root.id, number: root.number, title: root.title, status: root.status, votes: root.vote_count },
    conversations: results.map((x) => ({
      id: x.id,
      number: x.number,
      title: x.title,
      body: x.body,
      status: x.status,
      createdAt: x.created_at,
      author: { id: x.author_id, email: x.author_email, name: x.author_name, anonymous: Boolean(x.author_anon), appUserId: appUserId(x.author_ext) },
      ...conversationFields(x),
    })),
  };
}

admin.patch("/requests/:id", async (c) => {
  const r = await loadRequest(c, c.req.param("id"));
  const body = await c.req.json<{ status?: string; title?: string; body?: string; shipNote?: string | null; private?: boolean; bug?: boolean }>();
  // Making a request private is one-way: turning a private conversation public could show
  // someone's own words or account details to everyone (asked for 26 Nov 2026).
  if (body.private === false && r.private) fail(400, "cant_make_public");
  if (body.private === true && !r.private) {
    await c.env.DB.prepare("UPDATE requests SET private = 1, updated_at = ? WHERE id = ?").bind(now(), r.id).run();
  }
  const status = (body.status ?? r.status) as Status;
  if (!(STATUSES as readonly string[]).includes(status) && status !== r.status) fail(400, "bad_status");
  if (body.title !== undefined || body.body !== undefined) {
    await c.env.DB.prepare("UPDATE requests SET title = ?, body = ?, updated_at = ? WHERE id = ?")
      .bind(
        body.title !== undefined ? cleanText(body.title, 120) || r.title : r.title,
        body.body !== undefined ? cleanText(body.body, 4000) : r.body,
        now(),
        r.id,
      )
      .run();
  }
  const shipNote = body.shipNote !== undefined ? cleanText(body.shipNote, 500) || null : undefined;
  // Before the notice goes out, so "it's live" already comes with "is it working now?".
  if (typeof body.bug === "boolean") {
    await sayKind(c.env.DB, r.id, body.bug);
  }
  const { notified, root, linked } = await setStatus(c.env.DB, r, status, shipNote, mailOf(c));
  // Picking Closed again after the person wrote back marks it done again.
  if (body.status === "closed" && r.status === "closed" && !r.closed_at) await setDone(c.env.DB, r, true);
  const after = await loadRequest(c, r.id);
  if (body.title !== undefined || body.body !== undefined || body.private === true) c.executionCtx.waitUntil(upsertRequests(c.env, [after]));
  return c.json({ request: { ...publicRequest(after, null, true), ...shareFields(c.env, c.get("app"), after) }, notified: notified > 0, told: notified, root: { number: root.number }, linked });
});

/**
 * Stores one image for a team reply and returns its upload id. Same checks as the widget's uploads
 * (png, jpeg or webp, up to 2 MB, first bytes must match). Unattached files are swept after a day.
 */
async function storeTeamImage(c: Ctx, bytes: ArrayBuffer, declared: string): Promise<{ id: string; url: string }> {
  const a = c.get("app");
  if (!IMAGE_TYPES.includes(declared)) fail(400, "bad_image");
  if (bytes.byteLength > MAX_UPLOAD) fail(400, "too_large");
  if (sniffImage(new Uint8Array(bytes)) !== declared) fail(400, "bad_image");
  if (await overLimit(c.env.DB, `team-upload:${a.id}`, 120)) fail(429, "slow_down");
  const id = newId("upl", 24);
  await c.env.UPLOADS.put(id, bytes, { httpMetadata: { contentType: declared } });
  await c.env.DB.prepare("INSERT INTO uploads (id, app_id, user_id, content_type, size, created_at) VALUES (?, ?, 'team', ?, ?, ?)")
    .bind(id, a.id, declared, bytes.byteLength, now())
    .run();
  return { id, url: uploadUrl(new URL(c.req.url).origin, id) };
}

/** Raw image body, like the widget's /uploads. Returns an id to pass as `attachments` when replying. */
admin.post("/uploads", async (c) => {
  if (Number(c.req.header("content-length") ?? 0) > MAX_UPLOAD) fail(400, "too_large");
  const declared = (c.req.header("content-type") ?? "").split(";")[0].trim().toLowerCase();
  return c.json(await storeTeamImage(c, await c.req.arrayBuffer(), declared), 201);
});

/**
 * A reply as the team. JSON `{ body, everyone?, attachments?: [upload ids] }` (images uploaded first with
 * POST /uploads), or multipart/form-data with `body`, `everyone` and up to 4 `images` files.
 * The text may be empty when there are images.
 */
admin.post("/requests/:id/comments", async (c) => {
  const r = await loadRequest(c, c.req.param("id"));
  let text: unknown;
  let everyone = false;
  let ids: string[] = [];
  // Who is replying: `as` in the body, or the dashboard proxy's x-youasked-as (the signed-in member).
  let as: unknown = (() => {
    try {
      return decodeURIComponent(c.req.header("x-youasked-as") ?? "");
    } catch {
      return "";
    }
  })();
  if ((c.req.header("content-type") ?? "").toLowerCase().startsWith("multipart/form-data")) {
    const form = await c.req.formData().catch(() => null);
    if (!form) fail(400, "bad_request");
    text = form.get("body");
    as = form.get("as") ?? as;
    everyone = form.get("everyone") === "true";
    const files = form.getAll("images").filter((f): f is File => typeof f !== "string");
    if (files.length > MAX_REPLY_IMAGES) fail(400, "too_many_images");
    for (const f of files) ids.push((await storeTeamImage(c, await f.arrayBuffer(), f.type.toLowerCase())).id);
  } else {
    const input = await c.req.json<{ body?: string; everyone?: boolean; attachments?: unknown; as?: string }>();
    text = input.body;
    if (input.as !== undefined) as = input.as;
    everyone = input.everyone === true;
    ids = (Array.isArray(input.attachments) ? input.attachments : []).filter((x): x is string => typeof x === "string" && /^upl_[a-z0-9]{24}$/.test(x));
    ids = [...new Set(ids)];
    if (ids.length > MAX_REPLY_IMAGES) fail(400, "too_many_images");
  }
  const body = cleanText(text, 2000);
  if (!body && !ids.length) fail(400, "body_required");
  // Only unused uploads of this app that the team made.
  if (ids.length) {
    const { results } = await c.env.DB.prepare(
      `SELECT id FROM uploads WHERE app_id = ? AND user_id = 'team' AND request_id IS NULL AND comment_id IS NULL AND id IN (${ids.map(() => "?").join(",")})`,
    )
      .bind(c.get("app").id, ...ids)
      .all<{ id: string }>();
    if (results.length !== ids.length) fail(400, "bad_attachment");
  }
  const out = await addTeamComment(c.env.DB, r, body, mailOf(c), { everyone, images: ids, bucket: c.env.UPLOADS, author: replierName(as) });
  const files = await commentFilesFor(c.env.DB, [out.id], new URL(c.req.url).origin);
  return c.json({ ...out, attachments: files.get(out.id) ?? [] });
});

/**
 * Fixes the text of a reply the team already sent: JSON `{ body }`. Only team replies, and the person isn't
 * told again (the reply they were told about now just reads differently). Images stay as they are; the text
 * may be emptied only when the reply has images.
 */
admin.patch("/requests/:id/comments/:commentId", async (c) => {
  const r = await loadRequest(c, c.req.param("id"));
  const cm = await c.env.DB.prepare("SELECT id FROM comments WHERE id = ? AND request_id = ? AND is_team = 1")
    .bind(c.req.param("commentId"), r.id)
    .first<{ id: string }>();
  if (!cm) fail(404, "not_found");
  const input = await c.req.json<{ body?: unknown }>().catch(() => ({}) as { body?: unknown });
  const body = cleanText(input.body, 2000);
  if (!body) {
    const files = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM uploads WHERE comment_id = ?").bind(cm.id).first<{ n: number }>();
    if (!files?.n) fail(400, "body_required");
  }
  await c.env.DB.prepare("UPDATE comments SET body = ? WHERE id = ?").bind(body, cm.id).run();
  return c.json({ id: cm.id, body });
});

/** Files a private conversation under another request; it follows that request's status from now on. */
admin.post("/requests/:id/link", async (c) => {
  const from = await loadRequest(c, c.req.param("id"));
  const into = await loadRequest(c, (await c.req.json<{ into?: string }>()).into ?? "");
  if (from.id === into.id) fail(400, "same_request");
  const root = await linkRequests(c.env.DB, from, into, mailOf(c));
  return c.json({ ok: true, root: { id: root.id, number: root.number, title: root.title, status: root.status } });
});

admin.post("/requests/:id/unlink", async (c) => {
  await unlinkRequest(c.env.DB, await loadRequest(c, c.req.param("id")));
  return c.json({ ok: true });
});

/** Done with a conversation (or not). The person writing again reopens it. */
admin.post("/requests/:id/done", async (c) => {
  const r = await loadRequest(c, c.req.param("id"));
  const { done } = await c.req.json<{ done?: boolean }>().catch(() => ({ done: true }));
  await setDone(c.env.DB, r, done !== false);
  return c.json({ ok: true, done: done !== false });
});

admin.post("/requests/:id/merge", async (c) => {
  const from = await loadRequest(c, c.req.param("id"));
  const into = await loadRequest(c, (await c.req.json<{ into?: string }>()).into ?? "");
  if (from.id === into.id) fail(400, "same_request");
  const { linked } = await mergeRequests(c.env.DB, from, into, mailOf(c));
  // A linked conversation is still its own request; a merged one leaves the search index.
  if (!linked) c.executionCtx.waitUntil(removeRequests(c.env, [from.id]));
  return c.json({ ok: true, linked });
});

admin.delete("/requests/:id", async (c) => {
  await purgeRequest(c.env, await loadRequest(c, c.req.param("id")));
  return c.json({ ok: true });
});

// ---- integrations

admin.get("/integrations", async (c) => {
  const origin = new URL(c.req.url).origin;
  const list = await loadIntegrations(c.env.DB, c.get("app").id);
  const out: Record<string, unknown> = {};
  for (const i of list) {
    if (i.kind === "telegram") {
      const cfg = i.config as TelegramConfig;
      out.telegram = {
        connected: Boolean(cfg.chatId),
        mode: cfg.shared ? "shared" : cfg.interactive === false ? "notify" : "interactive",
        chatTitle: cfg.chatTitle,
        botUsername: cfg.botUsername,
        link: cfg.linkCode ? `https://t.me/${cfg.botUsername}?start=${cfg.linkCode}` : null,
        groupLink: cfg.linkCode ? `https://t.me/${cfg.botUsername}?startgroup=${cfg.linkCode}` : null,
      };
    } else if (i.kind === "github") {
      const gc = i.config as GithubConfig;
      out.github = { payloadUrl: `${origin}/v1/hooks/github/${i.id}`, secret: gc.secret, repo: gc.repo ?? null, tokenConnected: Boolean(gc.tokenEnc) };
    } else if (i.kind === "webhook") {
      out.webhook = i.config;
    } else if (i.kind === "events") {
      const ec = i.config as EventsConfig;
      out.events = { url: ec.url, events: ec.events, secret: ec.secret };
    }
  }
  return c.json(out);
});

async function upsertIntegration(db: D1Database, appId: string, kind: string, config: unknown): Promise<string> {
  const existing = await db.prepare("SELECT id FROM integrations WHERE app_id = ? AND kind = ?").bind(appId, kind).first<{ id: string }>();
  if (existing) {
    await db.prepare("UPDATE integrations SET config = ? WHERE id = ?").bind(JSON.stringify(config), existing.id).run();
    return existing.id;
  }
  const id = newId("int");
  await db
    .prepare("INSERT INTO integrations (id, app_id, kind, config, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(id, appId, kind, JSON.stringify(config), now())
    .run();
  return id;
}

/**
 * Connects a Telegram bot: points its webhook here and returns a link that ties a chat to this app.
 * With mode "notify" and a chatId, it only posts to that chat and leaves the bot's updates alone,
 * for a bot that already runs something else.
 */
admin.put("/integrations/telegram", async (c) => {
  const { botToken, mode, chatId } = await c.req.json<{ botToken?: string; mode?: string; chatId?: string | number }>();
  if (!botToken || !/^\d+:[\w-]{30,}$/.test(botToken)) fail(400, "bad_bot_token");
  const me = await tg(c.env, botToken, "getMe", {});
  if (!me?.ok) fail(400, "bot_token_rejected");
  const appId = c.get("app").id;
  if (mode === "notify") {
    if (chatId === undefined) fail(400, "chat_id_required");
    const chat = await tg(c.env, botToken, "getChat", { chat_id: chatId });
    if (!chat?.ok) fail(400, "chat_not_found");
    const config: TelegramConfig = {
      botToken: await sealBotToken(c.env, botToken),
      botUsername: me.result.username,
      secret: "",
      linkCode: null,
      chatId: String(chat.result.id),
      chatTitle: chat.result.title ?? chat.result.first_name ?? null,
      interactive: false,
      dashboardUrl: `${new URL(c.req.url).origin}/admin`,
    };
    await upsertIntegration(c.env.DB, appId, "telegram", config);
    return c.json({ botUsername: config.botUsername, chatTitle: config.chatTitle, mode: "notify" });
  }
  const config: TelegramConfig = {
    botToken: await sealBotToken(c.env, botToken),
    botUsername: me.result.username,
    secret: newId("tgs", 32).replace("tgs_", ""),
    linkCode: newId("lnk", 12).replace("lnk_", ""),
    chatId: null,
    chatTitle: null,
  };
  const id = await upsertIntegration(c.env.DB, appId, "telegram", config);
  const hook = await tg(c.env, botToken, "setWebhook", {
    url: `${new URL(c.req.url).origin}/v1/hooks/telegram/${id}`,
    secret_token: config.secret,
    allowed_updates: ["message", "callback_query"],
    drop_pending_updates: true,
  });
  if (!hook?.ok) fail(502, "webhook_failed");
  return c.json({
    botUsername: config.botUsername,
    link: `https://t.me/${config.botUsername}?start=${config.linkCode}`,
    groupLink: `https://t.me/${config.botUsername}?startgroup=${config.linkCode}`,
  });
});

admin.put("/integrations/github", async (c) => {
  const appId = c.get("app").id;
  const existing = (await loadIntegrations(c.env.DB, appId)).find((i) => i.kind === "github");
  const config: GithubConfig = (existing?.config as GithubConfig) ?? { secret: newId("ghs", 32).replace("ghs_", "") };
  const id = await upsertIntegration(c.env.DB, appId, "github", config);
  return c.json({ payloadUrl: `${new URL(c.req.url).origin}/v1/hooks/github/${id}`, secret: config.secret, events: ["pull_request", "push"] });
});

admin.put("/integrations/webhook", async (c) => {
  const body = await c.req.json<{ url?: string; format?: string }>();
  let url: URL;
  try {
    url = new URL(body.url ?? "");
  } catch {
    fail(400, "bad_url");
  }
  if (url.protocol !== "https:") fail(400, "https_only");
  const format: WebhookConfig["format"] =
    body.format === "slack" || body.format === "discord" || body.format === "json"
      ? body.format
      : url.hostname.endsWith("slack.com")
        ? "slack"
        : url.hostname.includes("discord")
          ? "discord"
          : "json";
  await upsertIntegration(c.env.DB, c.get("app").id, "webhook", { url: url.toString(), format });
  return c.json({ ok: true, format });
});

// Signed webhooks to the app's own server: one endpoint per app, for the events it picks.
admin.put("/integrations/events", async (c) => {
  const body = await c.req.json<{ url?: string; events?: string[] }>();
  let url: URL;
  try {
    url = new URL(body.url ?? "");
  } catch {
    fail(400, "bad_url");
  }
  // http only for localhost, for local testing; a deployed Worker can't reach it anyway.
  if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) fail(400, "https_only");
  const events = (body.events ?? [...EVENT_TYPES]).filter((e): e is EventType => (EVENT_TYPES as readonly string[]).includes(e));
  if (!events.length) fail(400, "no_events");
  const appId = c.get("app").id;
  const existing = (await loadIntegrations(c.env.DB, appId)).find((i) => i.kind === "events");
  const config: EventsConfig = { url: url.toString(), events, secret: (existing?.config as EventsConfig | undefined)?.secret ?? newSecret() };
  await upsertIntegration(c.env.DB, appId, "events", config);
  return c.json(config);
});

admin.post("/integrations/events/rotate", async (c) => {
  const appId = c.get("app").id;
  const existing = (await loadIntegrations(c.env.DB, appId)).find((i) => i.kind === "events");
  if (!existing) fail(404, "not_found");
  const config: EventsConfig = { ...(existing.config as EventsConfig), secret: newSecret() };
  await upsertIntegration(c.env.DB, appId, "events", config);
  return c.json({ secret: config.secret });
});

admin.post("/integrations/events/test", async (c) => {
  const out = await sendTest(c.env, c.get("app").id);
  if (!out) fail(404, "not_found");
  return c.json(out);
});

admin.get("/integrations/events/deliveries", async (c) => {
  const limit = Math.min(Math.max(Number(c.req.query("limit")) || 50, 1), 100);
  return c.json({ deliveries: await listDeliveries(c.env.DB, c.get("app").id, limit) });
});

admin.post("/integrations/events/deliveries/:id/resend", async (c) => {
  const out = await resend(c.env, c.get("app").id, c.req.param("id"));
  if (!out) fail(404, "not_found");
  return c.json(out);
});

admin.delete("/integrations/:kind", async (c) => {
  const appId = c.get("app").id;
  const kind = c.req.param("kind");
  const existing = (await loadIntegrations(c.env.DB, appId)).find((i) => i.kind === kind);
  if (existing?.kind === "telegram" && (existing.config as TelegramConfig).interactive !== false) {
    const token = await botTokenFor(c.env, existing.config as TelegramConfig);
    if (token) await tg(c.env, token, "deleteWebhook", {});
  }
  await c.env.DB.prepare("DELETE FROM integrations WHERE app_id = ? AND kind = ?").bind(appId, kind).run();
  return c.json({ ok: true });
});

app.use("/v1/admin/*", cors({ origin: "*", allowHeaders: ["authorization", "content-type"], allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE"] }));
app.route("/v1/admin", agent);
app.route("/v1/admin", drafts);
app.route("/v1/admin", wake);
app.route("/v1/admin", quality({ announce: announceNew }));
app.route("/v1", unsubscribe);
app.route("/v1/admin", build);
app.route("/v1/admin", telegramConnect);
app.route("/v1/admin", listening);
app.route("/v1/admin", admin);

// The dashboard's door into the admin routes above, authenticated by session instead of secret key.
app.route("/v1/dash", createDash((req, env, ctx) => app.fetch(req, env, ctx)));

// ---------------------------------------------------------------- public (widget, publishable key)

// Screenshots are served without a key so a plain <img> works, in the widget, the dashboard and chat apps.
// The id is 24 random characters, so the link is the secret.
app.get("/v1/uploads/:id", async (c) => {
  const id = c.req.param("id");
  if (!/^upl_[a-z0-9]{24}$/.test(id)) fail(404, "not_found");
  // The smaller copy a coding agent gets. One fixed size, so a link can't be used to make endless versions.
  if (c.req.query("for") === "agent") {
    const small = await pictureForAgent(c.env, id);
    if (small) return new Response(small.bytes, { headers: { "content-type": small.type, "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" } });
  }
  const object = await c.env.UPLOADS.get(id);
  if (!object) fail(404, "not_found");
  return new Response(object.body, {
    headers: {
      "content-type": object.httpMetadata?.contentType ?? "application/octet-stream",
      "cache-control": "public, max-age=31536000, immutable",
      etag: object.httpEtag,
      "x-content-type-options": "nosniff",
      "cross-origin-resource-policy": "cross-origin",
      "access-control-allow-origin": "*",
    },
  });
});

const pub = new Hono<{ Bindings: Env; Variables: Vars }>();

pub.use(
  "*",
  cors({
    origin: (origin) => origin || "*",
    allowHeaders: ["content-type", "x-youasked-key", "x-youasked-user", "x-youasked-sig", "x-youasked-anon", "x-youasked-dev", "x-youasked-client", "x-youasked-platform"],
    allowMethods: ["GET", "POST", "DELETE"],
    maxAge: 86400,
  }),
);

pub.use("*", async (c, next) => {
  const key = c.req.header("x-youasked-key");
  if (!key) fail(401, "missing_key");
  const row = await c.env.DB.prepare("SELECT * FROM apps WHERE public_key = ?").bind(key).first<AppRow>();
  if (!row) fail(401, "invalid_key");
  if (row.allowed_origins) {
    const origin = c.req.header("origin");
    if (origin && !(JSON.parse(row.allowed_origins) as string[]).includes(origin)) fail(403, "origin_not_allowed");
  }
  // Test mode: an app that is neither paid for nor its workspace's free app (unclaimed apps, extra apps
  // left after a paid plan ends) only answers development clients (localhost, React Native dev builds),
  // and only for its first TEST_MODE_USERS people.
  const live = row.always_live ? true : (await entitlements(c.env, row)).live;
  const testModeMessage = `This app is in test mode. It works on localhost and in dev builds until it's claimed in a workspace or on a paid plan: ${dashboardBase(c.env)}`;
  if (!live && !isDevClient(c.req.raw.headers)) fail(402, "test_mode", { message: testModeMessage });
  // A search while someone types leaves nothing behind: not the text, not who it was.
  const onlyLook = c.req.path.endsWith("/requests/similar");
  if (live && !row.live_at && !onlyLook && !isDevClient(c.req.raw.headers)) {
    c.executionCtx.waitUntil(c.env.DB.prepare("UPDATE apps SET live_at = ? WHERE id = ? AND live_at IS NULL").bind(Date.now(), row.id).run().catch(() => {}));
  }
  c.set("app", row);
  c.set("mode", live ? "live" : "test");
  const user = await resolveUser(c.env.DB, row, c.req.raw.headers, onlyLook);
  if (!live && user) {
    const earlier = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE app_id = ? AND created_at < ?")
      .bind(row.id, user.created_at)
      .first<{ n: number }>();
    if ((earlier?.n ?? 0) >= TEST_MODE_USERS) fail(402, "test_mode", { message: testModeMessage });
  }
  c.set("user", user);
  await next();
});

pub.get("/config", async (c) => {
  const a = c.get("app");
  const me = c.get("user");
  let unseen: unknown[] = [];
  if (me) {
    const { results } = await c.env.DB.prepare(
      `SELECT n.id, n.kind, n.comment_id, r.id AS request_id, r.title, r.ship_note, cm.body AS reply, ${ASK_SQL} AS ask
       FROM notifications n
       JOIN requests r ON r.id = n.request_id
       LEFT JOIN comments cm ON cm.id = n.comment_id
       WHERE n.user_id = ? AND n.seen_at IS NULL AND NOT ${STALE_REPLY_SQL} ORDER BY n.created_at DESC LIMIT 8`,
    )
      .bind(me.id)
      .all<{ id: string; kind: string; comment_id: string | null; request_id: string; title: string; ship_note: string | null; reply: string | null; ask: number }>();
    const replyFiles = await commentFilesFor(c.env.DB, results.map((n) => n.comment_id).filter((x): x is string => Boolean(x)), new URL(c.req.url).origin);
    unseen = results.map((n) => ({
      replyAttachments: n.comment_id ? (replyFiles.get(n.comment_id) ?? []) : [],
      id: n.id,
      kind: n.kind,
      requestId: n.request_id,
      title: n.title,
      shipNote: n.ship_note,
      reply: n.reply,
      // They reported a problem, so "it's live" comes with "did it work?".
      ...(n.ask ? { ask: true } : {}),
    }));
  }
  return c.json({
    app: { name: a.name },
    mode: c.get("mode"),
    nudge: readNudge(a.nudge),
    persona: readPersona(a.persona),
    watermark: Boolean(a.watermark),
    identified: me ? !me.is_anon : false,
    // Credit names the person on the public share page, which private conversations never get.
    canCredit: me && !a.private_mode ? !me.is_anon && Boolean(me.name) : false,
    private: Boolean(a.private_mode),
    unseen,
    whatsNew: me ? await whatsNewFor(c.env.DB, a, me) : null,
  });
});

/**
 * What shipped since this person was last shown the list. Their "last visit" is last_whats_new_at,
 * set when they dismiss the list (or open the panel with it showing), not users.last_seen_at, which
 * moves hourly on any request. With nothing recorded yet it starts at the user's first visit, so
 * nobody is greeted with a backlog of things that shipped before they arrived. Anonymous visitors
 * are tracked the same way by their device id.
 */
async function whatsNewFor(db: D1Database, a: AppRow, me: UserRow) {
  const appId = a.id;
  // A fix they're asked about ("is it working now?") has its own card, and one they answered for is settled.
  const notAsked = `NOT EXISTS (SELECT 1 FROM notifications n WHERE n.request_id = r.id AND n.user_id = ?1 AND ${ASK_SQL})
         AND NOT EXISTS (SELECT 1 FROM outcomes o WHERE o.request_id = r.id AND o.user_id = ?1)`;
  const since = Math.max(me.last_whats_new_at ?? 0, me.created_at);
  const { results } = await db
    .prepare(
      `SELECT r.id, r.title, r.ship_note, r.shipped_at, r.credit, au.name AS author_name,
              (r.author_id = ?1 OR v.user_id IS NOT NULL) AS mine
       FROM requests r
       LEFT JOIN votes v ON v.request_id = r.id AND v.user_id = ?1
       LEFT JOIN users au ON au.id = r.author_id
       WHERE r.app_id = ?2 AND r.status = 'shipped' AND r.shipped_at > ?3 AND ${visibleSql(a, "?1")} AND ${notAsked}
       ORDER BY mine DESC, r.shipped_at DESC LIMIT 5`,
    )
    .bind(me.id, appId, since)
    .all<{ id: string; title: string; ship_note: string | null; shipped_at: number; mine: number }>();
  if (!results.length) return null;
  const total = await db
    .prepare(`SELECT COUNT(*) AS n FROM requests r WHERE r.app_id = ?2 AND r.status = 'shipped' AND r.shipped_at > ?3 AND ${visibleSql(a, "?1")} AND ${notAsked}`)
    .bind(me.id, appId, since)
    .first<{ n: number }>();
  return {
    since,
    total: total?.n ?? results.length,
    items: results.map((r) => ({ id: r.id, title: r.title, shipNote: r.ship_note, shippedAt: r.shipped_at, mine: Boolean(r.mine) })),
  };
}

pub.post("/whats-new/seen", async (c) => {
  const me = requireUser(c);
  await c.env.DB.prepare("UPDATE users SET last_whats_new_at = ? WHERE id = ?").bind(now(), me.id).run();
  return c.json({ ok: true });
});

pub.get("/requests", async (c) => {
  const a = c.get("app");
  const me = c.get("user");
  const sort = c.req.query("sort") === "new" ? "new" : "top";
  const filter = c.req.query("status") ?? "active";
  const statuses: string[] =
    filter === "active" ? ACTIVE : filter === "all" ? [...STATUSES] : (STATUSES as readonly string[]).includes(filter) ? [filter] : ACTIVE;
  // Closed requests are the team's housekeeping: only their author still sees them in the widget.
  const order =
    filter === "shipped" ? "r.shipped_at DESC" : sort === "new" ? "r.created_at DESC" : "r.vote_count DESC, r.created_at DESC";
  const { results } = await c.env.DB.prepare(
    `SELECT r.*, au.name AS author_name, (v.user_id IS NOT NULL) AS voted FROM requests r
     LEFT JOIN votes v ON v.request_id = r.id AND v.user_id = ?1
     LEFT JOIN users au ON au.id = r.author_id
     WHERE r.app_id = ?2 AND ${visibleSql(a, "?1")} AND r.status IN (${statuses.map((_, i) => `?${i + 3}`).join(",")})
       AND (r.status != 'closed' OR r.author_id = ?1)
     ORDER BY ${order} LIMIT 100`,
  )
    .bind(me?.id ?? "", a.id, ...statuses)
    .all<RequestRow & { voted: number; author_name: string | null }>();
  return c.json({ requests: results.map((r) => publicRequest(r, me)) });
});

/** Existing requests like what someone is typing. The text is used for this answer and then forgotten: no row, no log line, no cache. */
async function likeThis(c: Ctx, typed: unknown) {
  c.header("cache-control", "no-store");
  const a = c.get("app");
  const q = cleanText(typed, 200);
  // With "Only you" there's nothing of anyone else's to suggest, so there's no search at all.
  if (a.private_mode || q.length < 3) return c.json({ requests: [] });
  // Each lookup can run an embedding; typing is debounced, so this is plenty for a person.
  if (tooManyHere(`similar:${c.req.header("cf-connecting-ip") ?? "unknown"}`, 300)) fail(429, "slow_down");
  const me = c.get("user");
  const scored = await findSimilar(c.env, a.id, q, me?.id ?? "", undefined, me?.id ?? c.req.header("cf-connecting-ip") ?? "anon");
  return c.json({ requests: scored.filter((x) => visibleTo(a, x.r, me)).slice(0, 4).map((x) => publicRequest(x.r, me)) });
}

pub.post("/requests/similar", async (c) => likeThis(c, (await c.req.json<{ q?: unknown } | null>().catch(() => null))?.q));
// Widgets from before 2 January 2027 put the text in the address. They have to keep working, and wrangler.jsonc keeps addresses out of our logs.
pub.get("/requests/similar", (c) => likeThis(c, c.req.query("q")));

/**
 * Someone can take back a request they wrote while it's still only theirs: open or awaiting
 * approval, nobody else has voted, and the team hasn't replied. After that it belongs to everyone
 * who joined in, so it stays (the team can still remove it).
 */
async function canDeleteOwn(db: D1Database, r: RequestRow, me: UserRow | null): Promise<boolean> {
  if (!me || r.author_id !== me.id || (r.status !== "open" && r.status !== "pending")) return false;
  const others = await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM votes WHERE request_id = ?1 AND user_id != ?2)
            + (SELECT COUNT(*) FROM comments WHERE request_id = ?1 AND (is_team = 1 OR user_id IS NULL OR user_id != ?2)) AS n`,
    )
    .bind(r.id, me.id)
    .first<{ n: number }>();
  return (others?.n ?? 0) === 0;
}

pub.get("/requests/:id", async (c) => {
  const me = c.get("user");
  const r = await c.env.DB.prepare(
    `SELECT r.*, au.name AS author_name, (v.user_id IS NOT NULL) AS voted FROM requests r
     LEFT JOIN votes v ON v.request_id = r.id AND v.user_id = ?
     LEFT JOIN users au ON au.id = r.author_id
     WHERE r.id = ? AND r.app_id = ?`,
  )
    .bind(me?.id ?? "", c.req.param("id"), c.get("app").id)
    .first<RequestRow & { voted: number; author_name: string | null }>();
  if (!r) fail(404, "not_found");
  // Waiting for approval, or a private conversation: only the person who wrote it.
  if (!visibleTo(c.get("app"), r, me)) fail(404, "not_found");
  if (r.status === "merged" && r.merged_into) return c.json({ redirect: r.merged_into });
  const { results } = await c.env.DB.prepare(
    `SELECT c.id, c.body, c.is_team, c.created_at, c.user_id, u.name FROM comments c
     LEFT JOIN users u ON u.id = c.user_id WHERE c.request_id = ?1 AND (c.private = 0 OR ?2 = 1) ORDER BY c.created_at LIMIT 200`,
  )
    // Written while only the team could read the app: it stays between them and the person, whoever can see the request now.
    .bind(r.id, me && r.author_id === me.id ? 1 : 0)
    .all<{ id: string; body: string; is_team: number; created_at: number; user_id: string | null; name: string | null }>();
  const origin = new URL(c.req.url).origin;
  const files = await attachmentsFor(c.env.DB, [r.id], origin);
  const replyFiles = await commentFilesFor(c.env.DB, results.map((cm) => cm.id), origin);
  const early = me
    ? await c.env.DB.prepare("SELECT 1 AS x FROM early_access WHERE request_id = ? AND user_id = ?").bind(r.id, me.id).first()
    : null;
  return c.json({
    request: publicRequest(r, me),
    attachments: files.get(r.id) ?? [],
    earlyAccess: Boolean(early),
    canDelete: await canDeleteOwn(c.env.DB, r, me),
    comments: results.map((cm) => ({
      id: cm.id,
      body: cm.body,
      team: Boolean(cm.is_team),
      author: cm.is_team ? null : cm.name,
      mine: me ? cm.user_id === me.id : false,
      createdAt: cm.created_at,
      attachments: replyFiles.get(cm.id) ?? [],
    })),
  });
});

pub.delete("/requests/:id", async (c) => {
  const me = requireUser(c);
  const r = await c.env.DB.prepare("SELECT * FROM requests WHERE id = ? AND app_id = ?").bind(c.req.param("id"), c.get("app").id).first<RequestRow>();
  if (!r) fail(404, "not_found");
  if (!(await canDeleteOwn(c.env.DB, r, me))) {
    fail(403, "cant_delete", { message: "Other people have joined in on this one, so it stays. The team can still remove it." });
  }
  await purgeRequest(c.env, r);
  return c.json({ ok: true });
});

pub.post("/requests", async (c) => {
  const me = requireUser(c);
  const a = c.get("app");
  const body = await c.req
    .json<{ title?: string; body?: string; attachments?: unknown; context?: unknown; credit?: unknown; private?: unknown }>()
    .catch(() => ({}) as { title?: string; body?: string; attachments?: unknown; context?: unknown; credit?: unknown; private?: unknown });
  // A private conversation: only its author and the team ever see it. Apps in private mode make every
  // request one; otherwise a "message the team" entry point (open({ private: true })) asks for it.
  const priv = Boolean(a.private_mode) || body.private === true;
  const title = cleanText(body.title, 120);
  const inbound = c.req.header("x-youasked-inbound");
  const fromInbox = Boolean(inbound) && safeEqual(inbound, await inboundProof(c.env));
  const cleaned = cleanContext(body.context, fromInbox);
  const client = fromInbox ? null : clientInfo(c.req.raw.headers);
  const context = client ? { ...(cleaned ?? {}), client } : cleaned;
  const credit = body.credit === true && !me.is_anon && Boolean(me.name) && !priv ? 1 : 0;
  const uploadIds = (Array.isArray(body.attachments) ? body.attachments : [])
    .filter((x): x is string => typeof x === "string" && /^upl_[a-z0-9]{24}$/.test(x))
    .slice(0, MAX_ATTACHMENTS);
  const text = cleanText(body.body, 2000);
  if (title.length < 3) fail(400, "title_too_short");
  const recent = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM requests WHERE author_id = ? AND created_at > ?")
    .bind(me.id, now() - 60 * 60 * 1000)
    .first<{ n: number }>();
  if ((recent?.n ?? 0) >= 10) reject(429, "slow_down", "That's a lot of requests in an hour. Try again a bit later.");
  const verdict = await guardContent(c.env, c.req.raw.headers, a.id, "request", `${title}\n${text}`, fromInbox && c.req.header("x-youasked-known") === "1");
  // Moderation holds everything for approval; text that looks off is held even when moderation is off.
  // A private conversation is never shown to anyone else, so there is nothing to hold it back from.
  const status = !priv && (a.moderation === "approve" || verdict === "review") ? "pending" : "open";
  const id = newId("req");
  const t = now();
  const insert = () =>
    c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO requests (id, app_id, author_id, number, title, body, status, vote_count, context, credit, private, created_at, updated_at)
         VALUES (?1, ?2, ?3, (SELECT COALESCE(MAX(number), 0) + 1 FROM requests WHERE app_id = ?2), ?4, ?5, ?9, 1, ?7, ?8, ?10, ?6, ?6)`,
      ).bind(id, a.id, me.id, title, text, t, context ? JSON.stringify(context) : null, credit, status, priv ? 1 : 0),
      c.env.DB.prepare("INSERT INTO votes (request_id, user_id, created_at) VALUES (?, ?, ?)").bind(id, me.id, t),
      // Only the author's own, not-yet-used uploads can be attached.
      ...uploadIds.map((u) =>
        c.env.DB.prepare("UPDATE uploads SET request_id = ? WHERE id = ? AND user_id = ? AND app_id = ? AND request_id IS NULL").bind(id, u, me.id, a.id),
      ),
    ]);
  try {
    await insert();
  } catch {
    await insert(); // two requests raced for the same number; the retry takes the next one
  }
  const r = await loadRequest(c, id);
  const origin = new URL(c.req.url).origin;
  c.executionCtx.waitUntil(upsertRequests(c.env, [r]));
  await announceNew(c.env, c.executionCtx, a, r, origin);
  // Only for somebody in the app itself: an email that came in through the inbox isn't, and neither is the developer trying it out.
  if (!fromInbox && !isDevClient(c.req.raw.headers) && !isHomeNetwork(c.req.header("origin"))) c.executionCtx.waitUntil(tellOwner(c.env, a, r).catch((err) => console.error("[owner mail]", err)));
  const files = await attachmentsFor(c.env.DB, [r.id], origin);
  return c.json({ request: publicRequest({ ...r, voted: 1, author_name: me.name }, me), attachments: files.get(r.id) ?? [] }, 201);
});

pub.post("/requests/:id/vote", async (c) => {
  const me = requireUser(c);
  await limitIp(c.env.DB, c.req.raw.headers, `vote:${c.get("app").id}`, 120);
  const r = await loadRequest(c, c.req.param("id"));
  if (!visibleTo(c.get("app"), r, me)) fail(404, "not_found");
  // Nobody else can see a private conversation, so there's nothing to vote on.
  if (c.get("app").private_mode || r.private) fail(400, "private");
  if (r.status === "merged") fail(400, "merged");
  if (r.status === "pending") fail(400, "pending");
  const existing = await c.env.DB.prepare("SELECT 1 AS x FROM votes WHERE request_id = ? AND user_id = ?").bind(r.id, me.id).first();
  const t = now();
  await c.env.DB.batch([
    existing
      ? c.env.DB.prepare("DELETE FROM votes WHERE request_id = ? AND user_id = ?").bind(r.id, me.id)
      : c.env.DB.prepare("INSERT OR IGNORE INTO votes (request_id, user_id, created_at) VALUES (?, ?, ?)").bind(r.id, me.id, t),
    recount(c.env.DB, r.id, t),
  ]);
  const after = await loadRequest(c, r.id);
  return c.json({ voted: !existing, votes: after.vote_count });
});

pub.post("/requests/:id/comments", async (c) => {
  const me = requireUser(c);
  const r = await loadRequest(c, c.req.param("id"));
  if (!visibleTo(c.get("app"), r, me)) fail(404, "not_found");
  const input = await c.req.json<{ body?: string; attachments?: unknown }>().catch(() => ({}) as { body?: string; attachments?: unknown });
  const body = cleanText(input.body, 1000);
  // Up to 4 of their own, not-yet-used uploads (same rules as a request's screenshots).
  const ids = [...new Set((Array.isArray(input.attachments) ? input.attachments : []).filter((x): x is string => typeof x === "string" && /^upl_[a-z0-9]{24}$/.test(x)))].slice(0, MAX_REPLY_IMAGES);
  if (!body && !ids.length) fail(400, "body_required");
  const recent = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM comments WHERE user_id = ? AND created_at > ?")
    .bind(me.id, now() - 60 * 60 * 1000)
    .first<{ n: number }>();
  if ((recent?.n ?? 0) >= 30) reject(429, "slow_down", "That's a lot of comments in an hour. Try again a bit later.");
  // an email reply into a person's own conversation is never thrown away as spam (see inbox.ts)
  const inboundReply = c.req.header("x-youasked-inbound");
  const trustedReply = Boolean(inboundReply) && safeEqual(inboundReply, await inboundProof(c.env));
  if (body) await guardContent(c.env, c.req.raw.headers, c.get("app").id, "comment", body, trustedReply);
  const id = newId("cmt");
  const t = now();
  await c.env.DB.batch([
    ...ids.map((u) =>
      c.env.DB.prepare("UPDATE uploads SET comment_id = ?, request_id = ? WHERE id = ? AND user_id = ? AND app_id = ? AND request_id IS NULL AND comment_id IS NULL").bind(id, r.id, u, me.id, c.get("app").id),
    ),
    c.env.DB.prepare(`INSERT INTO comments (id, request_id, user_id, is_team, body, created_at, private) VALUES (?1, ?2, ?3, 0, ?4, ?5, ${onlyTeam("?2")})`).bind(
      id,
      r.id,
      me.id,
      body,
      t,
    ),
    // Writing again reopens a conversation the team had marked done.
    c.env.DB.prepare(`UPDATE requests SET ${COUNT_COMMENT}, updated_at = ?1, closed_at = NULL WHERE id = ?2`).bind(t, r.id),
    // Answering a reply means they've read it.
    c.env.DB.prepare("UPDATE notifications SET seen_at = ?1 WHERE user_id = ?2 AND request_id = ?3 AND kind = 'reply' AND seen_at IS NULL").bind(t, me.id, r.id),
  ]);
  c.executionCtx.waitUntil(notifyTeam(c.env, c.get("app").id, { kind: "comment", appName: c.get("app").name, request: r, author: me, body: body || `📷 ${ids.length === 1 ? "an image" : `${ids.length} images`}` }));
  c.executionCtx.waitUntil(wakeAgent(c.env, c.get("app").id));
  const files = await commentFilesFor(c.env.DB, [id], new URL(c.req.url).origin);
  return c.json({ comment: { id, body, team: false, author: me.name, mine: true, createdAt: t, attachments: files.get(id) ?? [] } }, 201);
});

/**
 * "Did it work?", asked once a fix is live: JSON `{ working, note? }`. "Still stuck" puts their words in the
 * conversation, which puts it back in front of the team (and their agent) like any new message.
 */
pub.post("/requests/:id/outcome", async (c) => {
  const me = requireUser(c);
  const a = c.get("app");
  const r = await loadRequest(c, c.req.param("id"));
  if (!visibleTo(a, r, me)) fail(404, "not_found");
  const input = await c.req.json<{ working?: unknown; note?: unknown }>().catch(() => ({}) as { working?: unknown; note?: unknown });
  if (typeof input.working !== "boolean") fail(400, "bad_request");
  const told = await c.env.DB.prepare("SELECT 1 AS x FROM notifications WHERE request_id = ? AND user_id = ? AND kind = 'shipped'").bind(r.id, me.id).first();
  if (r.status !== "shipped" || !told) fail(400, "not_live");
  const note = cleanText(input.note, 1000);
  if (note && !input.working) await guardContent(c.env, c.req.raw.headers, a.id, "comment", note);
  const said = await saveOutcome(c.env.DB, r, me.id, input.working, note);
  if (said) c.executionCtx.waitUntil(Promise.all([notifyTeam(c.env, a.id, { kind: "comment", appName: a.name, request: r, author: me, body: said }), wakeAgent(c.env, a.id)]));
  return c.json({ ok: true });
});

/** Takes the image as the raw request body (not multipart). Returns an id to pass as `attachments` when posting. */
pub.post("/uploads", async (c) => {
  const me = requireUser(c);
  const a = c.get("app");
  await limitIp(c.env.DB, c.req.raw.headers, "upload", 30);
  if (await overLimit(c.env.DB, `upload-app:${a.id}`, 300)) fail(429, "slow_down");
  if (Number(c.req.header("content-length") ?? 0) > MAX_UPLOAD) fail(400, "too_large");
  const declared = (c.req.header("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!IMAGE_TYPES.includes(declared)) fail(400, "bad_image");
  const recent = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM uploads WHERE user_id = ? AND created_at > ?")
    .bind(me.id, now() - 60 * 60 * 1000)
    .first<{ n: number }>();
  if ((recent?.n ?? 0) >= 12) fail(429, "slow_down");
  const bytes = await c.req.arrayBuffer();
  if (bytes.byteLength > MAX_UPLOAD) fail(400, "too_large");
  if (sniffImage(new Uint8Array(bytes)) !== declared) fail(400, "bad_image");
  const id = newId("upl", 24);
  await c.env.UPLOADS.put(id, bytes, { httpMetadata: { contentType: declared } });
  await c.env.DB.prepare("INSERT INTO uploads (id, app_id, user_id, content_type, size, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(id, a.id, me.id, declared, bytes.byteLength, now())
    .run();
  return c.json({ id, url: uploadUrl(new URL(c.req.url).origin, id) }, 201);
});

/** "Let me try it early": a toggle for people who voted on something planned or being built. */
pub.post("/requests/:id/early-access", async (c) => {
  const me = requireUser(c);
  const r = await loadRequest(c, c.req.param("id"));
  if (!visibleTo(c.get("app"), r, me)) fail(404, "not_found");
  if (r.status !== "planned" && r.status !== "in_progress") fail(400, "not_in_the_works");
  const voted = await c.env.DB.prepare("SELECT 1 AS x FROM votes WHERE request_id = ? AND user_id = ?").bind(r.id, me.id).first();
  if (!voted) fail(403, "vote_first");
  const existing = await c.env.DB.prepare("SELECT 1 AS x FROM early_access WHERE request_id = ? AND user_id = ?").bind(r.id, me.id).first();
  await (existing
    ? c.env.DB.prepare("DELETE FROM early_access WHERE request_id = ? AND user_id = ?").bind(r.id, me.id)
    : c.env.DB.prepare("INSERT OR IGNORE INTO early_access (request_id, user_id, created_at) VALUES (?, ?, ?)").bind(r.id, me.id, now())
  ).run();
  return c.json({ earlyAccess: !existing });
});

pub.get("/me/requests", async (c) => {
  const me = c.get("user");
  if (!me) return c.json({ requests: [] });
  const a = c.get("app");
  // In private mode this is the person's list of conversations: only what they wrote, newest
  // activity first, with the last message and whether the team's reply is still unread.
  const { results } = await c.env.DB.prepare(
    `SELECT r.*, au.name AS author_name, (v.user_id IS NOT NULL) AS voted, ${lastMessageSql("AND (private = 0 OR r.author_id = ?1)")},
            (SELECT COUNT(*) FROM notifications n WHERE n.request_id = r.id AND n.user_id = ?1 AND n.seen_at IS NULL) AS unread
     FROM requests r
     LEFT JOIN votes v ON v.request_id = r.id AND v.user_id = ?1
     LEFT JOIN users au ON au.id = r.author_id
     WHERE r.app_id = ?2 AND r.status != 'merged' AND ${a.private_mode ? "r.author_id = ?1" : `(r.author_id = ?1 OR (v.user_id IS NOT NULL AND r.private = 0))`}
     ORDER BY COALESCE(last_at, r.created_at) DESC LIMIT 100`,
  )
    .bind(me.id, a.id)
    .all<RequestRow & LastMessageCols & { voted: number; author_name: string | null; unread: number }>();
  return c.json({
    requests: results.map((r) => {
      const last = lastMessage(r);
      // Unread means the team has the last word and they haven't opened it since.
      return { ...publicRequest(r, me), last, unread: r.unread > 0 && last.team };
    }),
  });
});

pub.post("/notifications/seen", async (c) => {
  const me = requireUser(c);
  const { ids } = await c.req.json<{ ids?: string[] }>().catch(() => ({ ids: [] as string[] }));
  const list = (ids ?? []).filter((x) => typeof x === "string").slice(0, 50);
  if (list.length) {
    await c.env.DB.prepare(
      `UPDATE notifications SET seen_at = ? WHERE user_id = ? AND id IN (${list.map(() => "?").join(",")})`,
    )
      .bind(now(), me.id, ...list)
      .run();
  }
  return c.json({ ok: true });
});

// Before the widget routes below, which demand a key on everything under /v1.
app.route("/v1/public", publicBoards);
app.route("/v1", pub);

/** Screenshots uploaded but never attached to a request (the person gave up), older than a day. */
async function sweepUploads(env: Env): Promise<void> {
  const { results } = await env.DB.prepare("SELECT id FROM uploads WHERE request_id IS NULL AND created_at < ? LIMIT 500")
    .bind(now() - 24 * 60 * 60 * 1000)
    .all<{ id: string }>();
  if (!results.length) return;
  const ids = results.map((r) => r.id);
  await env.UPLOADS.delete(ids);
  await env.DB.batch(ids.map((id) => env.DB.prepare("DELETE FROM uploads WHERE id = ?").bind(id)));
}

async function tick(env: Env, at: Date) {
  const daily = at.getUTCHours() === 2 && at.getUTCMinutes() >= 30 && at.getUTCMinutes() < 40;
  await Promise.all([sweepDeliveries(env, daily), sealTelegramTokens(env), wakeDue(env), resumeMail(env), forgetCounts(env.DB), ...(daily ? [runListening(env), sweepUploads(env), forgetAddresses(env)] : [])]);
}

/**
 * Security headers on every API response (audit M2, 18 Dec 2026). HSTS and nosniff everywhere. The anti-framing
 * headers only go on HTML (the admin pages, OAuth errors, unsubscribe pages): the JSON, image and widget routes are
 * read cross-origin by customer apps and must stay exactly as they were, so no CORP/COEP and nothing that changes CORS.
 */
export function withSecurityHeaders(res: Response): Response {
  if (res.status === 101) return res;
  const out = new Response(res.body, res);
  const h = out.headers;
  h.set("strict-transport-security", "max-age=31536000");
  h.set("x-content-type-options", "nosniff");
  if (!h.has("referrer-policy")) h.set("referrer-policy", "strict-origin-when-cross-origin");
  if ((h.get("content-type") ?? "").startsWith("text/html")) {
    h.set("x-frame-options", "DENY");
    if (!h.has("content-security-policy")) h.set("content-security-policy", "frame-ancestors 'none'");
  }
  return out;
}

/** What the youasked.dev worker may do here, over its service binding: add to our daily totals (counts.ts). Not reachable from the internet. */
export class Counter extends WorkerEntrypoint<Env> {
  add(step: string, what: string, who?: string) {
    return count(this.env, step, what, who);
  }
}

export default {
  fetch: async (req: Request, env: Env, ctx: ExecutionContext) => withSecurityHeaders(await app.fetch(req, env, ctx)),
  // Support email forwarded to <app>-<token>@in.youasked.dev (Cloudflare Email Routing → this Worker).
  async email(message: ForwardableEmailMessage, env: Env, ctx: ExecutionContext) {
    try {
      await handleEmail(message, env, (req) => Promise.resolve(app.fetch(req, env, ctx)));
    } catch (err) {
      console.error("[inbox]", err instanceof Error ? err.message : err);
      await alert(env, "inbox:error", `An email to the inbox failed: ${err instanceof Error ? err.message : String(err)}`, 30 * 60_000);
      // Let the sender's server retry rather than lose the email.
      throw err;
    }
  },
  async scheduled(event: ScheduledController, env: Env, ctx: ExecutionContext) {
    // Two triggers (see wrangler.jsonc): the 10-minute tick (webhook retries, plus the daily Heard
    // elsewhere scan and upload sweep at 02:30 UTC), and the weekly digest.
    ctx.waitUntil(
      (event.cron === TEN_MIN_CRON ? tick(env, new Date(event.scheduledTime)) : sendDigests(env)).catch((err) =>
        alert(env, `cron:${event.cron}`, `Scheduled job ${event.cron} failed: ${err instanceof Error ? err.message : String(err)}`, 6 * 60 * 60_000),
      ),
    );
  },
};
