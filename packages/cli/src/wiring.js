// Where the widget already is in a project: for doctor, and so that running init again adds nothing twice.
import fs from "node:fs";
import path from "node:path";
import { OURS } from "./pages.js";
import { homeEnvFor, homeEnvOf, nextFolder, pagesBeside, read, rootLayouts } from "./project.js";
import { quietCode, quietNotes, quietSwift } from "./quiet.js";

const js = (/** @type {string} */ code) => quietCode(code, { strings: true });

/** What the widget looks like in each kind of file, and how to read one without its comments. @type {[RegExp, RegExp, (code: string) => string][]} */
const MARKS = [
  [/\.(tsx|jsx|js|ts|mjs|mts)$/, /<YouAsked[\s>]|["']@youasked\/js["']/, js],
  [/\.(vue|svelte|astro)$/, OURS, quietNotes],
  [/\.swift$/, /\bYouAsked\.configure\(/, quietSwift],
  [/\.(kt|java)$/, /\bYouAsked\.configure\(/, quietSwift],
];
const SKIP = /^(node_modules|dist|build|out|Pods|DerivedData|vendor|tests?|__tests__|e2e|cypress|\..*)$/;

const DEFINED = /\b(?:function|const|let|class)\s+FeatureRequests\b/;
const FROM = /\bimport\b[^'"]*?\bFeatureRequests\b[^'"]*?\bfrom\s*["']([^"']+)["']/;
/** next/dynamic and React.lazy: an import too, though it reads like a component of their own. */
const LAZY = /\bFeatureRequests\s*(?::[^=]+)?=\s*(?:\w+\.)?\w*(?:dynamic|lazy|loadable)\w*\s*(?:<[^()]*>)?\(\s*(?:async\s*)?\(\s*\)\s*=>[^;]{0,200}?\bimport\s*\(\s*["']([^"']+)["']/i;

/** Does this import lead to that file? An alias like "@/" could be any folder, so then the rest of the path has to fit. */
function leadsTo(/** @type {{ rel: string, from: string }} */ { rel, from }, /** @type {string} */ file) {
  const bare = (/** @type {string} */ f) => f.replace(/\.[cm]?[jt]sx?$/, "").replace(/\/index$/, "");
  if (from.startsWith(".")) return bare(path.posix.join(path.posix.dirname(rel), from)) === bare(file);
  return `/${bare(file)}`.endsWith(`/${bare(from).replace(/^[@~#]?[\w-]*\//, "")}`);
}

/**
 * `own`: the files that show the widget. `used`: those that put our <FeatureRequests> around something. `keys`: the
 * publishable keys written in either, without repeats. `shown`: where people get to see it, so not the file with our
 * component. `idle`: our component is there, and nothing uses it. `theirs`: where the project has a FeatureRequests of
 * its own, which is a likely name for one, while ours isn't in use.
 * @typedef {{ own: string[], used: string[], shown: string[], keys: string[], idle: boolean, theirs: string[] }} Wiring
 * @returns {Wiring}
 */
export function findWiring(/** @type {import("./project.js").Project} */ p) {
  /** @type {Wiring} */
  const out = { own: [], used: [], shown: [], keys: [], idle: false, theirs: [] };
  const pages = (p.site?.pages ?? []).filter((x) => x.tagged);
  if (pages.length) return { ...out, own: pages.map((x) => x.rel), shown: pages.map((x) => x.rel), keys: [...new Set(pages.map((x) => x.key).filter(Boolean))] };
  /** @type {string[]} */
  const made = [];
  /** @type {{ rel: string, from: string }[]} */
  const uses = [];
  const queue = [p.cwd];
  let seen = 0;
  for (let i = 0; i < queue.length && seen < 4000; i++) {
    let entries;
    try {
      entries = /** @type {fs.Dirent[]} */ (fs.readdirSync(queue[i], { withFileTypes: true }));
    } catch {
      continue;
    }
    for (const e of entries) {
      const full = path.join(queue[i], e.name);
      if (e.isDirectory()) {
        if (!SKIP.test(e.name)) queue.push(full);
        continue;
      }
      const mark = MARKS.find(([file]) => file.test(e.name));
      if (!mark || !e.isFile() || /\.(test|spec|stories|d)\.\w+$/.test(e.name) || fs.statSync(full).size > 500_000) continue;
      seen++;
      const raw = read(full);
      if (!/YouAsked|FeatureRequests|@youasked\/js|data-app-key/.test(raw)) continue;
      const code = mark[2](raw);
      const rel = path.relative(p.cwd, full).split(path.sep).join("/");
      const own = mark[1].test(code);
      if (own) out.own.push(rel);
      const lazy = LAZY.exec(code)?.[1];
      if (DEFINED.test(code) && !lazy) (own ? made : out.theirs).push(rel);
      else if (/<FeatureRequests[\s/>]/.test(code)) uses.push({ rel, from: lazy ?? FROM.exec(code)?.[1] ?? "" });
      if (own) for (const m of raw.matchAll(/["'](ya_pub_[\w-]+)["']/g)) if (!out.keys.includes(m[1])) out.keys.push(m[1]);
    }
  }
  // One that comes from somewhere we can't follow is ours when nothing else has that name.
  const ours = (/** @type {{ rel: string, from: string }} */ u) => made.some((f) => leadsTo(u, f)) || (made.length > 0 && !out.theirs.length);
  out.used = uses.filter(ours).map((u) => u.rel);
  out.shown = [...out.used, ...out.own.filter((f) => !made.includes(f))];
  if (!made.length) out.theirs.push(...uses.map((u) => u.rel));
  else if (out.shown.length) out.theirs = []; // with ours in use, a page of theirs by the same name changes nothing
  out.idle = made.length > 0 && !out.shown.length;
  return out;
}

/**
 * An app halfway between Next.js's two routers has pages in both folders, and what wraps the one says nothing about the
 * other. The folder whose pages don't have the widget, or "". One in a file of its own could be around either, so then
 * it's "" too.
 */
export function halfWithout(/** @type {import("./project.js").Project} */ p, /** @type {Wiring} */ { shown }) {
  const layouts = p.kind.startsWith("next-") && pagesBeside(p.cwd) ? rootLayouts(p.cwd) : [];
  const dirs = [nextFolder(p.cwd, "app"), nextFolder(p.cwd, "pages")];
  const within = (/** @type {string} */ dir) => shown.filter((f) => f.startsWith(`${dir}/`)).length;
  if (!layouts.length || !shown.length || within(dirs[0]) + within(dirs[1]) < shown.length) return "";
  return dirs.find((dir) => !within(dir)) ?? "";
}

const ANDROID_SHOWS = /\bYouAskedHost\b|\bYouAsked\.open\s*\(|\b(?:AskBar|FeatureCard|RequestButton|AskAbout|AskForIt|FeatureBoard)\s*\(/;

/** What an Android app that starts YouAsked still needs before anybody sees it. */
export function missingInKotlin(/** @type {string} */ cwd) {
  const gradle = [];
  let shows = false;
  const queue = [cwd];
  for (let i = 0; i < queue.length && i < 3000; i++) {
    let entries;
    try {
      entries = fs.readdirSync(queue[i], { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const full = path.join(queue[i], e.name);
      if (e.isDirectory()) !SKIP.test(e.name) && queue.push(full);
      else if (/\.gradle(\.kts)?$|\.versions\.toml$/.test(e.name)) gradle.push(read(full));
      else if (/\.(kt|java)$/.test(e.name)) {
        const code = read(full);
        if (/\byouasked:youasked\b/.test(code)) gradle.push(code); // buildSrc, where some keep their list of libraries
        shows ||= ANDROID_SHOWS.test(quietSwift(code));
      }
    }
  }
  const out = [];
  if (!gradle.some((t) => /youasked/i.test(t))) out.push('The YouAsked library isn\'t in your Gradle files yet. Add maven("https://jitpack.io") to your repositories and implementation("com.github.youasked:youasked:0.1.0") to your app\'s dependencies.');
  if (!shows) out.push("Nothing opens the widget yet. Wrap your UI in YouAskedHost { … } for the round button, or put a RequestButton in your settings.");
  return out;
}

/**
 * The file with this project's keys. Those of a folder that gets handed out are in the home folder, once it has any.
 * `asked` is a key somebody gave us, for a project that has none in its code.
 */
export const envFileOf = (/** @type {import("./project.js").Project} */ p, wiring = findWiring(p), asked = "") => p.envFile || homeEnvFor(wiring.keys[0] ?? asked) || homeEnvOf(p.cwd);
