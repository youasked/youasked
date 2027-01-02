// Email for the people who asked: when their request ships, and when the team replies.
// Only people with a known email who aren't anonymous and haven't unsubscribed. Each person gets
// each event once (email_log), whichever of the dashboard, Telegram or GitHub triggered it.
//
// Nobody is left out when there are many of them: the request that ships only gets about 30 seconds of background
// work, so each event is a job (mail_jobs) that stays until everyone has had theirs, and the 10-minute tick carries on.
import { senderAddress } from "./sender";
import { sendEmail, trySend } from "./email";
import { esc, requestEmail } from "./email-kit";
import { replyAddress } from "./inbox";
import { siteUrl } from "./public";
import { alert } from "./alert";
import { entitlements } from "./plans";
import { endsWithSignature, hmacHex, opensWithGreeting } from "./lib";
import { parseContext, type AppRow, type Env, type RequestRow } from "./types";

/** What actions.ts needs to send mail after a change without blocking the response. */
export type Mail = { env: Env; waitUntil: (p: Promise<unknown>) => void };

type Person = { id: string; email: string; name: string | null };

const secretOf = (env: Env) => env.TOKEN_ENC_KEY ?? env.ADMIN_TOKEN;
const apiOrigin = (env: Env) => (env.API_URL ?? "https://api.youasked.dev").replace(/\/$/, "");

export async function unsubscribeToken(env: Env, userId: string): Promise<string> {
  return `${userId}.${(await hmacHex(secretOf(env), `unsubscribe:${userId}`)).slice(0, 32)}`;
}

export async function verifyUnsubscribeToken(env: Env, token: string): Promise<string | null> {
  const userId = token.slice(0, token.lastIndexOf("."));
  if (!userId || token !== (await unsubscribeToken(env, userId))) return null;
  return userId;
}

async function appNameOf(db: D1Database, appId: string): Promise<string> {
  return (await db.prepare("SELECT name FROM apps WHERE id = ?").bind(appId).first<{ name: string }>())?.name ?? "the app";
}

/** The request's public share page, when the app has a slug (shipped requests get one even on a private board). Never for a private conversation. */
async function sharePageOf(env: Env, r: RequestRow): Promise<string | null> {
  if (r.private) return null;
  const a = await env.DB.prepare("SELECT slug FROM apps WHERE id = ?").bind(r.app_id).first<{ slug: string | null }>();
  return a?.slug ? `${siteUrl(env)}/${a.slug}/shipped/${r.number}` : null;
}

/** Marks (request, person, kind) as sent. False when they were already emailed about it. */
async function claim(db: D1Database, requestId: string, userId: string, kind: string): Promise<boolean> {
  const res = await db
    .prepare("INSERT OR IGNORE INTO email_log (request_id, user_id, kind, created_at) VALUES (?, ?, ?, ?)")
    .bind(requestId, userId, kind, Date.now())
    .run();
  return (res.meta.changes ?? 0) > 0;
}

/** Takes that back, when the email didn't go out after all. */
const unclaim = (db: D1Database, requestId: string, userId: string, kind: string) =>
  db.prepare("DELETE FROM email_log WHERE request_id = ? AND user_id = ? AND kind = ?").bind(requestId, userId, kind).run();

/** Emails per app per day. Far below a spam run. When more people are waiting, the rest go out the next day (docs: /docs/identity#email). */
export const DAILY_CAP = 300;

const MIN = 60_000;
/** How long a run may send for: background work after a response is cancelled at 30 seconds. */
const RUN_MS = 20_000;
/** People looked up per run. */
const BATCH = 200;
/** A job this old gives up, so one address our provider keeps refusing can't come back for ever. */
const GIVE_UP_MS = 21 * 24 * 60 * MIN;

const tomorrow = () => (Math.floor(Date.now() / 86_400_000) + 1) * 86_400_000 + 5 * MIN;

/** Only live apps (paid, free or ones we run) email their users, so a throwaway test-mode app can't send mail. */
async function canEmail(env: Env, appId: string): Promise<boolean> {
  const app = await env.DB.prepare("SELECT id, workspace_id, always_live FROM apps WHERE id = ?").bind(appId).first<{ id: string; workspace_id: string | null; always_live: number | null }>();
  if (!app) return false;
  if (app.always_live) return true;
  return (await entitlements(env, app)).live;
}

type Composed = { subject: string; text: string; html: string; fromName?: string; replyTo?: string };

/**
 * Sends one event to everyone in `people` (at most BATCH of them, who haven't had it), and remembers when some are
 * left. `until` is when this run has to stop.
 */
async function deliver(env: Env, people: Person[], r: RequestRow, kind: string, until: number, compose: (p: Person, unsubscribeUrl: string) => Composed | Promise<Composed>) {
  if (!people.length) return void (await jobDone(env.DB, r.id, kind));
  // Saved first, a little ahead, so a run that is cut off is picked up again and this one isn't doubled.
  await env.DB.prepare("INSERT INTO mail_jobs (request_id, kind, created_at, next_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (request_id, kind) DO UPDATE SET next_at = ?4")
    .bind(r.id, kind, Date.now(), Date.now() + 5 * MIN)
    .run();
  const left = await deliverEach(env, people, r, kind, until, compose);
  if (left === null && people.length < BATCH) return void (await jobDone(env.DB, r.id, kind));
  await env.DB.prepare("UPDATE mail_jobs SET next_at = ? WHERE request_id = ? AND kind = ?").bind(left ?? Date.now(), r.id, kind).run();
}

const jobDone = (db: D1Database, requestId: string, kind: string) => db.prepare("DELETE FROM mail_jobs WHERE request_id = ? AND kind = ?").bind(requestId, kind).run();

/** Emails people one at a time. Returns null when all of them are done, or the time to carry on with the rest. */
async function deliverEach(env: Env, people: Person[], r: RequestRow, kind: string, until: number, compose: (p: Person, unsubscribeUrl: string) => Composed | Promise<Composed>): Promise<number | null> {
  if (!(await canEmail(env, r.app_id))) return null;
  const day = Math.floor(Date.now() / 86_400_000);
  for (const p of people) {
    if (Date.now() > until) return Date.now();
    if (!(await claim(env.DB, r.id, p.id, kind))) continue;
    const sent = await env.DB.prepare("INSERT INTO rate_limits (key, bucket, n) VALUES (?1, ?2, 1) ON CONFLICT (key, bucket) DO UPDATE SET n = n + 1 RETURNING n")
      .bind(`mail:${r.app_id}`, day)
      .first<{ n: number }>();
    if ((sent?.n ?? 1) > DAILY_CAP) {
      await unclaim(env.DB, r.id, p.id, kind);
      await alert(env, `mail-cap:${r.app_id}`, `App ${r.app_id} hit the daily email cap (${DAILY_CAP}). The rest go out tomorrow.`, 6 * 60 * 60_000);
      return tomorrow();
    }
    try {
      const unsub = `${apiOrigin(env)}/v1/unsubscribe?token=${encodeURIComponent(await unsubscribeToken(env, p.id))}`;
      const { subject, text, html, fromName, replyTo } = await compose(p, unsub);
      const body = `${text}\n\n--\nDon't want these? Unsubscribe: ${unsub}`;
      if (/^(down|unsure)$/.test(await trySend(env, { to: p.email, subject, text: body, html, fromName, replyTo }))) {
        await unclaim(env.DB, r.id, p.id, kind);
        return Date.now() + 30 * MIN;
      }
    } catch (err) {
      console.error("[mail] failed", err);
    }
  }
  return null;
}

/** Carries on with the emails an earlier run couldn't finish. Every 10 minutes. */
export async function resumeMail(env: Env, until = Date.now() + 4 * MIN): Promise<void> {
  const { results } = await env.DB.prepare("SELECT request_id, kind, created_at FROM mail_jobs WHERE next_at <= ? ORDER BY next_at LIMIT 500")
    .bind(Date.now())
    .all<{ request_id: string; kind: string; created_at: number }>();
  for (const j of results) {
    if (Date.now() > until) return;
    const r = await env.DB.prepare("SELECT * FROM requests WHERE id = ?").bind(j.request_id).first<RequestRow>();
    if (r && Date.now() - j.created_at < GIVE_UP_MS) {
      if (j.kind === "shipped" && r.status === "shipped") {
        await emailShipped(env, r, until);
        continue;
      }
      const id = j.kind.startsWith("reply:") ? j.kind.slice(6) : "";
      const c = id && (await env.DB.prepare("SELECT body, author_name FROM comments WHERE id = ? AND request_id = ?").bind(id, r.id).first<{ body: string; author_name: string | null }>());
      if (c) {
        const { results: pics } = await env.DB.prepare("SELECT id FROM uploads WHERE comment_id = ? ORDER BY created_at").bind(id).all<{ id: string }>();
        await emailReply(env, r, c.body, id, pics.map((u) => u.id), c.author_name, until);
        continue;
      }
    }
    // Unshipped again, deleted, or too old to be news.
    await jobDone(env.DB, j.request_id, j.kind);
  }
}

const REACHABLE = "u.email IS NOT NULL AND u.email != '' AND u.is_anon = 0 AND u.email_optout = 0";
/** Reachable, and hasn't had this one yet. Takes the request as ?2 and the kind as ?3. */
const WAITING = `${REACHABLE} AND NOT EXISTS (SELECT 1 FROM email_log l WHERE l.request_id = ?2 AND l.user_id = u.id AND l.kind = ?3)`;

/** Saves the "it shipped" emails for a request and the conversations linked to it, in the same write that ships it. */
export const queueShipped = (db: D1Database, rootId: string, t: number) =>
  db
    .prepare(
      `INSERT INTO mail_jobs (request_id, kind, created_at, next_at)
       SELECT id, 'shipped', ?2, ?3 FROM requests WHERE (id = ?1 OR linked_to = ?1) AND status = 'shipped'
       ON CONFLICT (request_id, kind) DO NOTHING`,
    )
    .bind(rootId, t, t + 5 * MIN);

export async function emailShipped(env: Env, r: RequestRow, until = Date.now() + RUN_MS): Promise<void> {
  const { results: people } = await env.DB.prepare(
    `SELECT DISTINCT u.id, u.email, u.name FROM users u
     WHERE ${WAITING} AND (u.id = ?1 OR u.id IN (SELECT user_id FROM votes WHERE request_id = ?2)) LIMIT ${BATCH}`,
  )
    .bind(r.author_id, r.id, "shipped")
    .all<Person>();
  if (!people.length) return void (await jobDone(env.DB, r.id, "shipped"));
  const app = await appNameOf(env.DB, r.app_id);
  const page = await sharePageOf(env, r);
  const appUrl = (await env.DB.prepare("SELECT app_url FROM apps WHERE id = ?").bind(r.app_id).first<{ app_url: string | null }>())?.app_url ?? null;
  await deliver(env, people, r, "shipped", until, (p, unsubscribe) => {
    const first = p.name ? p.name.split(/\s+/)[0] : null;
    const asked = p.id === r.author_id;
    const text =
      `${first ? `Hi ${first},\n\n` : ""}` +
      `You ${asked ? "asked for" : "voted for"} "${r.title}". It's live in ${app}.` +
      (r.ship_note ? `\n\n${r.ship_note}` : "") +
      (page ? `\n\nSee the update: ${page}` : "") +
      `\n\nThanks for helping shape it.`;
    return {
      subject: `Live in ${app}: ${r.title}`,
      fromName: `${app} via YouAsked`,
      text: text + (!page && appUrl ? `\n\nOpen ${app}: ${appUrl}` : ""),
      html: requestEmail({
        app,
        tag: "Just shipped",
        title: "You asked. It’s live.",
        preheader: `${r.title} is now live in ${app}.`,
        kicker: "Shipped",
        live: true,
        greeting: first ? `Hi ${first},` : null,
        intro: `You ${asked ? "asked for" : "voted for"} this in ${app}, and it’s now live.`,
        quote: { caption: asked ? "Your request" : "The request you voted for", text: r.title, big: true },
        note: r.ship_note ? { caption: `A note from the ${app} team`, text: r.ship_note } : null,
        closing: "Thanks for helping shape it.",
        cta: page ? { label: "See what shipped", href: page } : appUrl ? { label: `Open ${app}`, href: appUrl } : null,
        unsubscribe,
      }),
    };
  });
}

/** What a reply email says. Pure, so it can be tested and previewed. */
export function composeReply(o: {
  app: string;
  title: string;
  body: string;
  /** First name of the person who replied, when known. */
  who: string | null;
  /** The person's first name, for the greeting. */
  first: string | null;
  /** The last thing they wrote (their latest message, else the request). */
  wrote: string;
  images: string[];
  /** Their reply goes straight back into the conversation when set. */
  replyTo: string | null;
  appUrl: string | null;
  unsubscribe: string;
}): { subject: string; fromName: string; text: string; html: string } {
  const by = o.who ? `${o.who} from ${o.app}` : `The ${o.app} team`;
  const greet = Boolean(o.first) && !opensWithGreeting(o.body);
  const answer = o.replyTo ? `Reply to this email to answer ${o.who ?? "them"}.` : `You can answer from the feedback sheet in ${o.app}.`;
  const wrote = o.wrote.length > 600 ? `${o.wrote.slice(0, 600).trimEnd()}…` : o.wrote;
  const pics = o.images.length ? `\n\n${o.images.length === 1 ? "Image" : "Images"}:\n${o.images.join("\n")}` : "";
  return {
    subject: `${o.who ?? o.app} replied to "${o.title}"`,
    fromName: o.who ? `${o.who} from ${o.app}` : `${o.app} via YouAsked`,
    text:
      `${greet ? `Hi ${o.first},\n\n` : ""}${by} replied to "${o.title}".\n\nYou wrote:\n${wrote}\n\n${o.who ? `${o.who}'s reply` : "Their reply"}:\n${o.body}${pics}\n\n${answer}` +
      (o.appUrl ? `\n\nOpen ${o.app}: ${o.appUrl}` : ""),
    html: requestEmail({
      app: o.app,
      tag: "New reply",
      title: `${by} replied.`,
      preheader: (o.body || (o.images.length === 1 ? "Sent you an image." : `Sent you ${o.images.length} images.`)).replace(/\s+/g, " ").slice(0, 110),
      greeting: greet ? `Hi ${o.first},` : null,
      quote: { caption: "You wrote", text: wrote },
      note: { caption: o.who ? `${o.who}’s reply` : "Their reply", text: o.body },
      images: o.images,
      closing: answer,
      cta: o.appUrl ? { label: `Open ${o.app}`, href: o.appUrl } : null,
      unsubscribe: o.unsubscribe,
    }),
  };
}

export async function emailReply(env: Env, r: RequestRow, body: string, commentId: string, images: string[] = [], author: string | null = null, until = Date.now() + RUN_MS): Promise<void> {
  const ctx = parseContext(r.context);
  if (ctx?.via === "email") return emailReplyAsEmail(env, r, { subject: ctx.subject ?? r.title }, body, commentId, images, author);
  const { results } = await env.DB.prepare(
    `SELECT DISTINCT u.id, u.email, u.name FROM users u
     WHERE ${WAITING} AND (u.id = ?1 OR (u.id IN (SELECT user_id FROM comments WHERE request_id = ?2 AND is_team = 0 AND user_id IS NOT NULL)
       AND NOT EXISTS (SELECT 1 FROM comments p WHERE p.id = ?4 AND p.private = 1))) LIMIT ${BATCH}`,
  )
    .bind(r.author_id, r.id, `reply:${commentId}`, commentId)
    .all<Person>();
  if (!results.length) return void (await jobDone(env.DB, r.id, `reply:${commentId}`));
  const a = await env.DB.prepare("SELECT name, email_inbox, email_token, app_url, persona FROM apps WHERE id = ?")
    .bind(r.app_id)
    .first<Pick<AppRow, "name" | "email_inbox" | "email_token" | "app_url" | "persona">>();
  if (!a) return;
  const who = author ?? personaName(a.persona);
  // Answers come back into this conversation through the app's email inbox, when it has one.
  const replyTo = a.email_inbox ? replyAddress(env, a, r.number) : null;
  const links = images.map((id) => `${apiOrigin(env)}/v1/uploads/${id}`);
  await deliver(env, results, r, `reply:${commentId}`, until, async (p, unsubscribe) => {
    const last = await env.DB.prepare("SELECT body FROM comments WHERE request_id = ? AND user_id = ? AND is_team = 0 ORDER BY created_at DESC LIMIT 1")
      .bind(r.id, p.id)
      .first<{ body: string }>();
    const wrote = last?.body?.trim() || (p.id === r.author_id ? r.body?.trim() || r.title : r.title);
    const mail = composeReply({ app: a.name, title: r.title, body, who, first: p.name ? p.name.split(/\s+/)[0] : null, wrote, images: links, replyTo, appUrl: a.app_url ?? null, unsubscribe });
    return { ...mail, replyTo: replyTo ?? undefined };
  });
}

/** The persona's first name ("Aden from Keep This Day"), when the app set one. */
function personaName(raw: string | null | undefined): string | null {
  try {
    const name = raw ? (JSON.parse(raw) as { name?: string | null }).name : null;
    return name?.trim().split(/\s+/)[0] || null;
  } catch {
    return null;
  }
}

/**
 * A conversation that started as an email gets its replies the way email people expect: a plain,
 * personal message, subject "Re: <their subject>", and a Reply-To that brings their answer straight
 * back into the same conversation. It comes from the app's own address once that is verified
 * ("Aden from Keep This Day" <hello@keepthisday.com>, sender.ts), else "<App> via YouAsked".
 */
async function emailReplyAsEmail(env: Env, r: RequestRow, o: { subject: string }, body: string, commentId: string, images: string[], author: string | null = null): Promise<void> {
  const person = await env.DB.prepare(`SELECT u.id, u.email, u.name FROM users u WHERE u.id = ? AND ${REACHABLE}`).bind(r.author_id).first<Person>();
  if (!person) return;
  const a = await env.DB.prepare("SELECT name, email_token, email_from, email_from_verified, persona FROM apps WHERE id = ?")
    .bind(r.app_id)
    .first<Pick<AppRow, "name" | "email_token" | "email_from" | "email_from_verified" | "persona">>();
  if (!a) return;
  const own = senderAddress(a);
  // who replied leads the sender name and signs it: "Aden from Keep This Day", signed "Aden"
  const who = (author ?? personaName(a.persona))?.trim().split(/\s+/)[0] || null;
  const logged = await env.DB.prepare("INSERT OR IGNORE INTO email_log (request_id, user_id, kind, created_at) VALUES (?, ?, ?, ?)")
    .bind(r.id, person.id, `reply:${commentId}`, Date.now())
    .run();
  if (!logged.meta.changes) return; // already sent
  const links = images.map((id) => `${apiOrigin(env)}/v1/uploads/${id}`);
  const first = person.name && !opensWithGreeting(body) ? person.name.split(/\s+/)[0] : null;
  const subject = /^re:/i.test(o.subject) ? o.subject : `Re: ${o.subject}`;
  const replyTo = replyAddress(env, a, r.number) ?? undefined;
  // a reply that greets or signs off itself gets neither added again
  const sign = endsWithSignature(body) ? "" : who ?? `${a.name} team`;
  const text = `${first ? `Hi ${first},\n\n` : ""}${body}${links.length ? `\n\n${links.join("\n")}` : ""}${sign ? `\n\n${sign}` : ""}\n\n${replyTo ? "Just reply to this email to answer." : ""}`;
  const paras = body.split(/\n{2,}/).map((p) => `<p style="margin:0 0 14px">${esc(p).replace(/\n/g, "<br>").replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#2563eb">$1</a>')}</p>`).join("");
  const pics = links.map((u) => `<p style="margin:0 0 14px"><a href="${esc(u)}"><img src="${esc(u)}" alt="" style="max-width:100%;border-radius:10px;border:1px solid #e5e7eb"></a></p>`).join("");
  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#ffffff">
<div style="max-width:560px;margin:0 auto;padding:28px 22px;font:16px/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827">
${first ? `<p style="margin:0 0 14px">Hi ${esc(first)},</p>` : ""}${paras}${pics}
${sign ? `<p style="margin:18px 0 0;color:#374151">${esc(sign)}</p>` : ""}
<div style="margin-top:28px;padding-top:14px;border-top:1px solid #eef0f3;font-size:13px;color:#9ca3af">${replyTo ? "Just reply to this email to answer. " : ""}You wrote about “${esc(o.subject.replace(/^re:\s*/i, ""))}”.</div>
</div></body></html>`;
  const fromName = own ? (who ? `${who} from ${a.name}` : a.name) : `${a.name} via YouAsked`;
  const sent = await sendEmail(env, { to: person.email, subject, text, html, fromName, replyTo, ...(own ? { fromEmail: own } : {}) });
  if (!sent) await unclaim(env.DB, r.id, person.id, `reply:${commentId}`);
}
