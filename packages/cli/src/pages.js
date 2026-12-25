// Pages written as HTML or a server's templates: which file every page is built from, and the script tag that goes in it.
import fs from "node:fs";
import path from "node:path";
import { phpOf, quietNotes, quietPage } from "./quiet.js";

/**
 * A page or template. `closes` counts the places where its body ends, `open` says no tag of its own says so, `part` that
 * another page is wrapped around it, `tagged` that our script is in it, and `key` is the publishable key it carries, if
 * that's written out.
 * @typedef {{ rel: string, abs: string, closes: number, open: boolean, part: boolean, tagged: boolean, key: string }} Page
 */

export const PAGE =
  /\.(html?|xhtml|php|phtml|erb|rhtml|[hl]?eex|twig|njk|nunjucks|ejs|eta|hbs|handlebars|mustache|liquid|jinja2?|j2|cshtml|vbhtml|razor|aspx|master|gohtml|tmpl|tpl|latte|ftlh?|jspf?|leaf|tera|edge|haml|slim|pug|jade)$/i;

/** Templates where indenting says what's inside what, so nothing is ever closed. */
const INDENTED = /\.(haml|slim|pug|jade)$/i;

/** Other people's code, built output, caches and tests. */
export const SKIP =
  /^(node_modules|bower_components|vendor|venv|env|virtualenv|site-packages|__pycache__|dist|build|_build|_site|out|target|bin|obj|deps|tmp|temp|logs?|cache|storage|coverage|staticfiles|collected_static|tests?|specs?|__tests__|e2e|cypress|fixtures|wp-admin|wp-includes|locales?|errors?|e?mails?([-_.]?(templates?|layouts?|views?|html|partials?))?|templates?[-_.]?e?mails?|mailers?|\..*)$/i;

/** Pages people don't browse: errors, and the files search engines ask for. */
const NOT_A_PAGE = /^(4\d\d|5\d\d|errors?|offline|maintenance|google[0-9a-f]{8,}|yandex_\w+|bingsiteauth)\b/i;
/** A name like order_email.html, email-confirm.html, VerifyEmail.html, welcomeMail.html or EMAIL.html. */
const MAIL = /(^|[-_. ])([Ee]?[Mm]ail(er)?s?|E?MAIL(ER)?S?)(?=[-_. A-Z])|[Ee]mail(?=[A-Z.])|(?<=[a-z\d])Mail(er)?s?(?=[-_. A-Z])/;
/** Mail programs run no scripts and load no styles, bar a font. So with one of those, it's a page about email. */
const BROWSED = /<script\b(?![^>]*ld\+json)|<link\b(?=[^>]*\bstylesheet\b)(?![^>]*\bfonts?\.)|<\?[^?]*\b(include|require)(_once)?\b/i;
/** Templates that end up on paper or in an inbox. On a site of finished pages, a name like this is just a page. */
const PRINTED = /newsletter|invoice|receipt|(^|[_-])(pdf|print)\b/i;

/**
 * Where the tag can go: just before </body> (</h:body> in JSF), and not one in a comment, a script or a line of PHP. HTML
 * lets you leave that tag out, and the page then ends with </html> or with the file. In Haml, Slim and Pug it's below the last line inside
 * `body`. An empty list means it isn't a whole page.
 * @returns {{ at: number, margin?: string }[]}
 */
function bodyEnds(/** @type {string} */ text, /** @type {string} */ file) {
  if (INDENTED.test(file)) return indentedEnds(text);
  const open = leftOut(text);
  if ((!open && !/<\/(h:)?body\s*>/i.test(text)) || sendsFile(text)) return [];
  const page = quietPage(text);
  const ends = [...page.matchAll(/<\/(?:h:)?body\s*>/gi)].map((m) => ({ at: m.index }));
  if (ends.length || !open) return ends;
  const html = page.search(/<\/html\s*>/i);
  if (html < 0 && text.lastIndexOf("<?") > text.lastIndexOf("?>")) return []; // the file ends in the middle of its PHP
  return [{ at: html < 0 ? text.trimEnd().length : html }];
}

/** A page from top to bottom that never mentions its body, like the ones in Flask's own tutorial. */
const leftOut = (/** @type {string} */ text) => /^(\ufeff|\xef\xbb\xbf)?\s*<(!doctype html|html)\b/i.test(text) && !/<\/?(h:)?body\b/i.test(text);

/** @returns {{ at: number, margin: string }[]} */
function indentedEnds(/** @type {string} */ text) {
  if (!/^[ \t]*(doctype|!!!|%?html)\b|^!!!/m.test(text)) return [];
  const lines = text.split("\n");
  const indent = (/** @type {number} */ i) => /^[ \t]*/.exec(lines[i])?.[0] ?? "";
  // The page's own `body` is the outermost: one in its styles or scripts sits deeper.
  const bodies = lines.flatMap((l, i) => (/^[ \t]*%?body(?![\w-]|:\s)/.test(l) ? [i] : []));
  const least = Math.min(...bodies.map((i) => indent(i).length));
  return bodies
    .filter((i) => indent(i).length === least)
    .map((from) => {
      let last = from;
      let margin = "";
      for (let i = from + 1; i < lines.length; i++) {
        if (!lines[i].trim()) continue;
        if (indent(i).length <= least) break;
        if (!margin || indent(i).length < margin.length) margin = indent(i);
        last = i;
      }
      return { at: lines.slice(0, last + 1).join("\n").length, margin: margin || `${indent(from)}  ` };
    });
}

/**
 * Does this PHP file send something else than a page: a table for Excel, a feed, a download? Not when it only does that
 * inside an `if`, because then the rest is still a page.
 */
function sendsFile(/** @type {string} */ text) {
  if (!/\bheader\s*\(/i.test(text)) return false;
  const php = phpOf(text);
  const other = /\bheader\s*\(\s*["']\s*Content-(?:Type\s*:\s*(?:application\/(?!xhtml)|text\/(?!html)|image\/|audio\/|video\/)|Disposition\s*:\s*attachment)/gi;
  const count = (/** @type {string} */ s, /** @type {string} */ c) => s.split(c).length;
  return [...php.matchAll(other)].some((m) => {
    const before = php.slice(0, m.index).replace(/"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\/\*[\s\S]*?\*\/|(?:\/\/|#(?!\[))[^\r\n]*/g, "");
    return count(before, "{") <= count(before, "}");
  });
}

/** Thymeleaf pages that sit inside a layout, or only hold pieces for other pages, are written as whole pages all the same. */
const isPart = (/** @type {string} */ text) =>
  /<html\b[^>]*\b(th:(replace|insert|include)|layout:decorate)\s*=/i.test(text) || (/\bth:fragment\s*=/i.test(text) && !/<html\b[^>]*\bth:fragment\s*=/i.test(text));

/** Our tag, wherever its script is served from. A data-app-key alone won't do: Dropbox's button has one too. */
export const OURS = /["'/]@youasked\/js\b|\byouasked(\.min)?\.js\b|\bdata-app-key\s*=\s*["']?ya_pub_/i;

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
          if (MAIL.test(e.name) && !BROWSED.test(text)) continue;
          const tagged = OURS.test(text) && OURS.test(quietNotes(text));
          out.push({
            rel: path.relative(cwd, abs).split(path.sep).join("/"),
            abs,
            closes: bodyEnds(text, e.name).length,
            open: !INDENTED.test(e.name) && leftOut(text),
            part: isPart(text),
            tagged,
            key: (tagged && /\bdata-app-key\s*=\s*["']?(ya_pub_[\w-]+)/i.exec(quietNotes(text))?.[1]) || "",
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

/** How many pages end with this footer. A controller that puts pages together itself names it once for each. */
const endWith = (/** @type {Page} */ footer, /** @type {Page[]} */ pages) => {
  const name = path.posix.basename(footer.rel).split(".")[0].replace(/^_+|[^\w-]/g, "");
  const brings = new RegExp(`(?:\\binclude\\w*|\\bpartial|\\btemplate|\\bviews?\\b|\\brender|\\brequire|\\bparse|\\{\\{\\{?>)[^\\r\\n]*?(?<!\\w)_*${name}(?!\\w)`, "gi");
  return pages.filter((p) => !p.closes).reduce((n, p) => n + (fs.readFileSync(p.abs, "latin1").match(brings)?.length ?? 0), 0);
};

/**
 * Where the tag goes: the one page the others are built from, or every page when each is a document of its own.
 * `rest` are documents that stay without it. Nothing in `edit` means it's not clear enough to touch.
 * @param {Page[]} pages
 * @param {{ separate: boolean }} o separate: a folder of finished pages, where no name means "layout"
 * @returns {{ edit: Page[], rest: Page[] }}
 */
export function choosePages(pages, { separate }) {
  let docs = pages.filter((p) => p.closes > 0 && (separate || !PRINTED.test(path.posix.basename(p.rel))));
  if (docs.some((p) => !p.part)) docs = docs.filter((p) => !p.part);
  // A header.php without a <body> looks like a page that leaves it out. When others do close theirs, it's just their top.
  if (docs.some((p) => !p.open)) docs = docs.filter((p) => !p.open || (separate && /\.x?html?$/i.test(p.rel)));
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
      // Most pages are whole ones, and only a few end with this footer. Then they all get the line, and so does it.
      if (LAYOUTS[best] === "footer" && edit.length && endWith(edit[0], pages) < docs.length - 1) edit = docs;
    }
    if (edit.length > 12) edit = [];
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
  // async, not defer: with defer the page's own start-up code (menus, forms, basket) waits for our file.
  return `<script ${attrs.join(" ")} ${/\.xhtml$/i.test(file) ? 'async="async"' : "async"}></script>`;
}

/** The page with the tag (one line or several) where its body ends, or null when that isn't exactly one place. */
export function withTag(/** @type {string} */ html, /** @type {string} */ tag, /** @type {string} */ file = "") {
  const ends = bodyEnds(html, file);
  if (ends.length !== 1) return null;
  const at = html[ends[0].at - 1] === "\r" ? ends[0].at - 1 : ends[0].at;
  // Nothing closes the page, so the tag comes after its last line.
  if (ends[0].margin !== undefined || !html.slice(at).trim()) {
    const nl = html.includes("\r\n") ? "\r\n" : "\n";
    return `${html.slice(0, at)}${tag.split("\n").map((l) => nl + (ends[0].margin ?? "") + l).join("")}${html.slice(at) || nl}`;
  }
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
  const next = withTag(fs.readFileSync(page.abs, "latin1"), tag, page.rel);
  if (next === null) return false;
  fs.writeFileSync(page.abs, next, "latin1");
  return true;
}
