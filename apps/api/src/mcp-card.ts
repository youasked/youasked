// Who the hosted MCP server is, for a program that hasn't signed in: a Server Card (SEP-2127), and the AI Catalog that
// says where it is. A connected assistant hears the same from mcp.ts, out of the same constants, so the two can't disagree.
import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import { apiBase, sha256Hex } from "./auth";
import type { Env } from "./types";

export const PROTOCOLS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

export const SERVER_INFO = {
  name: "youasked",
  title: "YouAsked",
  version: "1.1.0",
  description: "Feature requests inside your app: see what people ask for, answer them, and tell them when it ships.",
  websiteUrl: "https://youasked.dev",
  icons: [{ src: "https://youasked.dev/brand/connector-icon-512.png", mimeType: "image/png", sizes: ["512x512"] }],
};

/** The name is the one we hold in the official MCP Registry. Tools aren't listed: a card may not, they come once connected. */
export const serverCard = (base: string) => ({
  $schema: "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json",
  name: "dev.youasked/youasked",
  title: SERVER_INFO.title,
  version: SERVER_INFO.version,
  description: SERVER_INFO.description,
  websiteUrl: "https://youasked.dev/mcp",
  repository: { url: "https://github.com/youasked/youasked", source: "github" },
  icons: SERVER_INFO.icons,
  remotes: [{ type: "streamable-http", url: `${base}/mcp`, supportedProtocolVersions: PROTOCOLS }],
});

export const aiCatalog = (base: string) => ({
  specVersion: "1.0",
  entries: [{ identifier: "urn:air:youasked.dev:mcp:youasked", type: "application/mcp-server-card+json", url: `${base}/mcp/server-card` }],
});

async function send(c: Context<any>, type: string, body: unknown) {
  const text = JSON.stringify(body);
  const etag = `"${(await sha256Hex(text)).slice(0, 20)}"`;
  const headers = { "content-type": type, "cache-control": "public, max-age=3600", etag };
  // Caches on the way may mark the tag as weak (W/"…"): it's still the same card.
  const same = (c.req.header("if-none-match") ?? "").split(",").some((t) => t.trim().replace(/^W\//, "") === etag);
  return same ? c.body(null, 304, headers) : c.body(text, 200, headers);
}

export const mcpCard = new Hono<{ Bindings: Env }>();
const open = cors({ origin: "*", allowMethods: ["GET"], allowHeaders: ["Content-Type", "If-None-Match"], exposeHeaders: ["ETag"], maxAge: 86400 });
// The first is where the standard puts it. The other two are from its drafts, and directories still ask there.
for (const path of ["/mcp/server-card", "/.well-known/mcp/server-card", "/.well-known/mcp/server-card.json"]) {
  mcpCard.use(path, open);
  mcpCard.get(path, (c) => send(c, "application/mcp-server-card+json", serverCard(apiBase(c))));
}
mcpCard.use("/.well-known/ai-catalog.json", open);
mcpCard.get("/.well-known/ai-catalog.json", (c) => send(c, "application/ai-catalog+json", aiCatalog(apiBase(c))));
