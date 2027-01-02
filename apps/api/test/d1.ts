// An in-memory D1 with every migration applied, for the light tests. Run from apps/api.
import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";

export function d1() {
  const db = new DatabaseSync(":memory:");
  for (const f of readdirSync("migrations").filter((x) => x.endsWith(".sql")).sort()) db.exec(readFileSync("migrations/" + f, "utf8"));
  // D1 takes ?1, ?2 and plain ?. Node's SQLite only binds plain ones by position, so spell them out in order.
  const prepare = (sql: string) => {
    const order: number[] = [];
    let top = 0;
    const st = db.prepare(sql.replace(/\?(\d*)/g, (_, n) => { const at = n ? Number(n) : top + 1; top = Math.max(top, at); order.push(at - 1); return "?"; }));
    const answers = /^\s*(select|with)\b|\breturning\b/i.test(sql);
    const bind = (...given: any[]) => {
      if (given.length > 100) throw new Error("D1_ERROR: too many SQL variables"); // D1's own limit
      const v = order.map((i) => given[i]);
      const run = async () => ({ meta: { changes: Number(st.run(...v).changes) } });
      return {
        run,
        first: async () => st.get(...v) ?? null,
        all: async () => ({ results: st.all(...v) }),
        // What a batch gives back for this statement: rows if it has any, and how much changed.
        step: async () => (answers ? { results: st.all(...v), meta: { changes: 0 } } : { results: [], ...(await run()) }),
      };
    };
    return { bind, first: () => bind().first(), all: () => bind().all(), run: () => bind().run(), step: () => bind().step() };
  };
  // One after another, as D1 does.
  const batch = async (list: any[]) => { const out = []; for (const s of list) out.push(await s.step()); return out; };
  return { db, DB: { prepare, batch } as any };
}
