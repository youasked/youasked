// How far an app has got: is the widget in it yet, has anyone asked for anything, does anyone get told?

/**
 * Someone's browser or phone has loaded the widget. People have ids starting with a: (anonymous) or u: (signed in).
 * The doctor's test person and the stand-ins made by an import don't count.
 */
const SEEN = `EXISTS (SELECT 1 FROM users WHERE app_id = ?1 AND ((external_id >= 'a:' AND external_id < 'a;' AND external_id <> 'a:youasked-doctor') OR (external_id >= 'u:' AND external_id < 'u;')))`;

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
