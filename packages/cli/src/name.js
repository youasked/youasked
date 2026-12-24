// What to call the app. The people who use it read this name in the widget: "What would make Plantpal better for you?"
import fs from "node:fs";
import path from "node:path";
import { choosePages } from "./pages.js";
import { exists, isTheme, read } from "./project.js";

/** Titles and folder names that say nothing about whose site it is. */
const EMPTY = /^(home ?page|home|index|main|start|welcome|untitled|document|title|site|web ?site|web|www|app|web ?app|front ?end|client|public|public html|htdocs|html|src|source|docs|my (web ?)?(site|app)|new (app|project)|test|demo|example|laravel|react app|next app|create next app|vite.*|hello,? world)$/i;

/** Turns "my-cool_app" / "@scope/my-app" into "My Cool App". */
export function niceName(/** @type {string | undefined} */ raw) {
  return String(raw ?? "")
    .replace(/^@[^/]+\//, "")
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");
}

const plain = (/** @type {string} */ html) =>
  html.replace(/&amp;/g, "&").replace(/&(#0?39|apos|rsquo);/g, "'").replace(/&(quot|ldquo|rdquo);/g, '"').replace(/&nbsp;/g, " ").replace(/&(ndash|mdash|middot|bull);/g, "-").replace(/\s+/g, " ").trim();

/** Rails, Django, Blade, Twig, EJS, PHP and Razor write a title's changing parts with one of these. */
const CODE = /\{%[\s\S]*?%\}|\{\{[\s\S]*?\}\}|\{!![\s\S]*?!!\}|<%[\s\S]*?%>|<\?[\s\S]*?\?>|[#$]\{[^}]*\}|@\w[\w.]*(\([^)]*\))?/g;

/**
 * The name a site gives itself: its WordPress theme's, the one in its meta tags, or what its titles have in common, as
 * in "About · Chordbox" and "Chordbox: guitar chords you can hear". "" when it doesn't say.
 */
function siteName(/** @type {import("./project.js").Project} */ p) {
  const css = path.join(p.cwd, "style.css");
  if (p.site?.id === "wordpress") return (exists(css) && isTheme(read(css)) && /Theme Name:[ \t]*(.*\p{L}{2}.*)/iu.exec(read(css))?.[1].trim()) || "";
  const depth = (/** @type {string} */ rel) => rel.split("/").length * 2 - Number(/\bindex\./.test(rel));
  const files = (p.site ? p.site.pages.map((x) => x.rel) : ["index.html", "src/index.html", "public/index.html"]).sort((a, b) => depth(a) - depth(b)).slice(0, 200);
  // Said once, it only counts on the home page, or in the page the others are built from.
  const main = p.site ? choosePages(p.site.pages, p.site).edit.map((x) => x.rel).sort((a, b) => depth(a) - depth(b))[0] : "";
  /** @type {Map<string, { times: number, main: boolean }>} */
  const seen = new Map();
  for (const rel of files) {
    const abs = path.join(p.cwd, rel);
    if (!exists(abs) || fs.statSync(abs).size > 1_000_000) continue;
    const head = read(abs).slice(0, 20_000);
    const meta = /<meta\b[^>]*\b(?:property|name)=["'](?:og:site_name|application-name|apple-mobile-web-app-title)["'][^>]*>/i.exec(head)?.[0];
    const said = meta && plain((/\bcontent=["']([^"']+)["']/i.exec(meta)?.[1] ?? "").replace(CODE, ""));
    if (said && !EMPTY.test(said)) return said;
    const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1] ?? "";
    // Rails 8 writes <%= content_for(:title) || "Trailmix" %>.
    const text = plain((/\|\|\s*["']([^"']+)["']\s*%>/.exec(title)?.[1] ?? title).replace(CODE, " - "));
    for (const part of new Set(text.split(/\s*[|·•–—]\s*|\s+-+\s+|\s*::\s*|:\s+|^[\s-]+|[\s-]+$/).map((x) => x.trim()))) {
      if (!/\p{L}{2}/u.test(part) || EMPTY.test(part) || part.length > 40) continue;
      const was = seen.get(part);
      seen.set(part, { times: (was?.times ?? 0) + 1, main: Boolean(was?.main) || !main || rel === main });
    }
  }
  const [name = "", { times, main: here } = { times: 0, main: false }] = [...seen].sort((a, b) => b[1].times - a[1].times || Number(b[1].main) - Number(a[1].main))[0] ?? [];
  return times > 1 || (here && name.split(" ").length <= 3) ? name : "";
}

/** The best name we can give it, for the developer to change. */
export function nameOf(/** @type {import("./project.js").Project} */ p) {
  const own = niceName(p.pkg.name);
  const said = p.site || ["web", "vite", "cra", "react"].includes(p.kind) ? siteName(p) : "";
  // The same word, only without its capital.
  return (said === own.toLowerCase() ? own : said) || own || "My App";
}
