// Looking at the project: what framework, which package manager, where files go.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { findPages } from "./pages.js";
import { quietCode } from "./quiet.js";

/**
 * `site` is a website without a front-end framework we have a package for: a server's templates, or plain pages.
 * @typedef {"next-app" | "next-pages" | "vite" | "remix" | "cra" | "react" | "expo" | "web" | "site" | "ios" | "android" | "unknown"} Kind
 * `open`: this folder itself gets handed out, so nothing secret may be in it. The web server gives it to visitors
 * ("site"), it goes to an extension store ("store"), or it's packed into an app people install ("app"). `envFile` is ""
 * then, until the publishable key is known: see envFileOf in wiring.js.
 * @typedef {{
 *   cwd: string, kind: Kind, label: string, pkg: any, ts: boolean, src: boolean, sdk: string,
 *   pm: "npm" | "pnpm" | "yarn" | "bun", envFile: string, open?: "site" | "store" | "app" | "",
 *   keyVar: string, secretVar: string, apiVar: string, keyExpr: string, apiExpr: string,
 *   site?: Site,
 * }} Project
 * @typedef {{ id: string, separate: boolean, pages: import("./pages.js").Page[] }} Site
 */

/** Why nothing secret may be in a folder, by what `open` says about it. */
export const HANDED_OUT = {
  site: "and anything in this folder can end up on your website",
  store: "and this folder is what goes to the store",
  app: "and anything in this folder can end up inside your app",
};

export const exists = (/** @type {string} */ p) => fs.existsSync(p);
const isFolder = (/** @type {string} */ p) => fs.statSync(p, { throwIfNoEntry: false })?.isDirectory() ?? false;
export const read = (/** @type {string} */ p) => fs.readFileSync(p, "utf8");

export function readPackageJson(/** @type {string} */ cwd) {
  try {
    return JSON.parse(read(path.join(cwd, "package.json")));
  } catch {
    return null;
  }
}

/** The package manager this project uses. In a monorepo its lockfile sits further up. */
function detectPm(/** @type {string} */ cwd) {
  /** @type {["pnpm" | "yarn" | "bun" | "npm", string[]][]} */
  const locks = [["pnpm", ["pnpm-lock.yaml", "pnpm-workspace.yaml"]], ["yarn", ["yarn.lock"]], ["bun", ["bun.lockb", "bun.lock"]], ["npm", ["package-lock.json", "npm-shrinkwrap.json"]]];
  for (let dir = cwd; dir !== os.homedir(); dir = path.dirname(dir)) {
    const field = String(readPackageJson(dir)?.packageManager ?? "");
    const found = locks.find(([pm]) => field.startsWith(`${pm}@`)) ?? locks.find(([, files]) => files.some((f) => exists(path.join(dir, f))));
    if (found) return found[0];
    if (exists(path.join(dir, ".git")) || dir === path.dirname(dir)) break;
  }
  return "npm";
}

/** Next.js takes the `app` or `pages` at the top of the project, and only looks in `src` when there's none. "" without either. */
export const nextFolder = (/** @type {string} */ cwd, /** @type {"app" | "pages"} */ name) => [name, `src/${name}`].find((dir) => isFolder(path.join(cwd, dir))) ?? "";

/** The layouts in a Next.js app that hold the page itself, <html> and all. With languages in the address it's app/[locale]/layout.tsx. */
export function rootLayouts(/** @type {string} */ cwd) {
  const queue = [nextFolder(cwd, "app")].filter(Boolean);
  const found = [];
  for (let i = 0; i < queue.length && i < 400; i++) {
    let entries;
    try {
      entries = fs.readdirSync(path.join(cwd, queue[i]), { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      if (e.isDirectory() && e.name !== "api") queue.push(`${queue[i]}/${e.name}`);
      else if (/^layout\.(tsx|jsx|js)$/.test(e.name)) found.push(`${queue[i]}/${e.name}`);
    }
  }
  const whole = found.filter((f) => /<html\b/i.test(quietCode(read(path.join(cwd, f)))));
  return whole.length ? whole : found.slice(0, 1);
}

/** Does this Next.js app show pages from its pages folder too? One with only an API in there doesn't. */
export function pagesBeside(/** @type {string} */ cwd) {
  const dir = nextFolder(cwd, "pages");
  return Boolean(dir) && fs.readdirSync(path.join(cwd, dir), { withFileTypes: true }).some((e) => (e.isDirectory() ? e.name !== "api" : /^(?!(_document|_error|404|500)\.)[^.].*\.(tsx|jsx|js|mdx?)$/.test(e.name)));
}

/** The React this project runs, or Infinity when it doesn't say. */
function reactVersion(/** @type {string} */ cwd, /** @type {Record<string, string>} */ deps) {
  const there = readPackageJson(path.join(cwd, "node_modules/react"))?.version;
  const asked = String(there ?? deps.react ?? "").split("||").map((r) => parseInt(r.replace(/^[^\d]*/, ""), 10)).filter(Number.isFinite);
  return asked.length ? Math.max(...asked) : Infinity;
}

/** @returns {Project | null} null when there is no package.json here. */
export function detectProject(/** @type {string} */ cwd) {
  const pkg = readPackageJson(cwd);
  if (!pkg) return null;
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  const has = (/** @type {string} */ n) => n in deps;
  const ts = exists(path.join(cwd, "tsconfig.json")) || has("typescript");
  const src = exists(path.join(cwd, "src", "app")) || exists(path.join(cwd, "src", "pages"));

  /** @type {Kind} */
  let kind = "unknown";
  let label = "a package.json, but not what makes your pages";
  if (has("expo") || has("react-native")) {
    kind = "expo";
    label = "Expo / React Native";
  } else if (has("next")) {
    // Some only keep an API or a sitemap in app/, and all their pages in pages/.
    const appDir = (exists(path.join(cwd, "app")) || exists(path.join(cwd, "src", "app"))) && (rootLayouts(cwd).length > 0 || !pagesBeside(cwd));
    kind = appDir ? "next-app" : "next-pages";
    label = appDir ? "Next.js (app router)" : "Next.js (pages router)";
  } else if (has("@remix-run/react") || has("@react-router/dev")) {
    kind = "remix";
    label = has("@remix-run/react") ? "Remix" : "React Router";
  } else if (has("vite") && has("react")) {
    kind = "vite";
    label = has("@tanstack/react-start") ? "TanStack Start" : "Vite + React";
  } else if (has("react-scripts")) {
    kind = "cra";
    label = "React (Create React App)";
  } else if (has("nuxt") || has("vue") || has("@sveltejs/kit") || has("svelte") || has("@angular/core") || has("astro") || has("vite")) {
    // Not React: the script-tag / ESM build, which carries its own renderer.
    kind = "web";
    label = has("nuxt")
      ? "Nuxt"
      : has("vue")
        ? "Vue"
        : has("@sveltejs/kit")
          ? "SvelteKit"
          : has("svelte")
            ? "Svelte"
            : has("@angular/core")
              ? "Angular"
              : has("astro")
                ? "Astro"
                : "a Vite site";
  } else if (has("react") && has("react-dom")) {
    // Webpack, Parcel, Rspack and so on: each has its own way with settings, so nothing in the code may count on one.
    kind = "react";
    label = "React";
  }
  const named = kind; // its env file and names stay the same whatever React it runs
  // Our React package needs 18. The script-tag build brings its own renderer, so it runs next to any version.
  const react = ["vite", "cra", "react", "next-app", "next-pages"].includes(kind) ? reactVersion(cwd, deps) : Infinity;
  if (react < 18) {
    label = kind.startsWith("next") ? `Next.js with React ${react}` : `React ${react}`;
    kind = "web";
  }

  // Keys go in .env.local, which these templates already keep out of git. A project set up earlier stays with its .env.
  const local = (/** @type {string} */ keyVar) => (readEnv(path.join(cwd, ".env"))[keyVar] ? ".env" : ".env.local");
  const vars =
    named === "expo"
      ? { envFile: local("EXPO_PUBLIC_YOUASKED_KEY"), keyVar: "EXPO_PUBLIC_YOUASKED_KEY", apiVar: "EXPO_PUBLIC_YOUASKED_API_URL", keyExpr: "process.env.EXPO_PUBLIC_YOUASKED_KEY", apiExpr: "process.env.EXPO_PUBLIC_YOUASKED_API_URL" }
      : named === "next-app" || named === "next-pages"
      ? { envFile: ".env.local", keyVar: "NEXT_PUBLIC_YOUASKED_KEY", apiVar: "NEXT_PUBLIC_YOUASKED_API_URL", keyExpr: "process.env.NEXT_PUBLIC_YOUASKED_KEY", apiExpr: "process.env.NEXT_PUBLIC_YOUASKED_API_URL" }
      : named === "unknown" || named === "react" || named === "web"
        ? { envFile: ".env", keyVar: "YOUASKED_KEY", apiVar: "YOUASKED_API_URL", keyExpr: "", apiExpr: "" }
        : named === "cra"
        ? { envFile: local("REACT_APP_YOUASKED_KEY"), keyVar: "REACT_APP_YOUASKED_KEY", apiVar: "REACT_APP_YOUASKED_API_URL", keyExpr: "process.env.REACT_APP_YOUASKED_KEY", apiExpr: "process.env.REACT_APP_YOUASKED_API_URL" }
        : { envFile: named === "vite" ? local("VITE_YOUASKED_KEY") : ".env", keyVar: "VITE_YOUASKED_KEY", apiVar: "VITE_YOUASKED_API_URL", keyExpr: "import.meta.env.VITE_YOUASKED_KEY", apiExpr: "import.meta.env.VITE_YOUASKED_API_URL" };

  /** The widget package for this platform. Pages we can't place get the script tag, which needs none. */
  const sdk = kind === "expo" ? "@youasked/react-native" : kind === "web" ? "@youasked/js" : kind === "unknown" ? "" : "@youasked/react";
  return { cwd, kind, label, pkg, ts, src, sdk, pm: detectPm(cwd), secretVar: "YOUASKED_SECRET_KEY", ...vars };
}

/** Is this file in git? Then .gitignore does nothing for it, and a secret written in it is no secret. */
export const inGit = (/** @type {string} */ cwd, /** @type {string} */ file) => spawnSync("git", ["ls-files", "--error-unmatch", "--", file], { cwd, stdio: "ignore" }).status === 0;

/** Electron and NW.js pack the project's folder into the app, and Flutter whatever its pubspec lists, often the .env. */
const packedIntoApp = (/** @type {string} */ cwd, /** @type {any} */ pkg) => ["electron", "nw"].some((n) => n in { ...pkg?.dependencies, ...pkg?.devDependencies }) || isFlutter(cwd);

export function isFlutter(/** @type {string} */ cwd) {
  const spec = exists(path.join(cwd, "pubspec.yaml")) ? read(path.join(cwd, "pubspec.yaml")) : "";
  // The root of a Dart workspace only lists what's in it, and one of those may be a website.
  return /^\s*(sdk:\s*)?flutter\b/m.test(spec) && (!/^workspace:/m.test(spec) || exists(path.join(cwd, "lib")));
}

/**
 * Some projects have their .env in git and what's secret in .env.local: it's how Symfony does it. Our keys go there too
 * then, unless they're in .env already. In a few Python projects .env is a folder, with a virtual environment in it.
 * A folder that gets handed out holds no keys at all, unless somebody has put ours there before.
 */
function withPrivateEnv(/** @type {Project} */ p) {
  if (packedIntoApp(p.cwd, readPackageJson(p.cwd))) {
    p.open = "app";
    if (p.site?.id === "html" && !isFlutter(p.cwd)) p.label = "an Electron app";
  }
  // React or Vue in a PHP site: the server that runs the index.php at the top hands out the rest of the folder too.
  if (!p.site && ["vite", "cra", "react", "web", "unknown"].includes(p.kind) && exists(path.join(p.cwd, "index.php"))) p.open ||= "site";
  if (p.open) p.envFile = [".env.local", ".env"].find((f) => readEnv(path.join(p.cwd, f))[p.secretVar]) ?? "";
  else if (p.envFile === ".env" && !readEnv(path.join(p.cwd, ".env"))[p.keyVar] && (p.site?.id === "symfony" || isFolder(path.join(p.cwd, ".env")) || inGit(p.cwd, ".env"))) p.envFile = ".env.local";
  return p;
}

/**
 * What this folder is, whatever it's written in, and where its keys go.
 * @returns {Project | null}
 */
export function detect(/** @type {string} */ cwd) {
  const p = recognise(cwd);
  return p && withPrivateEnv(p);
}

/**
 * Rails, Laravel and Django often keep a package.json for their styles or a bit of Vue; what people see still comes from
 * a template of theirs, so that's where the widget goes.
 */
function recognise(/** @type {string} */ cwd) {
  const js = detectProject(cwd);
  if (js && !["unknown", "web", "vite", "cra", "react"].includes(js.kind)) return js;
  const site = detectSite(cwd, js?.pkg);
  if (js && js.kind !== "unknown") return site && (site.certain || (js.kind === "web" && !webEntry(js))) ? site.project : js;
  // The root of a monorepo has pages somewhere below, and they belong to one of its apps.
  if (js && !site?.certain && appsBelow(cwd).length) return js;
  if (site?.certain) return site.project;
  return detectNative(cwd) ?? site?.project ?? js;
}

/**
 * Where a Vue, Svelte, Angular, SvelteKit, Nuxt or Astro app starts in the browser, or one on an older React. Null when
 * we can't tell.
 * @returns {{ file: string, how: "module" | "plugin" | "pages" | "hand" } | null}
 */
export function webEntry(/** @type {Project} */ p) {
  const first = (/** @type {string[]} */ names) => firstExisting(p.cwd, names);
  if (p.label === "Nuxt") {
    const config = first(["nuxt.config.ts", "nuxt.config.js", "nuxt.config.mjs"]);
    const src = config && /\bsrcDir\s*:\s*["']([\w./-]+)["']/.exec(read(path.join(p.cwd, config)))?.[1];
    const dir = src ? src.replace(/^\.?\/|\/$/g, "") : first(["app/app.vue", "app/pages", "app/layouts", "app/components"]) ? "app" : "";
    return { file: `${dir ? `${dir}/` : ""}plugins/youasked.client.ts`, how: "plugin" };
  }
  if (p.label === "SvelteKit") return { file: first(["src/hooks.client.ts", "src/hooks.client.js"]) ?? `src/hooks.client.${p.ts ? "ts" : "js"}`, how: "module" };
  if (p.label === "Astro") return findPages(p.cwd, undefined, /\.astro$/).some((x) => x.closes) ? { file: "", how: "pages" } : null;
  if (p.label.startsWith("Next.js")) return { file: "", how: "hand" }; // it only starts in the browser, inside a component
  if (/^React \d/.test(p.label)) {
    const file = first(["main", "index"].flatMap((n) => ["tsx", "jsx", "ts", "js"].map((e) => `src/${n}.${e}`)));
    return file ? { file, how: "module" } : null;
  }
  if (p.label === "Angular") return first(["src/main.ts"]) ? { file: "src/main.ts", how: "module" } : null;
  const html = first(["index.html", "src/index.html"]);
  const tag = html && [...read(path.join(p.cwd, html)).matchAll(/<script\b[^>]*>/gi)].map((m) => m[0]).find((t) => /type=["']?module/i.test(t) && /\bsrc=/i.test(t));
  const src = tag && /\bsrc=["']?([^"'\s>]+)/i.exec(tag)?.[1].replace(/^\.?\//, "");
  return src && /\.[cm]?[jt]sx?$/.test(src) && exists(path.join(p.cwd, src)) ? { file: src, how: "module" } : null;
}

/** Every WordPress theme starts its style.css with its name. */
export const isTheme = (/** @type {string} */ css) => /^[ \t*]*Theme Name:/im.test(css);

const YAMLS = ["toml", "yaml", "yml", "json"];

/**
 * Frameworks that write their own pages, first fit wins. `certain` ones are websites even before there's a page to see.
 * `skip` are folders with pages that aren't theirs to edit.
 * @type {{ id: string, label: string, certain?: boolean, skip?: RegExp, is: (d: Folder) => unknown }[]}
 */
const SITES = [
  { id: "extension", label: "a browser extension", certain: true, is: (d) => d.text("manifest.json").includes('"manifest_version"') },
  { id: "wordpress", label: "WordPress", certain: true, skip: /plugins$/, is: (d) => ["wp-config.php", "wp-content", "web/wp-config.php"].some(d.has) || isTheme(d.text("style.css")) || d.list("themes").some((n) => isTheme(d.text(`themes/${n}/style.css`))) },
  { id: "laravel", label: "Laravel", certain: true, is: (d) => d.has("artisan") },
  { id: "django", label: "Django", certain: true, is: (d) => d.has("manage.py") },
  { id: "rails", label: "Rails", certain: true, is: (d) => d.has("config/routes.rb") || d.has("bin/rails") },
  { id: "phoenix", label: "Phoenix", certain: true, is: (d) => /:phoenix\b/.test(d.text("mix.exs")) },
  { id: "symfony", label: "Symfony", certain: true, is: (d) => d.has("bin/console") && d.text("composer.json").includes('"symfony/') },
  { id: "aspnet", label: "ASP.NET", certain: true, is: (d) => d.names.some((n) => /\.(cs|fs|vb)proj$/.test(n) && /Microsoft\.NET\.Sdk\.(Web|BlazorWebAssembly)/.test(d.text(n))) },
  { id: "hexo", label: "Hexo", certain: true, skip: /^public$/, is: (d) => "hexo" in d.deps },
  { id: "jekyll", label: "Jekyll", certain: true, is: (d) => d.has("_config.yml") || d.has("_config.yaml") },
  { id: "hugo", label: "Hugo", certain: true, skip: /^(themes|public|resources)$/, is: (d) => [...YAMLS.map((e) => `hugo.${e}`), ".hugo_build.lock", "config/_default"].some(d.has) || (YAMLS.some((e) => d.has(`config.${e}`)) && d.has("content") && ["archetypes", "themes", "layouts"].some(d.has)) },
  { id: "eleventy", label: "Eleventy", certain: true, is: (d) => "@11ty/eleventy" in d.deps },
  { id: "flask", label: "Flask", is: (d) => /\bflask\b/i.test(d.python()) },
  { id: "fastapi", label: "FastAPI", is: (d) => /\bfastapi\b/i.test(d.python()) },
  { id: "python", label: "Python", is: (d) => d.python() },
  { id: "go", label: "Go", is: (d) => d.has("go.mod") },
  { id: "rust", label: "Rust", is: (d) => d.has("Cargo.toml") },
  { id: "spring", label: "Spring Boot", is: (d) => /org\.springframework\.boot/.test(d.text("pom.xml") + d.text("build.gradle") + d.text("build.gradle.kts")) },
  { id: "java", label: "Java", is: (d) => ["pom.xml", "build.gradle", "build.gradle.kts"].some(d.has) },
  { id: "vapor", label: "Vapor", is: (d) => /vapor\/vapor/.test(d.text("Package.swift")) },
  { id: "php", label: "PHP", is: (d) => d.has("composer.json") || d.names.some((n) => n.endsWith(".php")) },
  { id: "express", label: "Express", is: (d) => "express" in d.deps },
  { id: "node", label: "Node", is: (d) => ["fastify", "koa", "hono", "@hapi/hapi", "ejs", "pug", "nunjucks", "handlebars"].some((n) => n in d.deps) },
];

/** @typedef {{ names: string[], deps: Record<string, string>, has: (rel: string) => boolean, list: (rel: string) => string[], text: (rel: string) => string, python: () => string }} Folder */

/** @returns {Folder} */
function folder(/** @type {string} */ cwd, /** @type {any} */ pkg) {
  // Nothing we can read is nothing we can recognise.
  const list = (/** @type {string} */ rel) => {
    try {
      return fs.readdirSync(path.join(cwd, rel));
    } catch {
      return [];
    }
  };
  const names = list("");
  const text = (/** @type {string} */ rel) => {
    try {
      return read(path.join(cwd, rel));
    } catch {
      return "";
    }
  };
  return {
    names,
    deps: { ...pkg?.dependencies, ...pkg?.devDependencies },
    has: (rel) => exists(path.join(cwd, rel)),
    list,
    text,
    python: () => names.filter((n) => /^(requirements.*\.txt|pyproject\.toml|Pipfile|setup\.py|(app|main|server|wsgi)\.py)$/.test(n)).map(text).join("\n"),
  };
}

/** Pages that git leaves out were built from others, so a change in them is gone with the next build. */
function withoutBuilt(/** @type {string} */ cwd, /** @type {import("./pages.js").Page[]} */ pages) {
  const ignored = (/** @type {string[]} */ files) => {
    const r = spawnSync("git", ["-c", "core.quotepath=off", "check-ignore", "-z", "--stdin"], { cwd, input: files.join("\0"), encoding: "utf8" });
    return new Set(r.status === 0 ? r.stdout.split("\0") : []);
  };
  if (!pages.length || ignored(["."]).size) return pages;
  const built = ignored(pages.map((p) => p.rel));
  return built.size ? pages.filter((p) => !built.has(p.rel)) : pages;
}

/** @returns {{ project: Project, certain: boolean } | null} */
function detectSite(/** @type {string} */ cwd, /** @type {any} */ pkg = null) {
  // Somebody's whole home folder isn't a site, and looking through it would take a while.
  if (cwd === os.homedir() || cwd === path.parse(cwd).root) return null;
  const d = folder(cwd, pkg);
  const found = SITES.find((s) => s.is(d));
  // An app of its own in a folder below keeps its pages: it gets set up from there.
  const pages = withoutBuilt(cwd, findPages(cwd, (dir) => Boolean(found?.skip?.test(path.basename(dir))) || !["unknown", undefined].includes(detectProject(dir)?.kind)));
  const docs = pages.filter((p) => p.closes > 0);
  const plain = !found && docs.some((p) => /^(public\/|www\/|site\/|src\/|web\/|htdocs\/|html\/|docs\/|app\/)?[^/]+$/.test(p.rel));
  if (!found?.certain && !(found ? docs.length : plain)) return null;

  const id = found?.id ?? "html";
  return {
    certain: Boolean(found?.certain),
    project: {
      cwd,
      kind: "site",
      label: found?.label ?? "a plain HTML site",
      pkg: { name: pkg?.name ?? path.basename(cwd) },
      ts: false,
      src: false,
      sdk: "",
      pm: "npm",
      envFile: ".env",
      open: id === "extension" ? "store" : id === "wordpress" || (!found?.certain && handedOut(d, id, docs)) ? "site" : "",
      keyVar: "YOUASKED_KEY",
      secretVar: "YOUASKED_SECRET_KEY",
      apiVar: "YOUASKED_API_URL",
      keyExpr: "",
      apiExpr: "",
      site: { id, separate: !found || id === "php", pages },
    },
  };
}

/** Where a PHP project keeps what visitors may open, when that's not the whole folder. */
const DOCROOTS = ["public", "web", "htdocs", "httpdocs", "public_html", "www", "webroot", "html"];

/** Servers that read their pages themselves, so one lying at the top of their folder says nothing about who can open the rest. */
const READS_ITS_OWN = /^(flask|fastapi|express|node|spring|java)$/;

/** Does a web server hand this folder out as it is? Then anybody can open any file in it, the .env too. */
function handedOut(/** @type {Folder} */ d, /** @type {string} */ id, /** @type {import("./pages.js").Page[]} */ docs) {
  // With an index page at the top, a server often gives out all that's beside it. Express is the one that then keeps
  // files with a dot in front to itself.
  if (id !== "express" && d.names.some((n) => /^index\.(html?|php)$/i.test(n))) return true;
  if (READS_ITS_OWN.test(id)) return false;
  return docs.some((p) => !p.rel.includes("/")) || (id === "php" && !DOCROOTS.some((dir) => d.has(`${dir}/index.php`) || d.has(`${dir}/index.html`)));
}

/** A server we know with no pages in it, so what people see is made elsewhere. Its name, or "". */
export const serverWithoutPages = (/** @type {string} */ cwd) => SITES.find((s) => !s.certain && s.is(folder(cwd, readPackageJson(cwd))))?.label ?? "";

const homeDir = () => path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "youasked");

/**
 * The keys of a folder that gets handed out. They're kept in your home folder instead, in a file named after the
 * publishable key, which is written in the pages or the code. "" when there's no key yet.
 */
export const homeEnvFor = (/** @type {string | undefined} */ key) => (key ? path.join(homeDir(), `${key.replace(/^ya_pub_/, "")}.env`) : "");

const BELONGS = "# These keys belong to ";

/** Says in a key file which folder it's for. An app can have two, like its website and its Android app. */
export function markFolder(/** @type {string} */ file, /** @type {string} */ cwd) {
  const lines = read(file).split("\n");
  if (lines.includes(BELONGS + cwd)) return;
  const at = lines.findIndex((l) => l && !(l.startsWith("#") && !l.startsWith(BELONGS)));
  lines.splice(at < 0 ? 0 : at, 0, BELONGS + cwd);
  fs.writeFileSync(file, lines.join("\n"));
}

/** The newest file in there that was written for this folder, for as long as the key isn't in the pages or the code. "" without one. */
export function homeEnvOf(/** @type {string} */ cwd) {
  try {
    const files = fs.readdirSync(homeDir()).filter((n) => n.endsWith(".env")).map((n) => path.join(homeDir(), n));
    const mine = files.filter((f) => read(f).split("\n").includes(BELONGS + cwd));
    return mine.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0] ?? "";
  } catch {
    return "";
  }
}

/** A file as people would write it: relative to the project, or from ~ when it's outside. */
export const shown = (/** @type {string} */ file) => (path.isAbsolute(file) && file.startsWith(os.homedir() + path.sep) ? `~${file.slice(os.homedir().length)}` : file);

/** The apps in a monorepo's usual folders, for when `init` is run at its root. */
export function appsBelow(/** @type {string} */ cwd) {
  /** @type {{ dir: string, label: string }[]} */
  const out = [];
  for (const group of ["apps", "packages", "."]) {
    let names = [];
    try {
      names = fs.readdirSync(path.join(cwd, group), { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== "node_modules" && !d.name.startsWith("."));
    } catch {
      continue;
    }
    for (const d of names) {
      const dir = path.join(cwd, group, d.name);
      const js = detectProject(dir);
      const site = js && js.kind !== "unknown" ? null : detectSite(dir, js?.pkg);
      const p = site?.certain ? site.project : js && js.kind !== "unknown" ? js : detectNative(dir);
      if (p) out.push({ dir: group === "." ? d.name : `${group}/${d.name}`, label: p.label });
    }
  }
  return out.slice(0, 8);
}

/**
 * A native iOS or Android project (no package.json). xcode.js puts the Swift package in and starts it. Android gets
 * the steps.
 * @returns {Project | null}
 */
export function detectNative(/** @type {string} */ cwd) {
  let names = [];
  try {
    names = fs.readdirSync(cwd);
  } catch {
    return null;
  }
  const ios = names.some((n) => n.endsWith(".xcodeproj") || n.endsWith(".xcworkspace")) || names.includes("Package.swift");
  // Servers in Java and Kotlin use Gradle too.
  const android =
    names.some((n) => /^(settings|build)\.gradle(\.kts)?$/.test(n)) &&
    (exists(path.join(cwd, "app/src/main/AndroidManifest.xml")) ||
      ["build.gradle", "build.gradle.kts", "settings.gradle", "settings.gradle.kts", "app/build.gradle", "app/build.gradle.kts", "gradle/libs.versions.toml"].some((f) => exists(path.join(cwd, f)) && /com\.android|plugins\.android/.test(read(path.join(cwd, f)))));
  if (!ios && !android) return null;
  const kind = ios ? "ios" : "android";
  const xcode = names.find((n) => n.endsWith(".xcodeproj"));
  const name = xcode ? xcode.replace(/\.xcodeproj$/, "") : path.basename(cwd);
  return /** @type {Project} */ ({
    cwd,
    kind,
    label: ios ? "an iOS project (Swift)" : "an Android project (Kotlin)",
    pkg: { name, dependencies: {} },
    ts: false,
    src: false,
    sdk: ios ? "https://github.com/youasked/youasked" : "com.github.youasked:youasked",
    pm: "npm",
    secretVar: "YOUASKED_SECRET_KEY",
    envFile: ".env",
    keyVar: "YOUASKED_KEY",
    apiVar: "YOUASKED_API_URL",
    keyExpr: "",
    apiExpr: "",
  });
}

/** Any other folder, for `init --keys-only`: it makes the app and says what to paste. */
export function unrecognised(/** @type {string} */ cwd) {
  const { names } = folder(cwd, null);
  const served = names.some((n) => /^(.+\.(html?|php)|\.htaccess)$/i.test(n));
  return withPrivateEnv({
    cwd, kind: "unknown", label: "", pkg: { name: path.basename(cwd) }, ts: false, src: false, sdk: "", pm: "npm",
    envFile: ".env", keyVar: "YOUASKED_KEY", secretVar: "YOUASKED_SECRET_KEY", apiVar: "YOUASKED_API_URL", keyExpr: "", apiExpr: "",
    ...(served && { open: "site", site: { id: "unknown", separate: true, pages: [] } }),
  });
}

/** First existing file out of the candidates (relative to cwd), or null. */
export function firstExisting(/** @type {string} */ cwd, /** @type {string[]} */ candidates) {
  return candidates.find((c) => exists(path.join(cwd, c))) ?? null;
}

/** @returns {[string, string[]]} */
export function installCommand(/** @type {Project["pm"]} */ pm, /** @type {string} */ pkgName) {
  return pm === "npm" ? ["npm", ["install", pkgName]] : [pm, ["add", pkgName]];
}

export function hasDependency(/** @type {Project} */ p, /** @type {string} */ name) {
  return Boolean(p.pkg.dependencies?.[name] || p.pkg.devDependencies?.[name]);
}

// ---------------------------------------------------------------- env files and .gitignore

/** Reads KEY=value pairs from an env file. Missing file is an empty object. */
export function readEnv(/** @type {string} */ file, /** @type {string[]} */ unique = []) {
  /** @type {Record<string, string>} */
  const out = {};
  if (!exists(file) || isFolder(file)) return out;
  for (const line of read(file).split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && unique.includes(m[1]) && Object.hasOwn(out, m[1])) {
      throw new Error(`Check ${m[1]} in ${path.basename(file)}. It appears more than once.`);
    }
    if (m) out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return out;
}

/** The claim link `init` saved as a comment next to the keys, if it's still there. */
export function savedClaimLink(/** @type {Project} */ p) {
  for (const f of [".env.local", ".env", ...(p.envFile ? [p.envFile] : [])]) {
    const abs = path.resolve(p.cwd, f);
    const m = exists(abs) && !isFolder(abs) && /https?:\/\/\S+\/claim\?token=\S+/.exec(read(abs));
    if (m) return m[0];
  }
  return "";
}

/**
 * Adds variables that aren't there yet and leaves existing ones alone. `note` goes above the first new one, as a comment.
 * @returns {{ added: string[], kept: string[] }}
 */
export function upsertEnv(/** @type {string} */ file, /** @type {Record<string, string>} */ vars, note = "") {
  const current = readEnv(file);
  const added = [];
  const kept = [];
  let text = exists(file) ? read(file) : "";
  for (const [k, v] of Object.entries(vars)) {
    if (current[k]) {
      kept.push(k);
      continue;
    }
    // An empty `KEY=` line gets filled in place instead of duplicated.
    const empty = new RegExp(`^(\\s*(?:export\\s+)?${k}\\s*=).*$`, "m");
    if (empty.test(text)) text = text.replace(empty, (_, start) => `${start}${v}`);
    else text += `${text && !text.endsWith("\n") ? "\n" : ""}${note && !added.length && !text.includes(note) ? `# ${note}\n` : ""}${k}=${v}\n`;
    added.push(k);
  }
  if (added.length) fs.writeFileSync(file, text, { mode: 0o600 });
  return { added, kept };
}

/** Does .gitignore already cover this file? Handles the usual globs (.env*, *.local, …), for where there's no git to ask. */
export function isIgnored(/** @type {string} */ gitignore, /** @type {string} */ file) {
  let out = false;
  for (const raw of gitignore.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || line.endsWith("/")) continue; // `.env/` is about folders only
    const not = line.startsWith("!");
    const pattern = line.slice(not ? 1 : 0).replace(/^\//, "");
    const re = new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*").replace(/\?/g, "[^/]")}$`);
    if (re.test(file)) out = !not;
  }
  return out;
}

/** @returns {"already" | "added" | "created"} */
export function ensureIgnored(/** @type {string} */ cwd, /** @type {string} */ file) {
  const gi = path.join(cwd, ".gitignore");
  const text = exists(gi) ? read(gi) : null;
  // Git knows best: 0 means it leaves the file out, 1 that it doesn't, and anything else that this isn't a repository.
  const { status } = spawnSync("git", ["check-ignore", "-q", "--", file], { cwd, stdio: "ignore" });
  if (status === 0 || (status !== 1 && isIgnored(text ?? "", file))) return "already";
  fs.writeFileSync(gi, text === null ? `${file}\n` : `${text}${text.endsWith("\n") || !text ? "" : "\n"}\n# YouAsked keys\n${file}\n`);
  return text === null ? "created" : "added";
}
