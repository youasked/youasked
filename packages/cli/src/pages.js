// Pages written as HTML or a server's templates: which file every page is built from, and the script tag that goes in it.
import fs from "node:fs";
import path from "node:path";

/**
 * A page or template. `closes` counts its </body> tags, `tagged` says our script is in it, and `key` is the
 * publishable key it carries, if that's written out.
 * @typedef {{ rel: string, abs: string, closes: number, tagged: boolean, key: string }} Page
 */

export const PAGE =
  /\.(html?|xhtml|php|phtml|erb|rhtml|[hl]?eex|twig|njk|nunjucks|ejs|eta|hbs|handlebars|mustache|liquid|jinja2?|j2|cshtml|vbhtml|razor|aspx|master|gohtml|tmpl|tpl|latte|ftlh?|jspf?|leaf|tera|edge)$/i;

/** Other people's code, built output, caches and tests. */
export const SKIP =
  /^(node_modules|bower_components|vendor|venv|env|virtualenv|site-packages|__pycache__|dist|build|_build|_site|out|target|bin|obj|deps|tmp|temp|logs?|cache|storage|coverage|staticfiles|collected_static|tests?|specs?|__tests__|e2e|cypress|fixtures|wp-admin|wp-includes|locales?|e?mails?|mailers?|\..*)$/i;

/** Pages people don't browse: errors, emails, and the files search engines ask for. */
const NOT_A_PAGE = /^(4\d\d|5\d\d|errors?|offline|maintenance|google[0-9a-f]{8,}|yandex_\w+|bingsiteauth)\b|e?mail(er)?\b/i;
/** Templates that end up on paper or in an inbox. On a site of finished pages, a name like this is just a page. */
const PRINTED = /newsletter|invoice|receipt|(^|[_-])(pdf|print)\b/i;

/**
 * Every page and template in the project, nearest first. `skip` leaves out folders that are an app of their own.
 * @param {string} cwd
 * @param {(dir: string) => boolean} [skip]
 * @param {RegExp} [kind] what counts as a page
 */
export function findPages(cwd, skip = () => false, kind = PAGE) {
  /** @type {Page[]} */
  const out = [];
  const queue = [cwd];
  for (let i = 0; i < queue.length && i < 3000 && out.length < 3000; i++) {
    let entries;
    try {
      entries = fs.readdirSync(queue[i], { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const abs = path.join(queue[i], e.name);
      if (e.isDirectory()) {
        if (!SKIP.test(e.name) && !skip(abs)) queue.push(abs);
      } else if (e.isFile() && kind.test(e.name) && !NOT_A_PAGE.test(e.name)) {
        try {
          if (fs.statSync(abs).size > 1_000_000) continue;
          const text = fs.readFileSync(abs, "latin1");
          out.push({
            rel: path.relative(cwd, abs).split(path.sep).join("/"),
            abs,
            closes: text.match(/<\/body\s*>/gi)?.length ?? 0,
            tagged: /@youasked\/js|\bdata-app-key\s*=/i.test(text),
            key: /\bdata-app-key\s*=\s*["']?(ya_pub_[\w-]+)/i.exec(text)?.[1] ?? "",
          });
        } catch {
          // Gone or unreadable: not worth stopping for.
        }
      }
    }
  }
  return out;
}

/** What frameworks and people call the page that all others are built from, most telling first. */
const LAYOUTS = ["base", "baseof", "layout", "application", "root", "app", "master", "default", "main", "site", "theme", "shell", "skeleton", "wrapper", "footer"];

/**
 * Where the tag goes: the one page the others are built from, or every page when each is a document of its own.
 * `rest` are documents that stay without it. Nothing in `edit` means it's not clear enough to touch.
 * @param {Page[]} pages
 * @param {{ separate: boolean }} o separate: a folder of finished pages, where no name means "layout"
 * @returns {{ edit: Page[], rest: Page[] }}
 */
export function choosePages(pages, { separate }) {
  const docs = pages.filter((p) => p.closes > 0 && (separate || !PRINTED.test(path.posix.basename(p.rel))));
  const rank = (/** @type {Page} */ p) => {
    const name = path.posix.basename(p.rel).split(".")[0].replace(/[\W_]/g, "").toLowerCase();
    // "BaseLayout" and "main_template" count as "base" and "main".
    const at = [name, name.replace(/(layout|template)$/, "")].map((n) => LAYOUTS.indexOf(n)).filter((i) => i >= 0);
    return at.length ? Math.min(...at) : LAYOUTS.length;
  };
  const deep = (/** @type {Page} */ p) => p.rel.split("/").length;
  let edit = docs;
  if (!separate && docs.length > 1) {
    const best = Math.min(...docs.map(rank));
    if (best < LAYOUTS.length) {
      const named = docs.filter((p) => rank(p) === best);
      const top = Math.min(...named.map(deep));
      const nearest = named.filter((p) => deep(p) === top);
      edit = nearest.length === 1 ? nearest : [];
    } else if (docs.length > 12) edit = [];
  }
  edit = edit.length > 40 ? [] : edit.filter((p) => p.closes === 1);
  return { edit, rest: docs.filter((p) => !edit.includes(p)) };
}

const SCRIPT = "https://cdn.jsdelivr.net/npm/@youasked/js";

/**
 * The tag. In Razor pages an @ starts code, so there it's written twice.
 * @param {{ key: string, accent?: string | null, api?: string, file?: string }} o
 */
export function scriptTag({ key, accent, api, file = "" }) {
  const src = process.env.YOUASKED_SCRIPT_URL || SCRIPT;
  const attrs = [`src="${/\.(cshtml|vbhtml|razor)$/i.test(file) ? src.replace(/@/g, "@@") : src}"`, `data-app-key="${key}"`, 'data-label="Ask us"'];
  if (accent) attrs.push(`data-accent="${accent}"`);
  if (api) attrs.push(`data-api-url="${api}"`);
  return `<script ${attrs.join(" ")} defer></script>`;
}

/** The page with the tag (one line or several) above </body>, or null when there isn't exactly one </body>. */
export function withTag(/** @type {string} */ html, /** @type {string} */ tag) {
  const ends = [...html.matchAll(/<\/body\s*>/gi)];
  if (ends.length !== 1) return null;
  const at = ends[0].index;
  const line = html.lastIndexOf("\n", at - 1) + 1;
  const lead = html.slice(line, at);
  if (lead.trim()) return `${html.slice(0, at)}${tag}${html.slice(at)}`; // the whole page is on one line
  const above = html.slice(0, line).trimEnd().split("\n").pop() ?? "";
  const indent = /^[ \t]*/.exec(above)?.[0] ?? "";
  const eol = html.slice(0, line).endsWith("\r\n") ? "\r\n" : "\n";
  const margin = indent.length > lead.length ? indent : lead;
  return `${html.slice(0, line)}${tag.split("\n").map((l) => margin + l + eol).join("")}${html.slice(line)}`;
}

/** Writes the tag into a page. The file is read and written byte for byte, so any encoding survives. */
export function tagPage(/** @type {Page} */ page, /** @type {string} */ tag) {
  const next = withTag(fs.readFileSync(page.abs, "latin1"), tag);
  if (next === null) return false;
  fs.writeFileSync(page.abs, next, "latin1");
  return true;
}
