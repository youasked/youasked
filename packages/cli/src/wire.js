// Putting the widget into everything that isn't React: one script tag in a site's pages, or one call where a Vue,
// Svelte, Angular, Nuxt or Astro app starts.
import fs from "node:fs";
import path from "node:path";
import { addImport, editFile, mode, writeNew } from "./files.js";
import { choosePages, findPages, scriptTag, tagPage, withTag } from "./pages.js";
import { exists, isTheme, read, webEntry } from "./project.js";
import { bold, dim, green, ok, say, warn } from "./ui.js";

/** @typedef {import("./project.js").Project} Project */
/** @typedef {import("./files.js").Changes} Changes */
/** @typedef {{ key: string, accent: string | null, api: string, changes: Changes, manual: string[], wiring: import("./wiring.js").Wiring }} How `api` is "" for ours */

const some = (/** @type {string[]} */ names, max = 5) => (names.length > max ? `${names.slice(0, max).join(", ")} and ${names.length - max} more` : names.join(", "));

/** Where people of each framework keep the page the others are built from. @type {Record<string, string>} */
const LAYOUT = {
  django: "usually templates/base.html",
  rails: "usually app/views/layouts/application.html.erb",
  laravel: "usually resources/views/layouts/app.blade.php",
  phoenix: "usually root.html.heex, in your components/layouts folder",
  symfony: "usually templates/base.html.twig",
  aspnet: "usually Pages/Shared/_Layout.cshtml, or Components/App.razor. In those files, write the @ in the address twice",
  jekyll: "usually _layouts/default.html",
  hugo: "layouts/baseof.html. If only your theme has one, copy it there first, so an update of the theme doesn't undo it",
  eleventy: "usually _includes/base.njk",
  hexo: "usually layout/layout.ejs in your theme's folder",
};

/** One line in the page all others are built from, or in every page of a site without one. `accent` is only looked up when there's a tag to write. */
export function addToSite(/** @type {Project} */ p, /** @type {Omit<How, "accent"> & { accent: () => string | null }} */ { key, accent, api, changes, manual }) {
  const { id, pages, separate } = /** @type {import("./project.js").Site} */ (p.site);
  /** @type {string | null | undefined} */
  let colour;
  const tag = (/** @type {string} */ file) => scriptTag({ key, accent: (colour ??= accent() ?? ""), api, file });
  if (id === "extension") {
    manual.push(
      `Extensions can't load scripts from the web, so your pages are untouched. Save https://cdn.jsdelivr.net/npm/@youasked/js inside the extension as youasked.js, and put this before </body> in your popup or options page. To try it, open that page straight from its folder; inside the extension it shows once the app is claimed:\n\n${tag("").replace(/src="[^"]+"/, 'src="youasked.js"')}`,
    );
    return;
  }
  // WordPress has more themes than the one people see, and only that one counts.
  const themes = id === "wordpress" ? themesOf(p.cwd) : [];
  const theme = themeInUse(themes);
  const { edit, rest } = choosePages(id === "wordpress" ? pages.filter((x) => theme && x.rel.startsWith(theme.dir)) : pages, { separate });
  const tagged = pages.filter((x) => x.tagged);
  const todo = separate ? edit.filter((x) => !x.tagged) : tagged.length ? [] : edit;
  if (tagged.length) {
    for (const t of tagged) changes.push({ rel: t.rel, status: "unchanged" });
    ok(`Already in ${some(tagged.map((t) => t.rel))}`);
  }
  const done = todo.filter((x) => tag(x.rel) && (mode.dry || tagPage(x, tag(x.rel))));
  for (const x of done) changes.push({ rel: x.rel, status: "modified" });
  if (done.length) {
    const where = bold(some(done.map((x) => x.rel)));
    if (mode.dry) say(`  Would add one line to ${where}:`);
    else ok(`Added one line to ${where}:`);
    say(`      ${green(`+ ${tag(done[0].rel)}`)}`);
    const without = rest.filter((x) => !x.tagged);
    if (themes.length > 1) say(`  ${dim(`That's in the theme ${theme?.name}. Is another one on? Appearance > Themes in WordPress says. Then the line goes in that one.`)}`);
    if (without.length) say(`  ${dim(`${some(without.map((x) => x.rel))} ${without.length === 1 ? "is a page" : "are pages"} of ${without.length === 1 ? "its" : "their"} own, without it. Add the same line there if people should see it too.`)}`);
  } else if (id === "wordpress" && !tagged.length) {
    addToTheme(p, tag(""), theme, themes, changes, manual);
  } else if (!tagged.length) {
    const where = LAYOUT[id] ? `, ${LAYOUT[id]}` : "";
    const docs = rest.length ? ` I found ${some(rest.map((x) => x.rel), 8)}, and couldn't tell which one.` : "";
    manual.push(`Put this line just before </body> in the page the others are built from${where}.${docs}\n\n${tag("")}`);
  }
}

const NOTE = "// Feature requests: people ask and vote here, and hear when what they asked for ships. This key is made to be public.";

/** Block themes have no page of their own to edit. WordPress runs this at the end of every page, whatever the theme. */
const hook = (/** @type {string} */ tag) => `${NOTE}\nadd_action('wp_footer', function () { ?>\n  ${tag}\n<?php });\n`;

/** @typedef {{ dir: string, name: string, parent: string }} Theme `dir` is "" when the theme's own folder is the project */

/** @returns {Theme[]} */
function themesOf(/** @type {string} */ cwd) {
  const dirs = ["", ...["wp-content/themes", "themes", "web/app/themes"].flatMap((d) => readDirs(path.join(cwd, d)).map((n) => `${d}/${n}/`))];
  return dirs.flatMap((dir) => {
    const css = path.join(cwd, dir, "style.css");
    const text = exists(css) ? read(css) : "";
    return isTheme(text) ? [{ dir, name: path.basename(path.join(cwd, dir)), parent: /^[ \t*]*Template:[ \t]*(\S+)/im.exec(text)?.[1] ?? "" }] : [];
  });
}

/**
 * The theme that's on, as far as files can tell: the only one, or the only one that didn't come with WordPress. A child
 * theme goes before the one it builds on.
 */
export function themeInUse(/** @type {Theme[]} */ themes) {
  const parents = new Set(themes.map((t) => t.parent));
  const own = themes.filter((t) => !parents.has(t.name) && !/^twenty[a-z]+$/.test(t.name));
  return themes.length === 1 ? themes[0] : own.length === 1 ? own[0] : null;
}

function addToTheme(/** @type {Project} */ p, /** @type {string} */ tag, /** @type {Theme | null} */ theme, /** @type {Theme[]} */ themes, /** @type {Changes} */ changes, /** @type {string[]} */ manual) {
  const file = theme ? `${theme.dir}functions.php` : "";
  /** The file goes on in PHP to its end, so the lines can follow. Anything printed after a last ?> would break the site. */
  const add = (/** @type {string} */ code) => {
    const php = code.trimEnd().replace(/\?>$/, "").trimEnd();
    if (php.lastIndexOf("<?php") <= php.lastIndexOf("?>") || /^\s*namespace\b[^;]*\{/m.test(php)) return null;
    return `${php}\n\n${hook(tag)}`.replace(/\r?\n/g, code.includes("\r\n") ? "\r\n" : "\n");
  };
  if (file && exists(path.join(p.cwd, file)) && editFile(p.cwd, file, add, changes)) return;
  const which = !theme && themes.length ? ` I found ${some(themes.map((t) => t.name))}, and Appearance > Themes in WordPress says which one is on.` : "";
  manual.push(`Put this at the end of your theme's functions.php. It works with any theme.${which}\n\n${hook(tag)}`);
}

/** The call, in the style of the file it goes into. */
function lines(/** @type {Pick<How, "key" | "accent" | "api">} */ { key, accent, api }, like = "") {
  const single = /^import\b.*'[^']+';?[ \t]*$/m.test(like);
  const bare = /^import\b.*['"][ \t]*$/m.test(like) && !/^import\b.*;[ \t]*$/m.test(like);
  const style = (/** @type {string} */ s) => {
    const quoted = single ? s.replace(/"/g, "'") : s;
    return bare ? quoted.replace(/;$/, "") : quoted;
  };
  const extra = `${accent ? `, appearance: { accent: "${accent}" }` : ""}${api ? `, apiUrl: "${api}"` : ""}`;
  return { imports: style('import youasked from "@youasked/js";'), call: style(`youasked.init({ appKey: "${key}", label: "Ask us"${extra} });`) };
}

/** @returns {boolean} whether the widget starts with the app now */
export function wireWeb(/** @type {Project} */ p, /** @type {How} */ how) {
  const entry = webEntry(p);
  const { imports, call } = lines(how);
  const [there] = how.wiring.own;
  if (there && there !== entry?.file) {
    how.changes.push({ rel: there, status: "unchanged" });
    return ok(`It's already in ${bold(there)}`), true;
  }
  if (entry?.how === "plugin") return writeNew(p.cwd, entry.file, `${imports}\n\n${NOTE}\nexport default defineNuxtPlugin(() => {\n  ${call}\n});\n`, how.changes);
  if (entry?.how === "module") {
    if (!exists(path.join(p.cwd, entry.file))) return writeNew(p.cwd, entry.file, `${imports}\n\n${NOTE}\n${call}\n`, how.changes);
    return editFile(
      p.cwd,
      entry.file,
      (code) => {
        if (code.includes("@youasked/js")) return code;
        const l = lines(how, code);
        const eol = code.includes("\r\n") ? "\r\n" : "\n";
        return `${addImport(code, l.imports).trimEnd()}${eol}${eol}${NOTE}${eol}${l.call}${eol}`;
      },
      how.changes,
    );
  }
  if (entry?.how === "pages") {
    const pages = findPages(p.cwd, undefined, /\.astro$/);
    const tagged = pages.filter((x) => x.tagged);
    if (tagged.length) return ok(`Already in ${some(tagged.map((x) => x.rel))}`), true;
    const { edit } = choosePages(pages, { separate: false });
    let done = false;
    for (const page of edit) done = editFile(p.cwd, page.rel, (code) => withTag(code, `<script>\n  ${imports}\n  ${call}\n</script>`), how.changes) || done;
    return done;
  }
  return false;
}

/** Files that often carry a Content-Security-Policy. */
const HEADERS = [
  "next.config.ts", "next.config.mjs", "next.config.js", "nuxt.config.ts", "svelte.config.js", "astro.config.mjs", "vercel.json", "netlify.toml", "firebase.json", "_headers", "public/_headers", "static/_headers",
  "middleware.ts", "middleware.js", "proxy.ts", "proxy.js", "src/middleware.ts", "src/middleware.js", "src/proxy.ts", "src/proxy.js", "src/hooks.server.ts", "src/hooks.server.js",
  "server.js", "server.ts", "app.js", "app.ts", "index.js", "src/server.js", "src/server.ts", "src/app.js", "src/app.ts", "src/index.js", "src/index.ts",
  "config/initializers/content_security_policy.rb", "app.py", "Program.cs", ".htaccess", "public/.htaccess", "nginx.conf", "Caddyfile", "index.html", "src/index.html",
];

/** The file that sets a Content-Security-Policy with a say over scripts or connections, or "". Browsers follow it to the letter. */
export function findPolicy(/** @type {Project} */ p) {
  const settings = [];
  for (const dir of ["", "config", "config/settings", path.basename(p.cwd), ...(p.site ? readDirs(p.cwd) : [])]) for (const f of ["settings.py", "base.py", "production.py"]) settings.push(dir ? `${dir}/${f}` : f);
  const pages = p.site?.pages.filter((x) => x.closes).map((x) => x.rel) ?? [];
  for (const rel of new Set([...HEADERS, ...settings, ...pages])) {
    const abs = path.join(p.cwd, rel);
    if (!exists(abs) || !fs.statSync(abs).isFile()) continue;
    const code = read(abs).replace(/^\s*(#|\/\/|\*).*$/gm, "");
    if (/\bhelmet\(\s*\)/.test(code)) return rel;
    if (/content-security-policy|content_security_policy|contentSecurityPolicy|SECURE_CSP\b|\bCSP_\w+_SRC\b/i.test(code) && /(script|default|connect)[-_]?src/i.test(code)) return rel;
  }
  return "";
}

const readDirs = (/** @type {string} */ cwd) => {
  try {
    return fs.readdirSync(cwd, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith(".") && e.name !== "node_modules").map((e) => e.name);
  } catch {
    return [];
  }
};

/** What a site with a Content-Security-Policy has to allow. The script tag also needs its address in script-src. */
export function sayPolicy(/** @type {Project} */ p, /** @type {string} */ api, /** @type {string[]} */ manual) {
  const file = findPolicy(p);
  if (!file) return;
  const scripts = p.kind === "site" ? "script-src https://cdn.jsdelivr.net\n" : "";
  warn(`${file} sets a Content-Security-Policy. The browser blocks the widget until that allows it.`);
  manual.push(`Add these to the Content-Security-Policy in ${file}, or the browser blocks the widget:\n\n${scripts}connect-src ${api}\nimg-src ${api} blob: data:\n\nNo connect-src or img-src line there yet? Start the new one with what's in default-src. More: https://youasked.dev/docs/troubleshooting#csp`);
}
