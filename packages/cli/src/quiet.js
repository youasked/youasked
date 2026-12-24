// Code and pages with everything that only looks like code blanked out: same length, so a place found here is the same
// place in the real file.

const blank = (/** @type {string} */ s) => s.replace(/[^\r\n]/g, " ");

/** Comments, strings and templates. An apostrophe in JSX text (don't, {name}'s, </b>'s) opens no string: it's stuck to what it follows. */
const JS = /"(?:\\.|[^"\\\r\n])*"|(?<![\w)\]}]|[^=]>)'(?:\\.|[^'\\\r\n])*'|`(?:\\[\s\S]|[^`\\])*`|\/\*[\s\S]*?\*\/|(?<![:\\])\/\/[^\r\n]*/g;

/** JavaScript, TypeScript or JSX without what its comments, templates and strings say. `strings: true` keeps "…" and '…' readable. */
export const quietCode = (/** @type {string} */ code, { strings = false } = {}) =>
  code.replace(JS, (m) => (/["']/.test(m[0]) ? (strings ? m : m[0] + blank(m.slice(1, -1)) + m[0]) : blank(m)));

const SWIFT = /"""[\s\S]*?"""|"(?:\\.|[^"\\\r\n])*"|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g;

export const quietSwift = (/** @type {string} */ code) => code.replace(SWIFT, blank);

/** Comments in a page: HTML's own, and those of Jinja, Twig, Django, Blade, Handlebars, Razor and Go. */
const NOTES = /<!--(?!\[if\b)[\s\S]*?-->|\{\{!--[\s\S]*?--\}\}|\{\{--[\s\S]*?--\}\}|\{#[^\r\n]*?#\}|\{%-?\s*comment\b[\s\S]*?\bendcomment\s*-?%\}|@\*[\s\S]*?\*@|\{\{-?\s*\/\*[\s\S]*?\*\/\s*-?\}\}/g;

/** PHP from <? to ?>, or to the end of the file. A ?> in one of its strings doesn't end it, one in a // comment does. */
const PHP = /<\?(?!xml\b)(?:<<<[ \t]*(["']?)(\w+)\1\r?\n[\s\S]*?\n[ \t]*\2\b|\/\*[\s\S]*?(?:\*\/|$)|(?:\/\/|#(?!\[))(?:(?!\?>)[^\r\n])*|'(?:\\[\s\S]|[^'\\])*(?:'|$)|"(?:\\[\s\S]|[^"\\])*(?:"|$)|\?(?!>)|[^?'"/#<]+|[/#<])*(?:\?>|$)/g;

/** Only the PHP of a page. */
export const phpOf = (/** @type {string} */ page) => (page.match(PHP) ?? []).join("\n");

/** Code of ERB, EJS, JSP and ASP pages, and scripts, which carry pages of their own when they open a window to print. */
const CODE = /<%[\s\S]*?%>|<script\b[\s\S]*?<\/script\s*>/gi;

/** A page without its comments. */
export const quietNotes = (/** @type {string} */ page) => page.replace(NOTES, blank);

/** A page with only what the browser gets as markup. */
export const quietPage = (/** @type {string} */ page) => quietNotes(page.replace(PHP, blank)).replace(CODE, blank);

/** Where the brace, bracket or parenthesis at `from` is closed, or -1. Give it quiet code. */
export function closing(/** @type {string} */ code, /** @type {number} */ from) {
  for (let i = from, depth = 0; i < code.length; i++) {
    if ("({[".includes(code[i])) depth++;
    else if (")}]".includes(code[i]) && --depth === 0) return i;
  }
  return -1;
}
