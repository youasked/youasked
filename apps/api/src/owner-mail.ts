// One email to an app's owner, the first time somebody writes in the app they've shipped and nobody would hear about it:
// no Telegram, Slack, Discord or webhook connected. Once per app, so it never turns into noise.
import { dashboardBase } from "./auth";
import { trySend, type Email } from "./email";
import { accountEmail } from "./email-kit";
import type { AppRow, Env, RequestRow, UserRow } from "./types";

/** The first word of a name, if it reads like one. It stands in our own sentence, so an address or a link never gets there. */
export const firstName = (name: string | null | undefined): string | null => /^[\p{L}\p{M}][\p{L}\p{M}'’-]{0,29}$/u.exec(name?.trim().split(/\s+/)[0] ?? "")?.[0] ?? null;

/** What it says. Pure, so it can be tested and previewed. */
export function firstAskEmail(to: string, o: { app: string; title: string; body: string; who: string | null; waiting: boolean; url: string }): Email {
  const body = o.body.trim();
  const all = !body ? o.title : body.startsWith(o.title.replace(/…$/, "")) ? body : `${o.title}\n\n${body}`;
  const wrote = all.length > 600 ? `${all.slice(0, 600).trimEnd()}…` : all;
  const intro = `${o.who ?? "Someone"} is using ${o.app} and sent you this.${o.waiting ? " It waits for your OK before anyone else can see it." : ""} When you answer, they see it right in your app.`;
  const once = "We send this once for each app. To hear about every request, connect Telegram, Slack or Discord under Integrations in your dashboard.";
  return {
    to,
    subject: `Someone using ${o.app} wrote: "${o.title.replace(/\s+/g, " ")}"`,
    text: `${intro}\n\n${wrote.replace(/^/gm, "> ")}\n\nRead and answer:\n${o.url}\n\n--\n${once}`,
    html: accountEmail({
      preheader: wrote.replace(/\s+/g, " ").slice(0, 110),
      kicker: "New request",
      title: `Someone wrote to you in ${o.app}`,
      intro: [intro],
      quote: { caption: o.who ? `${o.who} wrote` : "They wrote", text: wrote },
      button: "Read and answer",
      url: o.url,
      foot: once,
    }),
  };
}

/** Call it for a request that didn't come from localhost or a development build. */
export async function tellOwner(env: Env, a: AppRow, r: RequestRow): Promise<void> {
  if (a.owner_told_at || !a.workspace_id) return;
  // Read again: what the request came with can be a step behind what they signed in with just now.
  const author = await env.DB.prepare("SELECT name, email, is_anon FROM users WHERE id = ?").bind(r.author_id).first<Pick<UserRow, "name" | "email" | "is_anon">>();
  // Taken before sending, so that two requests at once don't make two emails. Not for what a teammate sends in themselves.
  const mine = await env.DB.prepare(
    `UPDATE apps SET owner_told_at = ?1 WHERE id = ?2 AND owner_told_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM integrations i WHERE i.app_id = apps.id AND (i.kind = 'webhook' OR (i.kind = 'telegram' AND COALESCE(json_extract(i.config, '$.chatId'), '') <> '')))
       AND EXISTS (SELECT 1 FROM workspaces w WHERE w.id = apps.workspace_id AND w.ours = 0)
       AND NOT EXISTS (SELECT 1 FROM members m JOIN accounts x ON x.id = m.account_id WHERE m.workspace_id = apps.workspace_id AND lower(x.email) = lower(?3))`,
  )
    .bind(Date.now(), a.id, author?.email ?? "")
    .run();
  if (!mine.meta.changes) return;
  const again = () => env.DB.prepare("UPDATE apps SET owner_told_at = NULL WHERE id = ?").bind(a.id).run();
  let owners: { email: string }[];
  try {
    owners = (await env.DB.prepare("SELECT x.email FROM members m JOIN accounts x ON x.id = m.account_id WHERE m.workspace_id = ? AND m.role = 'owner' LIMIT 5").bind(a.workspace_id).all<{ email: string }>()).results;
  } catch (err) {
    await again(); // nothing went out
    throw err;
  }
  const mail = { app: a.name, title: r.title, body: r.body ?? "", who: !author || author.is_anon ? null : firstName(author.name), waiting: r.status === "pending", url: `${dashboardBase(env)}/a/${a.id}/r/${r.id}` };
  const went = [];
  for (const x of owners) went.push(await trySend(env, firstAskEmail(x.email, mail)));
  // Our email provider said it can't right now: the next request tries again. If it never answered, the email may be out, so that's the one.
  if (went.includes("down") && went.every((x) => x === "down" || x === "refused")) await again();
}
