// Email inbox: a developer forwards their support address (hello@theirapp.com) to
// <name>-<token>@in.youasked.dev with one rule in Gmail, Workspace, Outlook or Cloudflare. Cloudflare
// Email Routing hands every message for in.youasked.dev to this Worker's email() handler, and each
// email becomes a private conversation (or a reply in one), through the same public API the widget
// uses, so spam checks, rate limits, private mode and team alerts behave exactly the same.
//
// Replies from the team go back by email with Reply-To <address>+r<number>@in.youasked.dev, so the
// customer's next email threads into the same conversation.
import { addTeamComment, loadRequestByNumber } from "./actions";
import PostalMime, { type Email as Parsed } from "postal-mime";
import { hmacHex, newId } from "./lib";
import { entitlements } from "./plans";
import { notifyInboxSetup } from "./notify";
import type { AppRow, Env } from "./types";

export const inboxDomain = (env: Env) => (env.INBOX_DOMAIN ?? "in.youasked.dev").toLowerCase();

/** The app's forwarding address, e.g. keep-this-day-8f3k2m9q@in.youasked.dev. */
export function inboxAddress(env: Env, a: Pick<AppRow, "name"> & { email_token?: string | null }): string | null {
  if (!a.email_token) return null;
  const name = a.name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24).replace(/-+$/, "") || "app";
  return `${name}-${a.email_token}@${inboxDomain(env)}`;
}

/** Where a reply to conversation #n should be sent so it threads back. */
export function replyAddress(env: Env, a: Pick<AppRow, "name"> & { email_token?: string | null }, n: number): string | null {
  const base = inboxAddress(env, a);
  if (!base) return null;
  const [local, domain] = base.split("@");
  return `${local}+r${n}@${domain}`;
}

/**
 * BCC this on a reply sent from the team's own mailbox (Gmail, Outlook) and it is saved on conversation #n
 * as a team reply, without emailing the person again. Only accepted from the app's sender address or a
 * team member's email.
 */
export function logAddress(env: Env, a: Pick<AppRow, "name"> & { email_token?: string | null }, n: number): string | null {
  const base = inboxAddress(env, a);
  if (!base) return null;
  const [local, domain] = base.split("@");
  return `${local}+l${n}@${domain}`;
}

export function newInboxToken(): string {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => abc[b % abc.length]).join("");
}

/** Proves to our own API that a request comes from this handler, so it may set via/from/subject. */
export const inboundProof = (env: Env) => hmacHex(env.TOKEN_ENC_KEY ?? env.ADMIN_TOKEN, "inbound-email");

// ── reading an email ─────────────────────────────────────────────────────────────────────────────

export type SetupMessage = { from: string; subject: string; code: string | null; link: string | null; at: number };

const SETUP_SENDERS = /(forwarding-noreply@google\.com|@accounts\.google\.com|@notify\.cloudflare\.com|@cloudflare\.com|@microsoft\.com|@outlook\.com|@accountprotection\.microsoft\.com|@fastmail\.com|@zoho\.com|@protonmail\.com|@proton\.me)$/i;
const SETUP_SUBJECT = /(forwarding confirmation|confirm (your )?(forwarding|email|address)|verify (your )?(email|address|destination)|email routing.*verif|destination address)/i;

/** A "confirm this forwarding address" message from Gmail, Outlook, Cloudflare and so on. */
export function readSetupMessage(from: string, subject: string, text: string, html: string): SetupMessage | null {
  if (!SETUP_SENDERS.test(from) && !SETUP_SUBJECT.test(subject)) return null;
  if (!SETUP_SUBJECT.test(subject) && !/confirm|verif/i.test(text.slice(0, 600))) return null;
  const code = subject.match(/\(#(\d{6,12})\)/)?.[1] ?? text.match(/(?:confirmation|verification)\s+code[^0-9]{0,40}(\d{6,12})/i)?.[1] ?? null;
  const links = [...`${text}\n${html}`.matchAll(/https:\/\/[^\s"'<>)]+/g)].map((m) => m[0].replace(/&amp;/g, "&"));
  const link = links.find((u) => /(verify|confirm|mail-settings|vf-|forward|email-routing|destination)/i.test(u) && !/unsubscribe|support|help|policies|privacy/i.test(u)) ?? null;
  return { from, subject: subject.slice(0, 200), code, link, at: Date.now() };
}

/** Bounces, auto-replies, newsletters and our own mail: never a conversation. */
export function isAutomated(parsed: Parsed, from: string, env: Env): string | null {
  const h = new Map(parsed.headers.map((x) => [x.key.toLowerCase(), x.value.toLowerCase()]));
  if (/^(mailer-daemon|postmaster|bounce|bounces)@/i.test(from)) return "bounce";
  if (from.endsWith("@youasked.dev") || from.endsWith(`@${inboxDomain(env)}`)) return "loop";
  const auto = h.get("auto-submitted");
  if (auto && auto !== "no") return "auto-reply";
  if (h.has("x-autoreply") || h.has("x-autorespond") || /^(auto|automatic) ?(reply|response)|out of (the )?office/i.test(parsed.subject ?? "")) return "auto-reply";
  if (/\b(bulk|list|junk)\b/.test(h.get("precedence") ?? "")) return "bulk";
  if (h.has("list-unsubscribe") && h.has("list-id")) return "newsletter";
  return null;
}

/** The new text of an email: quoted history, forwarded headers and signatures removed. */
export function newText(parsed: Parsed): string {
  const raw = (parsed.text ?? htmlToText(parsed.html ?? "")).replace(/\r\n/g, "\n");
  const lines = raw.split("\n");
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^(--|__)\s*$/.test(l)) break; // signature delimiter
    if (/^\s*_{8,}\s*$/.test(l)) break; // Outlook puts a line of underscores above the quoted email
    if (/^On .{4,200}wrote:\s*$/i.test(l) || /^On .{4,200}$/i.test(l) && /wrote:\s*$/i.test(lines[i + 1] ?? "")) break;
    if (/^-{2,}\s*(Original Message|Forwarded message)\s*-{2,}/i.test(l)) break;
    // "From: Name" then "Sent:" or "Date:" (the address can wrap onto its own line first)
    if (/^\*?From:\*? .+/i.test(l) && lines.slice(i + 1, i + 4).some((x) => /^\*?(Sent|Date):\*? .+/i.test(x))) break;
    if (/^Sent from my (iPhone|iPad|Android|Galaxy|mobile)/i.test(l.trim())) break;
    if (/^(Get Outlook for (iOS|Android)|Sent from (Outlook|Mail for Windows|Yahoo Mail))\b/i.test(l.trim())) break;
    if (/^>/.test(l)) continue;
    out.push(l);
  }
  const text = out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return text || raw.trim();
}

function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<blockquote[\s\S]*?<\/blockquote>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

export const cleanSubject = (s: string) => s.replace(/^\s*((re|fwd?|aw|sv|antw)\s*(\[\d+\])?\s*:\s*)+/i, "").replace(/\s*\[YA-\d+\]\s*/gi, " ").replace(/\s+/g, " ").trim();

/** Which part of the address is the app, and which conversation (from +r<n>), if any. */
export function parseRecipient(to: string, env: Env): { token: string; thread: number | null; log?: number } | null {
  const [local, domain] = to.toLowerCase().trim().split("@");
  if (!local || domain !== inboxDomain(env)) return null;
  const [name, tag] = local.split("+");
  const token = name.split("-").pop() ?? "";
  if (!/^[a-z0-9]{8}$/.test(token)) return null;
  const n = tag?.match(/^r(\d{1,7})$/)?.[1];
  const l = tag?.match(/^l(\d{1,7})$/)?.[1];
  return { token, thread: n ? Number(n) : null, ...(l ? { log: Number(l) } : {}) };
}

// ── the handler ──────────────────────────────────────────────────────────────────────────────────

type Dispatch = (req: Request) => Promise<Response>;

async function log(env: Env, appId: string, row: { requestId?: string | null; messageId?: string | null; from?: string | null; subject?: string | null; status: string; reason?: string | null; body?: string | null }) {
  await env.DB.prepare(
    "INSERT INTO inbound_emails (id, app_id, request_id, message_id, from_email, subject, status, reason, body, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  )
    // a filtered email keeps its text, so the team can read it and bring it back (Filtered in the dashboard)
    .bind(newId("ibx"), appId, row.requestId ?? null, row.messageId ?? null, row.from ?? null, (row.subject ?? "").slice(0, 200) || null, row.status, row.reason ?? null, row.body ? row.body.slice(0, 4000) : null, Date.now())
    .run();
}

/** The number of this person's latest conversation whose subject matches a "Re:" subject, within 90 days. */
async function threadBySubject(env: Env, userId: string, subject: string, t: number): Promise<number | null> {
  if (!/^\s*(re|aw|sv|antw)\s*:/i.test(subject)) return null;
  const want = cleanSubject(subject).toLowerCase();
  if (!want) return null;
  const { results } = await env.DB.prepare("SELECT number, title, context FROM requests WHERE author_id = ? AND created_at > ? ORDER BY created_at DESC LIMIT 20")
    .bind(userId, t - 90 * 86_400_000)
    .all<{ number: number; title: string; context: string | null }>();
  for (const r of results ?? []) {
    let s = "";
    try { s = (JSON.parse(r.context ?? "{}") as { subject?: string }).subject ?? ""; } catch { /* not JSON */ }
    if (cleanSubject(s || r.title).toLowerCase() === want) return r.number;
  }
  return null;
}

const b64url = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export async function handleEmail(message: ForwardableEmailMessage, env: Env, dispatch: Dispatch): Promise<void> {
  // The zone's catch-all points here, so mail for any other youasked.dev address keeps going where it
  // always went (the team's inbox), untouched.
  const domain = message.to.toLowerCase().split("@")[1] ?? "";
  if (domain !== inboxDomain(env)) {
    if (env.CATCHALL_FORWARD) {
      await message.forward(env.CATCHALL_FORWARD);
      return;
    }
    // Nowhere to send it: the sender gets it back, so nothing disappears unseen.
    console.error("inbox: mail for another address came in and CATCHALL_FORWARD isn't set");
    return message.setReject("This address doesn't take email");
  }
  const rcpt = parseRecipient(message.to, env);
  if (!rcpt) return message.setReject("Unknown address");
  const a = await env.DB.prepare("SELECT * FROM apps WHERE email_token = ?").bind(rcpt.token).first<AppRow & { email_inbox: number; email_token: string }>();
  if (!a) return message.setReject("Unknown address");
  if (message.rawSize > 12 * 1024 * 1024) {
    await log(env, a.id, { status: "rejected", reason: "too-large" });
    return message.setReject("Message too large");
  }

  const parsed = await PostalMime.parse(await new Response(message.raw).arrayBuffer());
  const from = (parsed.from?.address ?? message.from ?? "").trim().toLowerCase();
  const name = (parsed.from?.name ?? "").trim().slice(0, 120) || null;
  const subject = (parsed.subject ?? "").trim();
  const messageId = (parsed.messageId ?? "").slice(0, 300) || null;
  const t = Date.now();

  // Setup mail first: the forwarding confirmation has to get through even before the inbox is on.
  const setup = readSetupMessage(from, subject, parsed.text ?? "", parsed.html ?? "");
  if (setup) {
    await env.DB.prepare("UPDATE apps SET email_setup = ?, email_last_at = ? WHERE id = ?").bind(JSON.stringify(setup), t, a.id).run();
    await log(env, a.id, { messageId, from, subject, status: "setup" });
    await notifyInboxSetup(env, a.id, a.name, setup).catch(() => {});
    return;
  }

  if (!a.email_inbox) {
    await log(env, a.id, { messageId, from, subject, status: "rejected", reason: "inbox-off" });
    return message.setReject("This inbox is turned off");
  }
  const paid = a.always_live ? true : (await entitlements(env, a)).paid;
  if (!paid) {
    await log(env, a.id, { messageId, from, subject, status: "rejected", reason: "plan" });
    return message.setReject("This inbox needs a paid YouAsked plan");
  }
  if (rcpt.log && from) return logTeamReply(env, a, rcpt.log, { from, name, subject, messageId, parsed });
  if (!from || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(from)) {
    await log(env, a.id, { messageId, subject, status: "dropped", reason: "no-sender" });
    return;
  }
  const automated = isAutomated(parsed, from, env);
  if (automated) {
    await log(env, a.id, { messageId, from, subject, status: "dropped", reason: automated });
    return;
  }
  if (messageId) {
    const seen = await env.DB.prepare("SELECT 1 FROM inbound_emails WHERE app_id = ? AND message_id = ? AND status IN ('conversation','reply')").bind(a.id, messageId).first();
    if (seen) return;
  }
  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM inbound_emails WHERE app_id = ? AND from_email = ? AND created_at > ?")
    .bind(a.id, from, t - 60 * 60 * 1000)
    .first<{ n: number }>();
  if ((recent?.n ?? 0) >= 12) {
    await log(env, a.id, { messageId, from, subject, status: "dropped", reason: "rate" });
    return;
  }

  const text = newText(parsed);
  const files = (parsed.attachments ?? []).filter((f) => f.disposition !== "inline" || !f.contentId);
  const note = files.length ? `\n\n📎 ${files.length === 1 ? "1 attachment" : `${files.length} attachments`} in the original email: ${files.map((f) => f.filename || f.mimeType).slice(0, 5).join(", ")}` : "";

  await deliver(env, a, dispatch, { from, name, subject, messageId, text, note, t, thread: rcpt.thread });
}

/**
 * Turn an email into a conversation, or a reply in one. `trusted` (restoring a filtered email from the
 * dashboard) lets it past the spam check, like someone who has written before.
 */
export async function deliver(
  env: Env,
  a: AppRow,
  dispatch: Dispatch,
  m: { from: string; name: string | null; subject: string; messageId: string | null; text: string; note: string; t: number; thread?: number | null; trusted?: boolean },
): Promise<{ ok: boolean; requestId: string | null }> {
  const { from, name, subject, messageId, text, note, t } = m;
  // Who it is: someone the app already signed in with this email joins their own history;
  // otherwise an email-only person (marked not verified in the dashboard).
  const known = await env.DB.prepare(
    "SELECT external_id FROM users WHERE app_id = ? AND lower(email) = ? AND is_anon = 0 AND external_id LIKE 'u:%' ORDER BY (external_id LIKE 'u:email:%'), created_at LIMIT 1",
  )
    .bind(a.id, from)
    .first<{ external_id: string }>();
  const userId = known ? known.external_id.slice(2) : `email:${from}`;
  const person = await env.DB.prepare("SELECT u.id FROM users u WHERE u.app_id = ? AND u.external_id = ? AND EXISTS (SELECT 1 FROM requests r WHERE r.author_id = u.id)")
    .bind(a.id, `u:${userId}`)
    .first<{ id: string }>();
  const sig = await hmacHex(a.secret_key, `${userId}\n${from}`);
  const headers = {
    "content-type": "application/json",
    "x-youasked-key": a.public_key,
    "x-youasked-user": b64url(JSON.stringify({ id: userId, email: from, ...(name ? { name } : {}) })),
    "x-youasked-sig": sig,
    "x-youasked-platform": "email",
    "x-youasked-inbound": await inboundProof(env),
    // someone who has written to this app before is never thrown away as spam, only held (spam.ts)
    ...(person || m.trusted ? { "x-youasked-known": "1" } : {}),
  };
  const call = (path: string, body: unknown) => dispatch(new Request(`https://api.youasked.dev/v1${path}`, { method: "POST", headers, body: JSON.stringify(body) }));

  // A reply to one of our emails (+r<n>), or a subject with [YA-n], from the same person: same thread.
  // Or "Re: <their subject>" when the team answered from their own mailbox, outside YouAsked: the
  // person's latest conversation with that subject in the last 90 days.
  const n = m.thread ?? (Number(subject.match(/\[YA-(\d{1,7})\]/i)?.[1] ?? 0) || null) ?? (person ? await threadBySubject(env, person.id, subject, t) : null);
  if (n) {
    const r = await env.DB.prepare(
      "SELECT r.id FROM requests r JOIN users u ON u.id = r.author_id WHERE r.app_id = ? AND r.number = ? AND u.external_id = ?",
    )
      .bind(a.id, n, `u:${userId}`)
      .first<{ id: string }>();
    if (r) {
      const res = await call(`/requests/${r.id}/comments`, { body: (text + note).slice(0, 1000) });
      await log(env, a.id, { requestId: r.id, messageId, from, subject, status: res.ok ? "reply" : "rejected", reason: res.ok ? null : `api-${res.status}`, body: res.ok ? null : text });
      if (res.ok) await env.DB.prepare("UPDATE apps SET email_last_at = ? WHERE id = ?").bind(t, a.id).run();
      return { ok: res.ok, requestId: r.id };
    }
  }

  const title = (cleanSubject(subject) || text.split("\n").find((l) => l.trim())?.trim() || "Email").slice(0, 120);
  const res = await call("/requests", {
    title: title.length >= 3 ? title : `Email: ${title}`,
    body: (text + note).slice(0, 2000),
    private: true,
    context: { via: "email", from, subject: subject.slice(0, 200) },
  });
  const j = (await res.json().catch(() => ({}))) as { request?: { id?: string } };
  await log(env, a.id, { requestId: j.request?.id ?? null, messageId, from, subject, status: res.ok ? "conversation" : "rejected", reason: res.ok ? null : `api-${res.status}`, body: res.ok ? null : text });
  if (res.ok) await env.DB.prepare("UPDATE apps SET email_last_at = ? WHERE id = ?").bind(t, a.id).run();
  return { ok: res.ok, requestId: j.request?.id ?? null };
}

/** A team reply sent from their own mailbox with the log address in BCC: saved on the conversation, nobody emailed. */
async function logTeamReply(env: Env, a: AppRow, n: number, m: { from: string; name: string | null; subject: string; messageId: string | null; parsed: Parsed }): Promise<void> {
  const team = (a.email_from && m.from === a.email_from.toLowerCase()) ||
    Boolean(
      await env.DB.prepare(
        "SELECT 1 FROM members mb JOIN accounts ac ON ac.id = mb.account_id WHERE mb.workspace_id = ? AND lower(ac.email) = ?",
      )
        .bind(a.workspace_id ?? "", m.from)
        .first(),
    );
  if (!team || !authenticated(m.parsed, m.from)) {
    await log(env, a.id, { messageId: m.messageId, from: m.from, subject: m.subject, status: "dropped", reason: team ? "log-unauthenticated" : "log-not-team" });
    return;
  }
  if (m.messageId) {
    const seen = await env.DB.prepare("SELECT 1 FROM inbound_emails WHERE app_id = ? AND message_id = ? AND status = 'logged'").bind(a.id, m.messageId).first();
    if (seen) return;
  }
  const r = await loadRequestByNumber(env.DB, a.id, n);
  const text = newText(m.parsed);
  if (!r || !text) {
    await log(env, a.id, { messageId: m.messageId, from: m.from, subject: m.subject, status: "dropped", reason: r ? "empty" : "no-conversation" });
    return;
  }
  // no Mail passed: the person already has this email, so nobody is emailed again
  const first = m.name?.replace(/\s+from\s+.*$/i, "").trim().split(/\s+/)[0] || null;
  await addTeamComment(env.DB, r, text.slice(0, 4000), undefined, { author: first });
  await log(env, a.id, { requestId: r.id, messageId: m.messageId, from: m.from, subject: m.subject, status: "logged" });
}

/** The sender's domain passed DMARC, or DKIM signed for it (Authentication-Results added on arrival), so the From is real. */
function authenticated(parsed: Parsed, from: string): boolean {
  const domain = from.split("@")[1] ?? "";
  const results = parsed.headers.filter((h) => h.key.toLowerCase() === "authentication-results").map((h) => h.value.toLowerCase());
  return results.some((v) => /\bdmarc=pass\b/.test(v) || new RegExp(`\\bdkim=pass\\b[^;]*header\\.(d=|i=@)${domain.replace(/\./g, "\\.")}\\b`).test(v));
}
