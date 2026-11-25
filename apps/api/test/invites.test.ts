import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { acceptPendingInvites } from "../src/auth";

test("membership uses the outstanding invites at the instant the acceptance batch runs", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE invites(id,workspace_id,email,role,expires_at,accepted_at);
    CREATE TABLE members(workspace_id,account_id,role,created_at,PRIMARY KEY(workspace_id,account_id));`);
  const insert = db.prepare("INSERT INTO invites VALUES (?,?,'demo@example.test','member',?,NULL)");
  for (const id of ["withdrawn","valid","expired"]) insert.run(id,id,id === "expired" ? 1 : Date.now()+60000);
  const adapter = {
    prepare: (sql: string) => ({ bind: (...args: any[]) => ({ all: () => ({ results: db.prepare(sql).all(...args) }) }) }),
    batch: (stmts: any[]) => {
      db.prepare("DELETE FROM invites WHERE id='withdrawn'").run();
      db.exec("BEGIN");
      try { const rows = stmts.map(s => s.all()); db.exec("COMMIT"); return rows; }
      catch (e) { db.exec("ROLLBACK"); throw e; }
    },
  };
  const accepted = await acceptPendingInvites(adapter as any, "account", "demo@example.test");
  assert.deepEqual(db.prepare("SELECT workspace_id FROM members").all().map(r => r.workspace_id), ["valid"]);
  assert.deepEqual(accepted.map(r => r.workspace_id), ["valid"]);
});
