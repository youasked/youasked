// Writing into someone's project: new files, small edits, and what changed along the way.
import fs from "node:fs";
import path from "node:path";
import { exists, read } from "./project.js";
import { closing, quietCode } from "./quiet.js";
import { bold, ok, say, showDiff, warn } from "./ui.js";

/** @typedef {{ rel: string, status: "created" | "modified" | "unchanged" }[]} Changes */

/** `dry`: say what would happen, send nothing and write nothing (--dry-run). */
export const mode = { dry: false };

/** Writes a file that must not exist yet. If it does, leaves it alone. */
export function writeNew(/** @type {string} */ cwd, /** @type {string} */ rel, /** @type {string} */ content, /** @type {Changes} */ changes) {
  const abs = path.join(cwd, rel);
  if (exists(abs)) {
    const same = read(abs) === content;
    changes.push({ rel, status: "unchanged" });
    (same ? ok : warn)(same ? `${rel} is already set up` : `${rel} already exists, left alone`);
    return same;
  }
  changes.push({ rel, status: "created" });
  if (mode.dry) {
    say(`  Would create ${bold(rel)}`);
    return true;
  }
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content);
  ok(`Created ${bold(rel)}`);
  return true;
}

/** Applies `edit` to a file and shows what changed. Returns false if it declined (nothing written). */
export function editFile(/** @type {string} */ cwd, /** @type {string} */ rel, /** @type {(code: string) => string | null} */ edit, /** @type {Changes} */ changes) {
  const abs = path.join(cwd, rel);
  const before = read(abs);
  if (before.includes("\ufffd")) return false; // Not UTF-8, so writing it back would spoil it.
  const after = edit(before);
  if (after === null) return false;
  if (after === before) {
    changes.push({ rel, status: "unchanged" });
    ok(`${rel} already set up`);
    return true;
  }
  if (!mode.dry) fs.writeFileSync(abs, after);
  changes.push({ rel, status: "modified" });
  if (mode.dry) say(`  Would edit ${bold(rel)}`);
  else ok(`Edited ${bold(rel)}`);
  showDiff(before, after);
  return true;
}

/** Adds an import after the last existing one (or at the top, under a directive), with the quotes and semicolons the file uses. */
export function addImport(/** @type {string} */ code, /** @type {string} */ written) {
  const line = likeThese(code, written);
  if (code.includes(line)) return code;
  const eol = code.includes("\r\n") ? "\r\n" : "\n";
  let end = -1;
  for (const m of quietCode(code, { strings: true }).matchAll(IMPORT)) end = m.index + m[0].length;
  if (end >= 0) return `${code.slice(0, end)}${eol}${line}${code.slice(end)}`;
  const directive = /^\s*(['"])use (?:client|server)\1;?[ \t]*\r?\n/.exec(code);
  const at = directive ? directive[0].length : 0;
  return `${code.slice(0, at)}${line}${eol}${at ? "" : eol}${code.slice(at)}`;
}

/** An import that starts its line, over as many lines as its names take, up to the end of the last one. */
const IMPORT = /^import\b[\w$*{},\s]*?(['"])[^'"\r\n]+\1(?:\s*(?:with|assert)\s*\{[^}]*\})?;?[ \t]*$/gm;

/** An import line in the style of a file's own. */
function likeThese(/** @type {string} */ code, /** @type {string} */ line) {
  const own = code.match(/^import\b[^;]*?['"][^'"\n]+['"];?[ \t]*$/gm) ?? [];
  if (!own.length) return line;
  const quoted = own.every((l) => /'[^'\n]+';?[ \t]*$/.test(l)) ? line.replace(/"/g, "'") : line;
  return own.some((l) => l.includes(";")) ? quoted : quoted.replace(/;$/, "");
}

/**
 * JSX on lines of its own between two parentheses, moved one level into <FeatureRequests>, or null for anything else.
 * `plain` is the same without its comments, because one after the last tag stays outside.
 */
function nest(/** @type {string} */ inner, /** @type {string} */ plain) {
  const pad = /\n([ \t]*)\S/.exec(inner)?.[1];
  const jsx = inner.slice(0, /** @type {RegExpExecArray} */ (/,?\s*$/.exec(plain)).index);
  const end = inner.slice(jsx.length);
  if (pad === undefined || !/^\s*</.test(jsx) || !jsx.endsWith(">")) return null;
  const eol = inner.includes("\r\n") ? "\r\n" : "\n";
  const unit = pad.includes("\t") ? "\t" : "  ";
  const deeper = jsx.replace(/^\s*?\n/, "").split(/\r?\n/).map((l) => (l.trim() ? unit + l : l)).join(eol);
  return `${eol}${pad}<FeatureRequests>${eol}${deeper}${eol}${pad}</FeatureRequests>${end}`;
}

/** Wraps what a React app starts with, the JSX in `createRoot(…).render(…)`, or null unless there's exactly one. */
export function wrapRendered(/** @type {string} */ code) {
  const plain = quietCode(code);
  if (plain.includes("<FeatureRequests")) return code;
  const calls = [...plain.matchAll(/\.render\(\s*(?=<[A-Z>])/g)];
  if (calls.length !== 1) return null;
  const from = plain.indexOf("(", calls[0].index);
  const to = closing(plain, from);
  if (to < 0) return null;
  const inner = code.slice(from + 1, to);
  const wrapped = /^<[^\n]*>$/.test(plain.slice(from + 1, to)) ? `<FeatureRequests>${inner}</FeatureRequests>` : nest(inner, plain.slice(from + 1, to));
  return wrapped === null ? null : code.slice(0, from + 1) + wrapped + code.slice(to);
}

/** What a component itself returns to put on the screen. Functions inside it return for themselves, and null shows nothing. */
function shows(/** @type {string} */ plain, /** @type {number} */ from, /** @type {number} */ to) {
  /** @type {{ at: number, jsx: boolean, paren: boolean }[]} */
  const out = [];
  const next = /\{|\breturn\b/g;
  next.lastIndex = from + 1;
  for (let m = next.exec(plain); m && m.index < to; m = next.exec(plain)) {
    if (m[0] === "{") {
      const inside = /(?:=>|\bfunction\b[^(){}]*\([^()]*\)[^(){}=;]*)\s*$/.test(plain.slice(Math.max(from + 1, m.index - 400), m.index));
      if (inside) next.lastIndex = Math.max(closing(plain, m.index), m.index) + 1;
      continue;
    }
    const what = plain.slice(m.index + 6, to);
    if (/^[ \t]*(?:[;}\r\n]|(?:null|undefined|false)\b)/.test(what)) continue;
    const jsx = /^\s*(\(\s*)?<(?=[A-Z>])/.exec(what);
    out.push({ at: m.index, jsx: Boolean(jsx), paren: Boolean(jsx?.[1]) });
  }
  return out;
}

/**
 * Wraps what a file's default component shows in <FeatureRequests>, or null when that component can't be found. One
 * `return ( … )` is wrapped where it stands. With several, the component moves into a new one that wraps it whole.
 */
export function wrapRoot(/** @type {string} */ code) {
  const plain = quietCode(code);
  if (plain.includes("<FeatureRequests")) return code;
  const inline = /^export default function (\w+)\s*\(/m.exec(plain);
  const apart = inline ? null : /^export default (\w+);?[ \t]*$/m.exec(plain);
  // `export default Sentry.wrap(RootLayout)` stays as it is, so only what RootLayout returns can be wrapped.
  const held = inline || apart ? null : /^export default [\w.]+\((\w+)\);?[ \t]*$/m.exec(plain);
  const name = (inline ?? apart ?? held)?.[1];
  const start = inline ?? (name && new RegExp(`^(?:function ${name}\\s*|const ${name}\\b[^=\\n]*=\\s*(?:function\\s*)?)\\(`, "m").exec(plain));
  if (!name || !start || !/^[A-Z]/.test(name)) return null;
  const args = closing(plain, start.index + start[0].length - 1);
  if (args < 0) return null;
  // `() => <Main />` has no body to look into, and the next brace in the file belongs to something else.
  const open = args + (/^\)\s*(?::[^={}()]*)?(?:=>\s*)?(?=\{)/.exec(plain.slice(args))?.[0].length ?? 0);
  const end = plain[open] === "{" ? closing(plain, open) : -1;
  const shown = end < 0 ? [] : shows(plain, open, end);
  const one = shown.length === 1 && shown[0].jsx ? shown[0] : null;
  if (one?.paren) {
    const from = plain.indexOf("(", one.at);
    const to = closing(plain, from);
    const nested = to < 0 ? null : nest(code.slice(from + 1, to), plain.slice(from + 1, to));
    if (nested !== null) return code.slice(0, from + 1) + nested + code.slice(to);
  }
  const at = one ? code.lastIndexOf("\n", one.at) + 1 : 0;
  const line = one && !one.paren ? /^([ \t]*)return[ \t]+(<.*>);?[ \t]*\r?$/m.exec(code.slice(at)) : null;
  // `return <Nav>` may go on for more lines. When it's all there, the component ends next.
  if (line?.index === 0 && /^[ \t]*return[^\r\n]*(;[ \t]*(\r?\n|$)|\s*\})/.test(plain.slice(at))) {
    const [all, pad, jsx] = line;
    return `${code.slice(0, at)}${pad}return (\n${pad}  <FeatureRequests>\n${pad}    ${jsx}\n${pad}  </FeatureRequests>\n${pad})${all.trimEnd().endsWith(";") ? ";" : ""}${code.slice(at + all.length)}`;
  }
  if (held || /\bWithFeatureRequests\b/.test(plain)) return null;
  const was = /** @type {RegExpExecArray} */ (inline ?? apart);
  const bare = code.slice(0, was.index) + (inline ? code.slice(was.index + "export default ".length) : code.slice(was.index + was[0].length));
  return `${bare.trimEnd()}\n\nexport default function WithFeatureRequests() {\n  return (\n    <FeatureRequests>\n      <${name} />\n    </FeatureRequests>\n  );\n}\n`;
}
