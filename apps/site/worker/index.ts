// The youasked.dev worker. Static pages come from the assets binding; this script runs first to
//  - redirect www and the old workers.dev host to the apex,
//  - render public boards (/<slug>, /<slug>/roadmap, /<slug>/changelog, /<slug>/shipped/<n>) from the API,
//  - draw share cards (/og/<slug>/<n>.png).
import { boardPage, shell, shippedPage, type BoardApp, type Req, type Tab } from "./board";
import { aiCatalog } from "../../api/src/mcp-card";
import { onServer } from "../../api/src/networks";
import { isTeam, markdownPath, pageName, source, visitor } from "./count";
import { moved, withoutMd } from "./moved";
import { renderCard } from "./og";

type Env = {
  ASSETS: Fetcher;
  API_URL?: string;
  SITE_URL?: string;
  /** "1" draws a card per shipped request. Drawing needs more CPU than the Workers free plan allows (error 1102), so it's off until the account is on Workers Paid; until then cards use the site's own preview image. */
  SHARE_CARDS?: string;
  /** Adds to our daily totals, kept by the API worker (its Counter entrypoint). Optional: without it nothing is counted. */
  COUNT?: { add(step: string, what: string, who?: string): Promise<void> };
};

const SITE_DEFAULT = "https://youasked.dev";

// Proves youasked.dev owns the dev.youasked/* namespace in the official MCP Registry (HTTP verification).
// Public key only; the private key is ~/.config/youasked/mcp-registry-ed25519.pem on Aden's Mac.
const MCP_REGISTRY_AUTH = "v=MCPv1; k=ed25519; p=i+WPVfLnQqBb0joGgNRcRtY+f+8ewkCkK4VO5rhBcgQ=\n";
const API_DEFAULT = "https://api.youasked.dev";

/** Where to report a security problem (RFC 9116); SECURITY.md says the same. The date has to be under a year away, so it moves along. */
const securityTxt = (now: number) => `Contact: https://github.com/youasked/youasked/security/advisories/new
Contact: mailto:hello@youasked.dev
Expires: ${new Date(now + 180 * 86_400_000).toISOString().slice(0, 10)}T00:00:00.000Z
Preferred-Languages: en
Canonical: https://youasked.dev/.well-known/security.txt
Policy: https://github.com/youasked/youasked/security/policy
`;

const BOARD = /^\/([a-z0-9][a-z0-9-]{1,38}[a-z0-9])(?:\/(roadmap|changelog)|\/shipped\/(\d{1,9}))?\/?$/;
const OG = /^\/og\/([a-z0-9][a-z0-9-]{1,38}[a-z0-9])\/(\d{1,9})\.png$/;

async function api<T>(env: Env, path: string): Promise<T | null> {
  const res = await fetch(`${env.API_URL ?? API_DEFAULT}/v1/public${path}`, { cf: { cacheTtl: 30, cacheEverything: true } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`api ${res.status}`);
  return res.json<T>();
}

const html = (body: string, status = 200, cache = "public, max-age=60, s-maxage=300") =>
  new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": cache, "x-content-type-options": "nosniff" } });

async function notFound(env: Env, request: Request) {
  // The prerendered 404 page, served with a 404 status by the assets binding.
  const res = await env.ASSETS.fetch(new Request(new URL("/__not_found__", request.url)));
  return new Response(res.body, { status: 404, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60" } });
}

async function board(env: Env, request: Request, slug: string, tab: string | undefined, shipped: string | undefined) {
  const site = env.SITE_URL ?? SITE_DEFAULT;
  if (shipped) {
    const d = await api<{ app: { slug: string; name: string; boardUrl: string | null }; request: Req & { peopleAsked: number; shareImage: string | null; shareUrl: string | null } }>(env, `/apps/${slug}/shipped/${shipped}`);
    return d ? html(shell(shippedPage(site, d.app, d.request))) : notFound(env, request);
  }
  const t: Tab = tab === "roadmap" || tab === "changelog" ? tab : "top";
  const data: Parameters<typeof boardPage>[3] = {};
  const fill = async () => {
    if (t === "top") data.requests = (await api<{ requests: Req[] }>(env, `/apps/${slug}/requests`))?.requests ?? [];
    else if (t === "roadmap") data.roadmap = (await api<{ planned: Req[]; inProgress: Req[]; shipped: Req[] }>(env, `/apps/${slug}/roadmap`)) ?? { planned: [], inProgress: [], shipped: [] };
    else data.entries = (await api<{ entries: Req[] }>(env, `/apps/${slug}/changelog`))?.entries ?? [];
  };
  // both at once: the second question doesn't need the first one's answer, and an unknown address doesn't wait for it
  const rest = fill();
  rest.catch(() => {});
  const info = await api<{ app: BoardApp }>(env, `/apps/${slug}`);
  if (!info) return notFound(env, request);
  await rest;
  return html(shell(boardPage(site, info.app, t, data)));
}

async function card(env: Env, request: Request, ctx: ExecutionContext, slug: string, n: string) {
  if (env.SHARE_CARDS !== "1") {
    return new Response(null, { status: 302, headers: { location: "/og.png", "cache-control": "public, max-age=3600" } });
  }
  const cache = (caches as unknown as { default: Cache }).default;
  const key = new Request(new URL(request.url).origin + `/og/${slug}/${n}.png`);
  const hit = await cache.match(key);
  if (hit) return hit;
  const d = await api<{ app: { name: string }; request: { title: string; shipNote: string | null; peopleAsked: number } }>(env, `/apps/${slug}/shipped/${n}`);
  if (!d) return new Response("Not found", { status: 404, headers: { "cache-control": "public, max-age=60" } });
  const png = await renderCard({ app: d.app.name, title: d.request.title, note: d.request.shipNote, people: d.request.peopleAsked });
  const res = new Response(png, {
    headers: { "content-type": "image/png", "cache-control": "public, max-age=86400, s-maxage=2592000", "x-content-type-options": "nosniff" },
  });
  ctx.waitUntil(cache.put(key, res.clone()));
  return res;
}

/**
 * Security headers on everything the worker answers (audit M2, 18 Dec 2026). Files that skip the worker get the
 * same ones from public/_headers. Public boards (youasked.dev/<slug>) may be framed, in case someone embeds theirs;
 * every other page may only be framed by youasked.dev itself.
 */
const boards = new WeakSet<Response>();

function secure(res: Response): Response {
  const out = new Response(res.body, res);
  const h = out.headers;
  h.set("strict-transport-security", "max-age=31536000");
  h.set("x-content-type-options", "nosniff");
  h.set("referrer-policy", "strict-origin-when-cross-origin");
  if ((h.get("content-type") ?? "").startsWith("text/html") && !boards.has(res)) {
    h.set("x-frame-options", "SAMEORIGIN");
    h.set("content-security-policy", "frame-ancestors 'self'");
  }
  return out;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/hit") return hit(request, env, ctx);
    const page = await handle(request, env, ctx);
    const res = secure(page);
    tally(request, env, ctx, res, boards.has(page));
    return remember(request, res);
  },
};

/** The same address answers in HTML or Markdown, so caches must keep the two apart. */
function varied(res: Response): Response {
  if (!/^text\/(html|markdown)/.test(res.headers.get("content-type") ?? "")) return res;
  const out = new Response(res.body, res);
  out.headers.set("vary", "accept, user-agent");
  return out;
}

/** One page read, for our daily totals. Runs after the page is on its way, and a failure is nobody's problem. */
function tally(request: Request, env: Env, ctx: ExecutionContext, res: Response, board: boolean) {
  if (!env.COUNT || request.method !== "GET" || isTeam(request.headers)) return;
  const who = visitor(request);
  if (!who) return;
  const path = new URL(request.url).pathname;
  const add = (step: string, what: string) => ctx.waitUntil(Promise.resolve(env.COUNT!.add(step, what, who)).catch(() => {}));
  // Pages an assistant expected and didn't find are worth making.
  if (res.status === 404 && who !== "person" && who !== "server") return add("missing", pageName(path, false).slice(0, 80));
  if (res.status !== 200 || !/^text\/(html|markdown|plain)/.test(res.headers.get("content-type") ?? "")) return;
  add("page", pageName(path, board));
  const from = who === "person" ? source(request) : null;
  if (from) add("visit", from);
}

/** "Someone copied the install prompt." The page sends one word, and that word is all we keep. */
async function hit(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers: { allow: "POST" } });
  const what = (await request.text()).slice(0, 40);
  if (env.COUNT && /^(prompt|init|connect|code|page)$/.test(what) && request.headers.get("sec-fetch-site") === "same-origin" && !isTeam(request.headers)) {
    ctx.waitUntil(Promise.resolve(env.COUNT.add("copied", what, onServer(request) ? "server" : "person")).catch(() => {}));
  }
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
}

/**
 * First touch: a visit with ?ref= (the "Feedback by YouAsked" badge, a public board's footer, a link we
 * posted) is remembered for 90 days in the ya_ref cookie on the whole domain. The API reads it when the
 * visitor makes an account, so new accounts say where they came from. An existing code is kept.
 */
function remember(request: Request, res: Response): Response {
  const raw = new URL(request.url).searchParams.get("ref")?.toLowerCase().slice(0, 60) ?? "";
  if (!/^[a-z0-9][a-z0-9._-]*$/.test(raw)) return res;
  if (/(?:^|;\s*)ya_ref=/.test(request.headers.get("cookie") ?? "")) return res;
  if (!(res.headers.get("content-type") ?? "").includes("text/html")) return res;
  const out = new Response(res.body, res);
  out.headers.append("set-cookie", `ya_ref=${raw}; Domain=youasked.dev; Path=/; Max-Age=7776000; Secure; SameSite=Lax`);
  out.headers.set("cache-control", "private, no-store");
  return out;
}

async function handle(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const site = new URL(env.SITE_URL ?? SITE_DEFAULT);

    // Everything lives on the apex, except the Markdown and text files, which stay reachable on every host.
    if (!/\.(md|txt)$/.test(url.pathname) && (url.hostname === `www.${site.hostname}` || url.hostname.endsWith(".workers.dev"))) {
      return Response.redirect(`${site.origin}${url.pathname}${url.search}`, 301);
    }
    if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD" } });

    if (url.pathname === "/.well-known/mcp-registry-auth") {
      return new Response(MCP_REGISTRY_AUTH, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=300" } });
    }

    if (url.pathname === "/.well-known/security.txt") {
      return new Response(securityTxt(Date.now()), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=86400" } });
    }
    // Programs that look for assistant tools start at the domain, and ours live on the API's.
    if (url.pathname === "/.well-known/ai-catalog.json") {
      return Response.json(aiCatalog(env.API_URL ?? API_DEFAULT), { headers: { "content-type": "application/ai-catalog+json", "access-control-allow-origin": "*", "cache-control": "public, max-age=3600" } });
    }

    try {
      const og = OG.exec(url.pathname);
      if (og) return await card(env, request, ctx, og[1], og[2]);

      const md = markdownPath(request.headers, url.pathname);
      if (md) {
        const twin = await env.ASSETS.fetch(new Request(new URL(md, url), request));
        if (twin.status !== 404) return varied(twin);
      }

      // A real file or prerendered page wins.
      const asset = varied(await env.ASSETS.fetch(request));
      if (asset.status !== 404) return asset;

      const to = moved(url.pathname);
      if (to) {
        const next = new URL(to, url.origin);
        next.search = url.search;
        return Response.redirect(next.href, 301);
      }

      // /pricing.md and friends: the page has no Markdown version, so the page itself.
      if (url.pathname.endsWith(".md")) {
        const page = withoutMd(url);
        if ((await env.ASSETS.fetch(new Request(page, { headers: { accept: "text/html" } }))).status === 200) return Response.redirect(page.href, 302);
      }

      const m = BOARD.exec(url.pathname);
      if (m) {
        const res = await board(env, request, m[1], m[2], m[3]);
        boards.add(res);
        return res;
      }
      return asset;
    } catch (err) {
      console.error(err);
      return html("<!doctype html><title>Temporarily unavailable</title><p>This page is temporarily unavailable. Please try again in a minute.</p>", 502, "no-store");
    }
}
