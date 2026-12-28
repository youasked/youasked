// Who is reading youasked.dev, as daily totals: people, and the assistants that read for them. The totals live with
// the API (counts.ts there). Nothing about the visitor is kept: no address, no id, no cookie of ours.
import { onServer } from "../../api/src/networks";

/** Assistants and search crawlers we want to see by name. The first match wins. */
const READERS: [RegExp, string][] = [
  // reading for one person, right now
  [/claude-user|claude-code/i, "claude"],
  [/chatgpt-user/i, "chatgpt"],
  [/perplexity-user/i, "perplexity"],
  [/mistralai-user/i, "mistral"],
  [/codex/i, "codex"],
  [/cursor/i, "cursor"],
  [/copilot/i, "copilot"],
  [/windsurf|codeium/i, "windsurf"],
  [/gemini|google-agent/i, "gemini"],
  [/\b(devin|replit|lovable|bolt|v0|cline|opencode|amp|jules|kiro|context7|firecrawl|tavily|jina)\b/i, "$1"],
  // filling a search index or a training set
  [/claude-searchbot/i, "claude-search"],
  [/claudebot|anthropic-ai/i, "claude-crawler"],
  [/oai-searchbot/i, "chatgpt-search"],
  [/gptbot/i, "openai-crawler"],
  [/perplexitybot/i, "perplexity-search"],
  [/exabot|exasearchbot/i, "exa-search"],
  [/bingbot/i, "bing-search"],
  [/googlebot/i, "google-search"],
  [/bravebot|brave\//i, "brave-search"],
  [/duckduckbot|duckassistbot/i, "duckduckgo-search"],
];

/** "person", an assistant's name, "terminal" (curl and friends), or null for the rest: scanners, previews, bots. */
export function reader(h: Headers): string | null {
  const ua = h.get("user-agent") ?? "";
  for (const [re, name] of READERS) {
    const m = re.exec(ua);
    if (m) return name === "$1" ? m[1].toLowerCase() : name;
  }
  if (/headless|lighthouse|bot\b|crawl|spider|preview|monitor|scan/i.test(ua)) return null;
  // Real browsers say they're navigating. Scripts that only borrow a browser's name don't.
  if (/^mozilla\//i.test(ua)) return h.get("sec-fetch-mode") === "navigate" && h.get("sec-fetch-dest") === "document" ? "person" : null;
  return /^(curl|wget|node|undici|axios|got|python|httpie|go-http|okhttp|bun|deno)/i.test(ua) ? "terminal" : null;
}

/** reader(), with robots that drive a real browser ("server") told apart from people by where they are. */
export function visitor(request: Request): string | null {
  const name = reader(request.headers);
  return name === "person" && onServer(request) ? "server" : name;
}

const SOURCES: [RegExp, string][] = [
  [/(^|\.)google\./, "google"], [/(^|\.)bing\.com$/, "bing"], [/duckduckgo\.com$/, "duckduckgo"], [/search\.brave\.com$/, "brave"],
  [/(^|\.)(chatgpt|openai)\.com$/, "chatgpt"], [/(^|\.)claude\.(ai|com)$/, "claude"], [/perplexity\.ai$/, "perplexity"], [/gemini\.google\.com$/, "gemini"],
  [/(^|\.)github\.com$/, "github"], [/(^|\.)npmjs\.com$/, "npm"], [/news\.ycombinator\.com$/, "hn"], [/(^|\.)reddit\.com$/, "reddit"],
  [/(^|\.)(x|twitter)\.com$|^t\.co$/, "x"], [/linkedin\.com$|lnkd\.in$/, "linkedin"], [/producthunt\.com$/, "producthunt"], [/youtube\.com$/, "youtube"],
];

/** Where a new visit came from: our own ?ref= code, a site we know, another site, or "direct". Null when they were already here. */
export function source(request: Request): string | null {
  const h = request.headers;
  if (/prefetch|prerender/.test(h.get("sec-purpose") ?? h.get("purpose") ?? "")) return null;
  if (h.get("cache-control") === "max-age=0") return null; // reloaded
  const site = h.get("sec-fetch-site");
  if (site === "same-origin" || site === "same-site") return null;
  const ref = new URL(request.url).searchParams.get("ref")?.toLowerCase() ?? "";
  // badge-acme and board-acme become "ref:badge" and "ref:board": which app it was stays out of our totals
  if (/^[a-z0-9][a-z0-9._-]{0,59}$/.test(ref)) return `ref:${ref.replace(/^(badge|board)-.*/, "$1")}`;
  let host = "";
  try {
    host = new URL(h.get("referer") ?? "").hostname.toLowerCase();
  } catch {
    return "direct";
  }
  if (host === "youasked.dev" || host.endsWith(".youasked.dev")) return null;
  const known = SOURCES.filter(([re]) => re.test(host)).at(-1);
  return known ? known[1] : `site:${host.replace(/^www\./, "")}`.slice(0, 80);
}

/**
 * The Markdown version of a page, for whoever reads that better: assistants that ask for it (Claude Code sends
 * "Accept: text/markdown, text/html"), and docs opened from a terminal with curl. Null for everyone else.
 */
export function markdownPath(h: Headers, path: string): string | null {
  const p = path.replace(/\/+$/, "");
  const doc = /^\/(install|docs|guides\/[a-z0-9-]+)(\/[a-z0-9-]+)?$/.test(p);
  if (p && !doc) return null;
  const asked = /\btext\/markdown\b/i.test(h.get("accept") ?? "");
  if (!asked && !(doc && reader(h) === "terminal")) return null;
  return p ? `${p}.md` : "/index.md";
}

/** Our own page's path, tidy. A public board is just "/board": whose it is stays out of our totals. */
export const pageName = (path: string, board: boolean) => (board ? "/board" : (path.replace(/\/+$/, "") || "/").toLowerCase());

/** People on our own team carry this cookie (the API sets it when they sign in), so they don't count. */
export const isTeam = (h: Headers) => /(?:^|;\s*)ya_team=1(?:;|$)/.test(h.get("cookie") ?? "");
