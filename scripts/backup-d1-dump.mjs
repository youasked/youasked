// Writes a restorable SQL dump of the production D1 database WITHOUT `wrangler d1 export`.
// Export locks the database for its whole run ("D1_ERROR: Currently processing a long-running export"), so every
// API request in that window failed with a 500. This reads every table with ordinary SELECTs, all in ONE
// `d1 execute` batch (one implicit transaction, so one consistent snapshot), and never blocks other requests.
// Values are rendered by SQLite's own quote(), so text, numbers, NULL and blobs round-trip exactly.
// Usage: node scripts/backup-d1-dump.mjs <out.sql>   (run from anywhere; uses apps/api/wrangler config)
// Restore: wrangler d1 execute youasked --remote --file <out.sql>
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const out = process.argv[2];
if (!out) throw new Error("usage: backup-d1-dump.mjs <out.sql>");
const apiDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "apps", "api");

function d1(sql) {
  const raw = execFileSync("npx", ["wrangler", "d1", "execute", "youasked", "--remote", "--json", "--command", sql], {
    cwd: apiDir,
    encoding: "utf8",
    maxBuffer: 1024 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const res = JSON.parse(raw);
  for (const r of res) if (r.success === false) throw new Error(`query failed: ${JSON.stringify(r).slice(0, 300)}`);
  return res;
}

const ident = (s) => `"${String(s).replace(/"/g, '""')}"`;
const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;

// 1) Schema and column lists (cheap metadata reads).
const [schema] = d1(
  "SELECT type, name, tbl_name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY CASE type WHEN 'table' THEN 0 ELSE 1 END, name",
);
const tables = schema.results.filter((r) => r.type === "table");
const others = schema.results.filter((r) => r.type !== "table"); // indexes, triggers, views
const colRes = d1(tables.map((t) => `SELECT name FROM pragma_table_info(${lit(t.name)}) ORDER BY cid`).join(";\n"));
const cols = new Map(tables.map((t, i) => [t.name, colRes[i].results.map((c) => c.name)]));

// 2) All rows, every table in one batch, each row pre-rendered as an INSERT by SQLite itself.
const selects = tables.map((t) => {
  const cs = cols.get(t.name);
  const head = `INSERT INTO ${ident(t.name)} (${cs.map(ident).join(",")}) VALUES(`;
  const vals = cs.map((c) => `quote(${ident(c)})`).join(` || ',' || `);
  return `SELECT ${lit(head)} || ${vals} || ');' AS s FROM ${ident(t.name)}`;
});
const rowRes = d1(selects.join(";\n"));
if (rowRes.length !== tables.length) throw new Error(`expected ${tables.length} results, got ${rowRes.length}`);

// 3) Same shape as `wrangler d1 export`: tables, rows, then indexes/triggers.
const lines = ["PRAGMA defer_foreign_keys=TRUE;"];
let rows = 0;
tables.forEach((t, i) => {
  lines.push(t.sql.replace(/^CREATE TABLE\s+(?!IF NOT EXISTS)/i, "CREATE TABLE IF NOT EXISTS ") + ";");
  for (const r of rowRes[i].results) lines.push(r.s);
  rows += rowRes[i].results.length;
});
for (const o of others) lines.push(o.sql + ";");
fs.writeFileSync(out, lines.join("\n") + "\n");
console.log(`dumped ${tables.length} tables, ${rows} rows`);
