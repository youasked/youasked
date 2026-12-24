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

/** Adds an import after the last existing one (or at the top, under a directive). */
export function addImport(/** @type {string} */ code, /** @type {string} */ line) {
  if (code.includes(line)) return code;
  const re = /^import\s[^;]*?['"][^'"]+['"];?[ \t]*$/gm;
  let end = -1;
  for (const m of code.matchAll(re)) end = m.index + m[0].length;
  if (end >= 0) return `${code.slice(0, end)}\n${line}${code.slice(end)}`;
  const directive = /^\s*(['"])use (?:client|server)\1;?[ \t]*\n/.exec(code);
  const at = directive ? directive[0].length : 0;
  return `${code.slice(0, at)}${line}\n${at ? "" : "\n"}${code.slice(at)}`;
}
