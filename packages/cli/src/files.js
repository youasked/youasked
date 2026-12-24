// Writing into someone's project: new files, small edits, and what changed along the way.
import fs from "node:fs";
import path from "node:path";
import { exists, read } from "./project.js";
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
  const re = /^import\s[^;]*?['"][^'"]+['"];?[ \t]*$/gm;
  let end = -1;
  for (const m of code.matchAll(re)) end = m.index + m[0].length;
  if (end >= 0) return `${code.slice(0, end)}\n${line}${code.slice(end)}`;
  const directive = /^\s*(['"])use (?:client|server)\1;?[ \t]*\n/.exec(code);
  const at = directive ? directive[0].length : 0;
  return `${code.slice(0, at)}${line}\n${at ? "" : "\n"}${code.slice(at)}`;
}

/** An import line in the style of a file's own. */
function likeThese(/** @type {string} */ code, /** @type {string} */ line) {
  const own = code.match(/^import\b[^;]*?['"][^'"\n]+['"];?[ \t]*$/gm) ?? [];
  if (!own.length) return line;
  const quoted = own.every((l) => /'[^'\n]+';?[ \t]*$/.test(l)) ? line.replace(/"/g, "'") : line;
  return own.some((l) => l.includes(";")) ? quoted : quoted.replace(/;$/, "");
}

/** Where the brace, bracket or parenthesis at `from` is closed, or -1. */
function closing(/** @type {string} */ code, /** @type {number} */ from) {
  for (let i = from, depth = 0; i < code.length; i++) {
    if ("({[".includes(code[i])) depth++;
    else if (")}]".includes(code[i]) && --depth === 0) return i;
  }
  return -1;
}

/** JSX on lines of its own between two parentheses, moved one level into <FeatureRequests>, or null for anything else. */
function nest(/** @type {string} */ inner) {
  const pad = /\n([ \t]*)\S/.exec(inner)?.[1];
  const end = /** @type {RegExpExecArray} */ (/,?\s*$/.exec(inner))[0];
  const jsx = inner.slice(0, inner.length - end.length);
  if (pad === undefined || !/^\s*</.test(jsx) || !jsx.endsWith(">")) return null;
  const eol = inner.includes("\r\n") ? "\r\n" : "\n";
  const unit = pad.includes("\t") ? "\t" : "  ";
  const deeper = jsx.replace(/^\s*?\n/, "").split(/\r?\n/).map((l) => (l.trim() ? unit + l : l)).join(eol);
  return `${eol}${pad}<FeatureRequests>${eol}${deeper}${eol}${pad}</FeatureRequests>${end}`;
}

/** Wraps what a React app starts with, the JSX in `createRoot(…).render(…)`, or null unless there's exactly one. */
export function wrapRendered(/** @type {string} */ code) {
  if (code.includes("<FeatureRequests")) return code;
  const calls = [...code.matchAll(/\.render\(\s*(?=<[A-Z>])/g)];
  if (calls.length !== 1) return null;
  const from = code.indexOf("(", calls[0].index);
  const to = closing(code, from);
  if (to < 0) return null;
  const inner = code.slice(from + 1, to);
  const wrapped = /^<[^\n]*>$/.test(inner) ? `<FeatureRequests>${inner}</FeatureRequests>` : nest(inner);
  return wrapped === null ? null : code.slice(0, from + 1) + wrapped + code.slice(to);
}

/**
 * Wraps what a file's default component shows in <FeatureRequests>, or null when that component can't be found. One
 * `return ( … )` is wrapped where it stands. With several, the component moves into a new one that wraps it whole.
 */
export function wrapRoot(/** @type {string} */ code) {
  if (code.includes("<FeatureRequests")) return code;
  const inline = /^export default function (\w+)\s*\(/m.exec(code);
  const apart = inline ? null : /^export default (\w+);?[ \t]*$/m.exec(code);
  // `export default Sentry.wrap(RootLayout)` stays as it is, so only what RootLayout returns can be wrapped.
  const held = inline || apart ? null : /^export default [\w.]+\((\w+)\);?[ \t]*$/m.exec(code);
  const name = (inline ?? apart ?? held)?.[1];
  const start = inline ?? (name && new RegExp(`^(?:function ${name}\\s*|const ${name}\\b[^=\\n]*=\\s*(?:function\\s*)?)\\(`, "m").exec(code));
  if (!name || !start || !/^[A-Z]/.test(name)) return null;
  const args = closing(code, start.index + start[0].length - 1);
  const open = code.indexOf("{", args);
  const end = args < 0 || open < 0 ? -1 : closing(code, open);
  if (end < 0) return null;
  const shown = [...code.slice(open, end).matchAll(/\breturn\s*(\(\s*)?<(?=[A-Z>])/g)];
  const one = shown.length === 1 && shown[0][1] ? open + shown[0].index : -1;
  if (one >= 0) {
    const from = code.indexOf("(", one);
    const to = closing(code, from);
    const nested = to < 0 ? null : nest(code.slice(from + 1, to));
    if (nested !== null) return code.slice(0, from + 1) + nested + code.slice(to);
  }
  const line = shown.length === 1 && !shown[0][1] ? /^([ \t]*)return[ \t]+(<.*>);?[ \t]*$/m.exec(code.slice(code.lastIndexOf("\n", open + shown[0].index) + 1)) : null;
  if (line?.index === 0) {
    const [all, pad, jsx] = line;
    const at = code.lastIndexOf("\n", open + shown[0].index) + 1;
    return `${code.slice(0, at)}${pad}return (\n${pad}  <FeatureRequests>\n${pad}    ${jsx}\n${pad}  </FeatureRequests>\n${pad})${all.trimEnd().endsWith(";") ? ";" : ""}${code.slice(at + all.length)}`;
  }
  if (held || /\bWithFeatureRequests\b/.test(code)) return null;
  const bare = inline ? code.replace(inline[0], inline[0].replace("export default ", "")) : code.replace(/** @type {RegExpExecArray} */ (apart)[0], "").trimEnd();
  return `${bare.trimEnd()}\n\nexport default function WithFeatureRequests() {\n  return (\n    <FeatureRequests>\n      <${name} />\n    </FeatureRequests>\n  );\n}\n`;
}
