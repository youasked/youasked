// After `vite build` and the SSR build: write one HTML file per page into dist/ (the rendered page plus
// its title, description, canonical, social tags and structured data), then the sitemap and robots.txt.
// dist/pricing.html is served at /pricing by Workers static assets.
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { execFileSync } from "node:child_process";
import { renderPageCards } from "./og-pages.mjs";

const dist = new URL("../dist/", import.meta.url);
const ssr = new URL("../dist-ssr/entry-server.js", import.meta.url);
const { render, pagesFor, sources, markdownPages, cards, SITE, API } = await import(ssr.href);

// Each page's lastmod is the last commit that touched its source file (today if it has uncommitted changes).
const today = new Date().toISOString().slice(0, 10);
const repo = new URL("../../../", import.meta.url).pathname;
const git = (...args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8" }).trim();
const dates = {};
for (const { path, source } of sources) {
  let date = "";
  try {
    const dirty = git("status", "--porcelain", "--", source);
    date = dirty ? today : git("log", "-1", "--format=%cs", "--", source);
  } catch {
    // not a git checkout (a tarball build): fall back to today
  }
  dates[path] = date || today;
}
const pages = pagesFor(dates);
const images = await renderPageCards(cards, dist, SITE);

const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
// JSON inside <script>: stop "</script>" and "<!--" in the data from ending the block.
const ldJson = (data) => JSON.stringify(data).replace(/</g, "\\u003c");

const template = readFileSync(new URL("index.html", dist), "utf8");

function headFor(page) {
  const url = `${SITE}${page.path === "/" ? "/" : page.path}`;
  if (page.hidden) return { tags: `\n    <meta name="robots" content="noindex" />` };
  const image = `${SITE}${images[page.path] ?? "/og.png"}`;
  const tags = [
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="YouAsked" />`,
    `<meta property="og:title" content="${esc(page.title)}" />`,
    `<meta property="og:description" content="${esc(page.description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${image}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(page.title)}" />`,
    `<meta name="twitter:description" content="${esc(page.description)}" />`,
    `<meta name="twitter:image" content="${image}" />`,
    ...page.jsonLd.map((d) => `<script type="application/ld+json">${ldJson(d)}</script>`),
  ];
  return { tags: "\n    " + tags.join("\n    ") };
}

const twinFor = Object.fromEntries(markdownPages.map((md) => [md.path, `/${md.file}`]));

// The new text always goes in through a function: in a plain string, replace() reads "$15" as "group 1, then 5".
function build(page) {
  const { tags } = headFor(page);
  let html = template
    .replace('href="/index.md" title="This page as Markdown"', () => `href="${twinFor[page.path] ?? "/index.md"}" title="${twinFor[page.path] ? "This page" : "YouAsked"} as Markdown"`)
    .replace(/<title>.*?<\/title>/, () => `<title>${esc(page.title)}</title>`)
    .replace(/(<meta\s+name="description"\s+content=")[^"]*"/, (_, start) => `${start}${esc(page.description)}"`)
    .replace(/<meta property="og:title"[^>]*>\s*/, "")
    .replace(/<meta property="og:description"[^>]*>\s*/, "")
    .replace("</head>", () => `${tags}\n  </head>`)
    .replace('<div id="root"></div>', () => `<div id="root">${render(page.path)}</div>`);
  if (!html.includes('id="root">')) throw new Error(`no root for ${page.path}`);
  if (!page.hidden && !html.includes(`content="${esc(page.description)}"`)) throw new Error(`the description of ${page.path} didn't go in whole`);
  if (html.split("<head>").length !== 2 || html.split("</head>").length !== 2) throw new Error(`the head of ${page.path} is broken`);
  return html;
}

const fileFor = (path) => (path === "/" ? "index.html" : path === "/404" ? "404.html" : `${path.slice(1)}.html`);

let bytes = 0;
for (const page of pages) {
  const html = build(page);
  const out = new URL(fileFor(page.path), dist);
  mkdirSync(dirname(out.pathname), { recursive: true });
  writeFileSync(out, html);
  bytes += html.length;
}

// ---- Markdown twins of the docs pages, and one file with all of them for AI tools
for (const md of markdownPages) {
  const out = new URL(md.file, dist);
  mkdirSync(dirname(out.pathname), { recursive: true });
  writeFileSync(out, md.text);
}
writeFileSync(
  new URL("llms-full.txt", dist),
  `# YouAsked documentation\n\n> In-app feature requests for web, iOS and Android apps. Every docs page on ${SITE}/docs, as Markdown, in one file.\n\n` +
    markdownPages.map((md) => md.text.trim()).join("\n\n---\n\n") +
    "\n",
);

// ---- shadcn/ui registry: `npx shadcn@latest add https://youasked.dev/r/feature-requests.json`.
// The source is registry.json and registry/ at the top of the repo, which also works as youasked/youasked/<item>.
const registry = JSON.parse(readFileSync(new URL("../../../registry.json", import.meta.url), "utf8"));
mkdirSync(new URL("r/", dist), { recursive: true });
writeFileSync(new URL("r/registry.json", dist), JSON.stringify(registry, null, 2) + "\n");
for (const item of registry.items) {
  const files = item.files.map((f) => ({ ...f, content: readFileSync(new URL(`../../../${f.path}`, import.meta.url), "utf8") }));
  writeFileSync(new URL(`r/${item.name}.json`, dist), JSON.stringify({ $schema: "https://ui.shadcn.com/schema/registry-item.json", ...item, files }, null, 2) + "\n");
}

// ---- sitemap: our pages, plus every public board when the API can be reached (skipped silently otherwise)
const entries = pages.filter((p) => !p.hidden).map((p) => ({ loc: `${SITE}${p.path === "/" ? "/" : p.path}`, lastmod: dates[p.path] ?? today, priority: p.priority }));
const apiBase = process.env.SITEMAP_API || API;
let boards = 0;
try {
  const res = await fetch(`${apiBase}/v1/public/apps`, { signal: AbortSignal.timeout(4000) });
  if (res.ok) {
    const { apps } = await res.json();
    for (const a of apps) {
      if (a.slug === "acme") continue; // our made-up demo board: too thin for a searcher
      const lastmod = new Date(a.updatedAt).toISOString().slice(0, 10);
      // Only each board's main page: its roadmap and changelog repeat the same requests.
      entries.push({ loc: `${SITE}/${a.slug}`, lastmod, priority: 0.6 });
      boards++;
    }
  }
} catch {
  // the API isn't reachable from here; the sitemap just lists our own pages
}
writeFileSync(
  new URL("sitemap.xml", dist),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries
    .map((e) => `  <url><loc>${e.loc}</loc><lastmod>${e.lastmod}</lastmod><priority>${e.priority}</priority></url>`)
    .join("\n")}\n</urlset>\n`,
);
writeFileSync(new URL("robots.txt", dist), `User-agent: *\nAllow: /\nDisallow: /lab/\n\nSitemap: ${SITE}/sitemap.xml\n`);

// The Markdown and text files may still be fetched from the old workers.dev hosts; make sure they name the new ones.
const OLD = { "https://youasked.adenteo.workers.dev": SITE, "https://youasked-api.adenteo.workers.dev": API };
for (const f of readdirSync(dist, { recursive: true }).filter((f) => /\.(md|txt)$/.test(f) && f !== "robots.txt")) {
  const path = new URL(f, dist);
  let text = readFileSync(path, "utf8");
  for (const [from, to] of Object.entries(OLD)) text = text.replaceAll(from, to);
  writeFileSync(path, text);
}
rmSync(new URL("../dist-ssr/", import.meta.url), { recursive: true, force: true });
console.log(`prerendered ${pages.length} pages (${bytes} bytes), ${Object.keys(images).length} preview images, ${markdownPages.length} markdown twins, ${entries.length} sitemap urls, ${boards} public boards`);
