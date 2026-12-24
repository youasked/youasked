// Where the widget already is in a project: for doctor, and so that running init again adds nothing twice.
import fs from "node:fs";
import path from "node:path";
import { read } from "./project.js";
import { quietCode, quietNotes, quietSwift } from "./quiet.js";

const js = (/** @type {string} */ code) => quietCode(code, { strings: true });

/** What the widget looks like in each kind of file, and how to read one without its comments. @type {[RegExp, RegExp, (code: string) => string][]} */
const MARKS = [
  [/\.(tsx|jsx|js|ts|mjs|mts)$/, /<YouAsked[\s>]|["']@youasked\/js["']/, js],
  [/\.(vue|svelte|astro)$/, /["'/]@youasked\/js\b|\bdata-app-key\s*=/, quietNotes],
  [/\.swift$/, /\bYouAsked\.configure\(/, quietSwift],
  [/\.(kt|java)$/, /\bYouAsked\.configure\(/, quietSwift],
];
const SKIP = /^(node_modules|dist|build|out|Pods|DerivedData|vendor|tests?|__tests__|e2e|cypress|\..*)$/;

/**
 * `own`: the files that show the widget. `used`: those that put our <FeatureRequests> around something. `keys`: the
 * publishable keys written in either, without repeats. `idle`: our component is there, and nothing uses it.
 * @typedef {{ own: string[], used: string[], keys: string[], idle: boolean }} Wiring
 * @returns {Wiring}
 */
export function findWiring(/** @type {import("./project.js").Project} */ p) {
  /** @type {Wiring} */
  const out = { own: [], used: [], keys: [], idle: false };
  const pages = (p.site?.pages ?? []).filter((x) => x.tagged);
  if (pages.length) return { ...out, own: pages.map((x) => x.rel), keys: [...new Set(pages.map((x) => x.key).filter(Boolean))] };
  const made = [];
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
      if (own && /export function FeatureRequests\b/.test(code)) made.push(rel);
      else if (/<FeatureRequests[\s>]/.test(code)) out.used.push(rel);
      if (own) for (const m of raw.matchAll(/["'](ya_pub_[\w-]+)["']/g)) if (!out.keys.includes(m[1])) out.keys.push(m[1]);
    }
  }
  out.idle = made.length > 0 && made.length === out.own.length && !out.used.length;
  return out;
}
