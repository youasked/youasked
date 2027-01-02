// How far an app has got: is the widget in it yet, has anyone asked for anything, does anyone get told?

/**
 * Someone's browser or phone has loaded the widget. People have ids starting with a: (anonymous) or u: (signed in).
 * The doctor's test person and the stand-ins made by an import don't count.
 */
const PERSON = `((external_id >= 'a:' AND external_id < 'a;' AND external_id <> 'a:youasked-doctor') OR (external_id >= 'u:' AND external_id < 'u;'))`;
const SEEN = `EXISTS (SELECT 1 FROM users WHERE app_id = ?1 AND ${PERSON})`;

/** cli: `npx youasked init` made it, so the code is (or is about to be) in the project already. */
export type Setup = { seen: boolean; asked: boolean; alerts: boolean; cli: boolean };

export async function setupOf(db: D1Database, appId: string): Promise<Setup> {
  const r = await db
    .prepare(
      `SELECT ${SEEN} AS seen, EXISTS (SELECT 1 FROM requests WHERE app_id = ?1) AS asked,
              EXISTS (SELECT 1 FROM integrations WHERE app_id = ?1 AND kind IN ('telegram', 'webhook')) AS alerts,
              EXISTS (SELECT 1 FROM signups WHERE app_id = ?1) AS cli`,
    )
    .bind(appId)
    .first<{ seen: number; asked: number; alerts: number; cli: number }>();
  // A request can also come from their own server, which is just as installed.
  return { seen: Boolean(r?.seen || r?.asked), asked: Boolean(r?.asked), alerts: Boolean(r?.alerts), cli: Boolean(r?.cli) };
}

/** last: when somebody last opened it, also from before that moment. mail: the owner still gets the one email about a first message (owner-mail.ts). */
export type Opened = { people: number; liveSince: number | null; last: number | null; message: boolean; mail: boolean };

/**
 * How many people opened the app since a moment the dashboard picks: the start of yesterday, where the maker is.
 *
 * Left out, because we can tell: the doctor, people an import made up, teammates signed in with their own address, and
 * whoever was first seen before the app was ever opened outside localhost (the maker, trying it out). Apps claimed before
 * we kept that date (claimed_at is empty) count everyone, or the people they already had would go missing.
 * We can't tell the maker from a visitor when they open the live app without signing in, so the page says so.
 * People are counted by device unless the app signs them in. last_seen_at moves at most once an hour.
 */
export async function openedSince(db: D1Database, appId: string, since: number): Promise<Opened> {
  const r = await db
    .prepare(
      `SELECT a.live_at, a.nudge IS NOT NULL AS message,
              a.owner_told_at IS NULL AND EXISTS (SELECT 1 FROM workspaces w WHERE w.id = a.workspace_id AND w.ours = 0) AS mail,
              COUNT(CASE WHEN u.last_seen_at >= ?2 THEN 1 END) AS people, MAX(u.last_seen_at) AS last
       FROM apps a LEFT JOIN users u ON u.app_id = a.id AND ${PERSON}
                 AND a.live_at IS NOT NULL AND (a.claimed_at IS NULL OR u.created_at >= a.live_at - 60000)
                 AND (u.email IS NULL OR NOT EXISTS (SELECT 1 FROM members m JOIN accounts x ON x.id = m.account_id
                        WHERE m.workspace_id = a.workspace_id AND lower(x.email) = lower(u.email)))
       WHERE a.id = ?1 GROUP BY a.id`,
    )
    .bind(appId, since)
    .first<{ live_at: number | null; message: number; mail: number; people: number; last: number | null }>();
  return { people: r?.people ?? 0, liveSince: r?.live_at ?? null, last: r?.last ?? null, message: Boolean(r?.message), mail: Boolean(r?.mail) };
}

/** The app in this workspace that nothing has ever happened in, or null when every app is in use. */
export async function emptyApp(db: D1Database, workspaceId: string): Promise<{ id: string; name: string } | null> {
  const { results } = await db.prepare("SELECT id, name FROM apps WHERE workspace_id = ? AND always_live = 0 ORDER BY created_at DESC, id LIMIT 20").bind(workspaceId).all<{ id: string; name: string }>();
  for (const a of results) {
    const used = await db
      .prepare(
        `SELECT EXISTS (SELECT 1 FROM users WHERE app_id = ?1) OR EXISTS (SELECT 1 FROM requests WHERE app_id = ?1)
             OR EXISTS (SELECT 1 FROM integrations WHERE app_id = ?1) OR EXISTS (SELECT 1 FROM inbound_emails WHERE app_id = ?1) AS n`,
      )
      .bind(a.id)
      .first<{ n: number }>();
    if (!used?.n) return a;
  }
  return null;
}
