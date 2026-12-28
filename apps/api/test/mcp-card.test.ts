// Bundle with esbuild, run with node --test from apps/api.
// What a program sees of the MCP server before anyone signs in, and who gets counted when they do.
import assert from "node:assert/strict";
import { timingSafeEqual } from "node:crypto";
import { test } from "node:test";
import { Hono } from "hono";
import auth from "../src/auth";
import { mcpCard, SERVER_INFO } from "../src/mcp-card";
import { onServer } from "../src/networks";
import { d1 } from "./d1";

Object.assign(crypto.subtle, { timingSafeEqual });
const env = { API_URL: "https://api.youasked.dev" } as any;
const app = new Hono<any>();
app.route("/v1/auth", auth);
app.route("/", mcpCard);
const ask = (path: string, headers: Record<string, string> = {}, method = "GET") => app.request(`https://api.youasked.dev${path}`, { method, headers }, env);

test("the catalog leads to the card, and the card to the server", async () => {
  const catalog = await ask("/.well-known/ai-catalog.json");
  assert.equal(catalog.headers.get("content-type"), "application/ai-catalog+json");
  const [entry] = ((await catalog.json()) as any).entries;
  assert.deepEqual(entry, { identifier: "urn:air:youasked.dev:mcp:youasked", type: "application/mcp-server-card+json", url: "https://api.youasked.dev/mcp/server-card" });

  const res = await ask(new URL(entry.url).pathname, { accept: entry.type, origin: "https://inspector.example" });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), entry.type);
  assert.equal(res.headers.get("access-control-allow-origin"), "*", "a page in a browser may read it");
  assert.match(res.headers.get("cache-control")!, /max-age=3600/);
  const card = (await res.json()) as any;
  // the limits in the standard's schema (v1)
  assert.equal(card.$schema, "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json");
  assert.match(card.name, /^[a-zA-Z0-9.-]+\/[a-zA-Z0-9._-]+$/);
  assert.ok(card.description.length <= 100, `${card.description.length} characters`);
  assert.equal(card.remotes[0].url, "https://api.youasked.dev/mcp");
  assert.equal(card.version, SERVER_INFO.version, "the same as the connected server says");
  assert.equal(card.tools, undefined, "a card doesn't list tools");
});

test("older addresses give the same card, and an unchanged one isn't sent twice", async () => {
  const first = await ask("/mcp/server-card");
  const text = await first.text(), etag = first.headers.get("etag")!;
  for (const old of ["/.well-known/mcp/server-card.json", "/.well-known/mcp/server-card"]) assert.equal(await (await ask(old)).text(), text);
  for (const tag of [etag, `W/${etag}`, `"other", ${etag}`]) {
    const again = await ask("/mcp/server-card", { "if-none-match": tag, origin: "https://inspector.example" });
    assert.equal(again.status, 304);
    assert.equal(await again.text(), "");
    assert.equal(again.headers.get("access-control-allow-origin"), "*");
  }
  assert.equal((await ask("/mcp/server-card", { "if-none-match": '"other"' })).status, 200);
  const before = await ask("/mcp/server-card", { origin: "https://inspector.example", "access-control-request-method": "GET", "access-control-request-headers": "if-none-match" }, "OPTIONS");
  assert.match(before.headers.get("access-control-allow-headers")!, /if-none-match/i);
});

test("sign-in opened by a robot on a server isn't counted as a person", async (t) => {
  const { db, DB } = d1();
  t.after(() => db.close());
  const later: Promise<unknown>[] = [];
  const open = (cf: object | undefined, cookie = "") =>
    app.fetch(Object.assign(new Request("https://api.youasked.dev/v1/auth/providers?for=billing", { headers: { "user-agent": "Mozilla/5.0 (iPhone)", cookie } }), cf ? { cf } : {}), { ...env, DB }, { waitUntil: (p: Promise<unknown>) => void later.push(p), passThroughOnException() {} } as any);
  await open({ asn: 396982, asOrganization: "Google LLC" });
  await open({ asn: 9506, asOrganization: "Singtel Fibre Broadband" });
  await open(undefined);
  await open({ asn: 9506 }, "ya_team=1");
  await Promise.all(later);
  assert.deepEqual(db.prepare("SELECT who, n FROM counts WHERE step = 'signin' ORDER BY who").all().map((r: any) => `${r.who} ${r.n}`), ["person 2", "server 1"]);
  assert.equal(onServer(new Request("https://x.example")), false, "no network known");
});
