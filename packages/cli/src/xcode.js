// Puts the Swift package into an Xcode project and starts it in the app's @main file, so nobody has to click through
// Xcode. It writes what "Add Package Dependencies…" writes. Anything out of the ordinary is left alone.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { editFile, mode } from "./files.js";
import { exists, read } from "./project.js";
import { closing, quietSwift } from "./quiet.js";
import { bold, dim, ok, say, some } from "./ui.js";

export const PACKAGE_URL = "https://github.com/youasked/youasked";
const FROM = "0.1.0";
const OLDEST = 15; // the iOS the package needs
const APPLICATION = "com.apple.product-type.application";

// ---------------------------------------------------------------- the project file

/** The objects in a project.pbxproj the way Xcode lays it out: one per block, two tabs in. */
const blocks = (/** @type {string} */ text) => [...text.matchAll(/^\t\t(\w{8,32})(?: \/\*.*?\*\/)? = \{\n[\s\S]*?^\t\t\};\n/gm)].map((m) => ({ id: m[1], at: m.index, body: m[0] }));

/** Adds a line to a list in one object. A list that isn't there yet goes in alphabetical order, as Xcode has it. */
function addTo(/** @type {string} */ text, /** @type {string} */ id, /** @type {string} */ list, /** @type {string} */ line) {
  const block = /** @type {{ at: number, body: string }} */ (blocks(text).find((b) => b.id === id));
  const open = `\t\t\t${list} = (\n`;
  const start = block.body.indexOf(open);
  if (start >= 0) {
    const at = block.at + block.body.indexOf("\t\t\t);\n", start);
    return `${text.slice(0, at)}\t\t\t\t${line},\n${text.slice(at)}`;
  }
  const after = [...block.body.matchAll(/^\t\t\t(\w+) = /gm)].find((m) => m[1] !== "isa" && m[1] > list);
  const at = block.at + (after ? after.index : block.body.lastIndexOf("\t\t};"));
  return `${text.slice(0, at)}${open}\t\t\t\t${line},\n\t\t\t);\n${text.slice(at)}`;
}

/** Adds an object to the section for its kind. A section that isn't there yet goes in alphabetical order too. */
function addObject(/** @type {string} */ text, /** @type {string} */ isa, /** @type {string} */ object) {
  const begin = `/* Begin ${isa} section */\n`;
  if (text.includes(begin)) return text.replace(begin, () => begin + object);
  const section = `${begin}${object}/* End ${isa} section */\n`;
  const after = [...text.matchAll(/^\/\* Begin (\w+) section \*\/$/gm)].find((m) => m[1] > isa);
  if (after) return `${text.slice(0, after.index)}${section}\n${text.slice(after.index)}`;
  const at = text.lastIndexOf(" section */\n") + " section */\n".length;
  return `${text.slice(0, at)}\n${section}${text.slice(at)}`;
}

const PLATFORMS = /** @type {Record<string, string>} */ ({ iphoneos: "iPhone", iphonesimulator: "iPhone", macosx: "the Mac", appletvos: "Apple TV", appletvsimulator: "Apple TV", watchos: "Apple Watch", watchsimulator: "Apple Watch", xros: "Vision Pro", xrsimulator: "Vision Pro" });

/**
 * The apps in an Xcode project: what each one runs on, and the oldest iOS it supports. Empty and NaN when that's in an
 * .xcconfig or anywhere else we don't read.
 * @returns {{ id: string, name: string, on: string[], ios: number }[]}
 */
export function appsIn(/** @type {string} */ text) {
  const all = objects(text);
  if (!all) return [];
  const settings = (/** @type {any} */ owner) => (all[owner?.buildConfigurationList]?.buildConfigurations ?? []).map((/** @type {string} */ id) => ({ name: all[id]?.name, ...all[id]?.buildSettings }));
  const shared = settings(Object.values(all).find((o) => o.isa === "PBXProject"));
  return Object.entries(all)
    .filter(([, o]) => o.isa === "PBXNativeTarget" && o.productType === APPLICATION)
    .map(([id, o]) => {
      const each = settings(o).map((/** @type {any} */ own) => ({ ...shared.find((/** @type {any} */ s) => s.name === own.name), ...own }));
      const sdks = each.map((/** @type {any} */ s) => String(s.SUPPORTED_PLATFORMS ?? s.SDKROOT ?? "").split(/[\s,]+/).map((sdk) => PLATFORMS[sdk]));
      const on = sdks.flat().every(Boolean) ? [...new Set(/** @type {string[]} */ (sdks.flat()))] : [];
      return { id, name: String(o.name ?? ""), on, ios: Math.min(...each.map((/** @type {any} */ s) => parseFloat(s.IPHONEOS_DEPLOYMENT_TARGET))) };
    });
}

/** The package only builds for iPhone and iPad. */
const fits = (/** @type {{ on: string[], ios: number }} */ app) => app.on.join() === "iPhone" && app.ios >= OLDEST;

/** The one iPhone app in a project, or null when there are more, or none that the package fits. */
function phoneApp(/** @type {string} */ text) {
  const phone = appsIn(text).filter((a) => !a.on.length || a.on.includes("iPhone"));
  return phone.length === 1 && fits(phone[0]) ? phone[0] : null;
}

/**
 * Which targets compile a file, by id. A file can be in a list of its own for each target, or in a folder that a target
 * takes as a whole. With the folder come exceptions: files that stay out, or for any other target, files that go in.
 * @returns {(rel: string) => string[]}
 */
export function targetsOf(/** @type {string} */ text) {
  const all = objects(text) ?? {};
  const root = Object.values(all).find((o) => o.isa === "PBXProject");
  const base = root?.projectDirPath || ".";
  /** Where each file and folder is, going by the groups it sits in. Macs don't tell A from a in a name. @type {Map<string, string>} */
  const at = new Map();
  const same = (/** @type {string} */ name) => name.normalize().toLowerCase();
  const walk = (/** @type {string} */ id, /** @type {string} */ dir) => {
    const o = all[id];
    if (!o || at.has(id) || !["<group>", "SOURCE_ROOT", undefined].includes(o.sourceTree)) return;
    const here = path.join(o.sourceTree === "SOURCE_ROOT" ? base : dir, o.path ?? "");
    at.set(id, same(here));
    for (const child of o.children ?? []) walk(child, here);
  };
  if (root) walk(root.mainGroup, base);
  const targets = Object.entries(all).filter(([, o]) => o.isa === "PBXNativeTarget");
  const listed = targets.map(([id, o]) => {
    const files = (o.buildPhases ?? []).filter((/** @type {string} */ b) => all[b]?.isa === "PBXSourcesBuildPhase").flatMap((/** @type {string} */ b) => all[b].files ?? []);
    return { id, folders: o.fileSystemSynchronizedGroups ?? [], files: new Set(files.map((/** @type {string} */ f) => at.get(all[f]?.fileRef))) };
  });
  const folders = Object.entries(all).filter(([id, o]) => o.isa === "PBXFileSystemSynchronizedRootGroup" && at.has(id));
  return (rel) => {
    const file = same(rel);
    return listed
      .filter((t) => {
        if (t.files.has(file)) return true;
        return folders.some(([id, o]) => {
          const dir = `${at.get(id)}/`;
          if (!file.startsWith(dir)) return false;
          const named = (o.exceptions ?? []).filter((/** @type {string} */ e) => all[e]?.target === t.id).flatMap((/** @type {string} */ e) => all[e].membershipExceptions ?? []).map(same);
          const inside = file.slice(dir.length);
          return t.folders.includes(id) !== named.some((/** @type {string} */ n) => inside === n || inside.startsWith(`${n}/`));
        });
      })
      .map((t) => t.id);
  };
}

/**
 * The project with our package added to its iPhone app, or null unless there's exactly one, the package fits it, and the
 * file is laid out as Xcode does it.
 * @returns {{ text: string, target: string } | null}
 */
export function addPackage(/** @type {string} */ text) {
  const all = blocks(text);
  const one = (/** @type {typeof all} */ found) => (found.length === 1 ? found[0] : null);
  const phone = phoneApp(text);
  const app = phone && one(all.filter((b) => b.id === phone.id));
  const project = one(all.filter((b) => b.body.includes("\t\t\tisa = PBXProject;\n")));
  const linked = app && one(all.filter((b) => b.body.includes("\t\t\tisa = PBXFrameworksBuildPhase;\n") && app.body.includes(`\t\t\t\t${b.id} `)));
  if (!app || !project || !linked || !linked.body.includes("\t\t\tfiles = (\n")) return null;
  const target = /^\t\t\tname = "?(.*?)"?;$/m.exec(app.body)?.[1] ?? "";
  if (/isa = XCSwiftPackageProductDependency;[^}]*productName = YouAsked;/.test(text)) return { text, target };

  const id = (/** @type {string} */ what) => {
    for (let n = 0; ; n++) {
      const made = createHash("sha1").update(`youasked ${what} ${n}`).digest("hex").slice(0, 24).toUpperCase();
      if (!text.includes(made)) return made;
    }
  };
  const [file, ref, product] = [id("file"), id("package"), id("product")];
  const refName = '/* XCRemoteSwiftPackageReference "youasked" */';
  let out = addTo(text, linked.id, "files", `${file} /* YouAsked in Frameworks */`);
  out = addTo(out, app.id, "packageProductDependencies", `${product} /* YouAsked */`);
  out = addTo(out, project.id, "packageReferences", `${ref} ${refName}`);
  out = addObject(out, "PBXBuildFile", `\t\t${file} /* YouAsked in Frameworks */ = {isa = PBXBuildFile; productRef = ${product} /* YouAsked */; };\n`);
  out = addObject(
    out,
    "XCRemoteSwiftPackageReference",
    `\t\t${ref} ${refName} = {\n\t\t\tisa = XCRemoteSwiftPackageReference;\n\t\t\trepositoryURL = "${PACKAGE_URL}";\n\t\t\trequirement = {\n\t\t\t\tkind = upToNextMajorVersion;\n\t\t\t\tminimumVersion = ${FROM};\n\t\t\t};\n\t\t};\n`,
  );
  out = addObject(out, "XCSwiftPackageProductDependency", `\t\t${product} /* YouAsked */ = {\n\t\t\tisa = XCSwiftPackageProductDependency;\n\t\t\tpackage = ${ref} ${refName};\n\t\t\tproductName = YouAsked;\n\t\t};\n`);

  // Read it back with Apple's own reader: every old object is still there, and the new ones hang together.
  const [was, now] = [objects(text), objects(out)];
  const whole = was && now && Object.keys(was).every((k) => now[k]) && Object.keys(now).length === Object.keys(was).length + 3;
  const wired = whole && now[linked.id].files.includes(file) && now[file].productRef === product && now[app.id].packageProductDependencies.includes(product) && now[product].package === ref && now[project.id].packageReferences.includes(ref);
  return wired ? { text: out, target } : null;
}

/** @type {Map<string, Record<string, any> | null>} */
const known = new Map();

/** @returns {Record<string, any> | null} null when this isn't a Mac, or the file doesn't read as a project. */
function objects(/** @type {string} */ text) {
  // Twice, because on a very busy Mac it once never answered.
  for (let tries = 0; tries < 2 && !known.has(text); tries++) {
    const r = spawnSync("plutil", ["-convert", "json", "-o", "-", "-"], { input: text, encoding: "utf8", maxBuffer: 256e6, timeout: 5000 });
    if (r.signal) continue;
    try {
      known.set(text, JSON.parse(r.stdout).objects);
    } catch {
      known.set(text, null);
    }
  }
  return known.get(text) ?? null;
}

// ---------------------------------------------------------------- the app's code

const SKIP = /^(Pods|Carthage|DerivedData|build|node_modules|vendor|fastlane|\..*)$|(Tests|\.xcodeproj|\.xcworkspace|\.xcassets|\.lproj)$/;

/** Every Swift file in the folder, without other people's code and tests. */
export function swiftFiles(/** @type {string} */ cwd) {
  /** @type {{ rel: string, code: string }[]} */
  const found = [];
  const queue = [""];
  for (let i = 0; i < queue.length && found.length < 3000; i++) {
    /** @type {fs.Dirent[]} */
    let entries = [];
    try {
      entries = fs.readdirSync(path.join(cwd, queue[i]), { withFileTypes: true });
    } catch {
      // Not ours to read.
    }
    for (const e of entries) {
      const rel = path.join(queue[i], e.name);
      if (e.isDirectory() ? !SKIP.test(e.name) : false) queue.push(rel);
      else if (e.isFile() && e.name.endsWith(".swift")) found.push({ rel, code: read(path.join(cwd, rel)) });
    }
  }
  return found;
}

const APP = /@main\s+(?:(?:public|internal|private|final|@\w+(?:\([^)]*\))?)\s+)*struct\s+(\w+)\s*:[^{]*\bApp\b[^{]*\{/;

/** The file the app starts in: SwiftUI's @main App. Null when there's none, or more than one. */
export function appFile(/** @type {{ rel: string, code: string }[]} */ files) {
  const found = files.filter((f) => APP.test(quietSwift(f.code)));
  return found.length === 1 ? found[0] : null;
}

/**
 * Starts the widget in the app's own file: the import, the set-up in init() and the modifier on the first screen.
 * Null unless that file shows one screen in one window, and has one plain init() or none.
 */
export function startApp(/** @type {string} */ code, /** @type {{ setup: string[], modifier: string }} */ { setup, modifier }) {
  const plain = quietSwift(code);
  if (/\bYouAsked\b/.test(plain)) return code;
  const app = APP.exec(plain);
  const windows = [...plain.matchAll(/\bWindowGroup\s*(?:\([^)]*\)\s*)?\{/g)];
  const imports = /^import SwiftUI[ \t]*(\r?\n)/m.exec(plain);
  const bodyAt = /^([ \t]+)(?:@\w+[ \t]+)*(?:public[ \t]+)?var[ \t]+body[ \t]*:[ \t]*some[ \t]+Scene[ \t]*\{/m.exec(plain);
  if (!app || windows.length !== 1 || !imports || imports.index > app.index || !bodyAt || bodyAt.index < app.index) return null;
  const eol = imports[1];
  const unit = bodyAt[1];

  // The one view in the window. Lines level with its first one may only carry it on: closers and modifiers.
  const open = windows[0].index + windows[0][0].length;
  const close = closing(plain, open - 1);
  if (close < 0) return null;
  const inner = plain.slice(open, close);
  const lines = inner.split("\n").map((l) => l.trimEnd()).filter(Boolean);
  if (!lines.length) return null;
  const indent = (/** @type {string} */ l) => /** @type {RegExpExecArray} */ (/^\s*/.exec(l))[0];
  const first = lines[0];
  const carriesOn = lines.slice(1).every((l) => indent(l).length > indent(first).length || /^\s*[})\].]/.test(l));
  if (/^\s*(?:if|switch|let|var|for|#|return)\b|^\s*#/.test(first) || !/^\s*[A-Z]/.test(first) || !carriesOn) return null;
  const shown = { at: open + inner.trimEnd().length, text: inner.includes("\n") ? `${eol}${lines.length === 1 ? indent(first) + unit : indent(lines[lines.length - 1])}${modifier}` : modifier };

  const started = inInit(code, plain, { app, unit, eol, before: bodyAt.index, setup });
  if (!started) return null;
  const importAt = imports.index + imports[0].length;
  /** @type {{ at: number, text: string, drop?: number }[]} */
  const edits = [shown, started, { at: importAt, text: `import YouAsked${eol}` }];
  // From the end of the file to its start, so that every place still is where it was.
  return edits.sort((a, b) => b.at - a.at).reduce((out, e) => out.slice(0, e.at) + e.text + out.slice(e.at + (e.drop ?? 0)), code);
}

/**
 * The set-up at the start of the app's init(), or in a new one above its body.
 * @returns {{ at: number, drop: number, text: string } | null} null when there's an init that isn't a plain one, or more than one
 */
function inInit(/** @type {string} */ code, /** @type {string} */ plain, /** @type {{ app: RegExpExecArray, unit: string, eol: string, before: number, setup: string[] }} */ { app, unit, eol, before, setup }) {
  const run = setup.map((s) => `${unit}${unit}${s}`).join(eol);
  const from = app.index + app[0].length - 1;
  const to = closing(plain, from);
  const depth = (/** @type {number} */ at) => plain.slice(from, at).split("{").length - plain.slice(from, at).split("}").length;
  const inits = to < 0 ? [] : [...plain.slice(0, to).matchAll(/(?<![.\w])init\b\s*[?!]?\s*[(<]/g)].filter((m) => m.index > from && depth(m.index) === 1);
  const more = [...plain.matchAll(new RegExp(`\\bextension\\s+${app[1]}\\b[^{]*\\{`, "g"))].some((m) => /(?<![.\w])init\b\s*[?!]?\s*[(<]/.test(plain.slice(m.index, closing(plain, m.index + m[0].length - 1))));
  if (to < 0 || inits.length > 1 || more) return null;
  if (!inits.length) {
    const lead = code.slice(0, before).split("\n");
    while (lead.length > 1 && /^[ \t]*(?:\/\/|@\w+\s*$)/.test(lead[lead.length - 2])) lead.splice(-2, 1);
    return { at: lead.join("\n").length, drop: 0, text: `${unit}init() {${eol}${run}${eol}${unit}}${eol}${eol}` };
  }
  const own = /^init\(\)[ \t]*\{/.exec(plain.slice(inits[0].index));
  if (!own) return null;
  const at = inits[0].index + own[0].length;
  const line = /^[^\r\n]*/.exec(plain.slice(at))?.[0] ?? "";
  if (!line.trim()) return { at: at + line.length, drop: 0, text: `${eol}${run}` }; // after a comment on that line, if any
  // `init() { start() }` on one line gets lines of its own, because two statements can't share one.
  const end = closing(plain, at - 1);
  const rest = end - at <= line.length ? code.slice(at, end).trim() : "";
  if (end - at > line.length) return { at, drop: line.length - line.trimStart().length, text: `${eol}${run}${eol}${unit}${unit}` };
  return { at, drop: end - at, text: `${eol}${run}${eol}${rest ? `${unit}${unit}${rest}${eol}` : ""}${unit}` };
}

/** Does the iPhone app start from an app delegate instead of a SwiftUI App? A watch app next to it says nothing about that. */
export function isUIKit(/** @type {string} */ cwd) {
  const files = phoneCode(cwd)?.own ?? swiftFiles(cwd);
  return files.some((f) => /\bUIApplicationDelegate\b/.test(quietSwift(f.code))) && !files.some((f) => /:\s*App\s*\{/.test(quietSwift(f.code)));
}

// ---------------------------------------------------------------- both, for `init`

/** What an iPhone app's project file is made from, when it's made by a tool: a change in it would be gone the next time. */
const madeBy = (/** @type {string} */ cwd) => (["project.yml", "project.yaml"].some((f) => exists(path.join(cwd, f))) ? "XcodeGen" : exists(path.join(cwd, "Project.swift")) ? "Tuist" : "");

/** The apps in the one Xcode project in this folder. */
export function xcodeApps(/** @type {string} */ cwd) {
  const file = projectFile(cwd);
  return file ? appsIn(read(path.join(cwd, file))) : [];
}

/** @returns {string} the project file, or nothing when there's none, or more than one */
function projectFile(/** @type {string} */ cwd) {
  const [name, ...others] = fs.readdirSync(cwd).filter((n) => n.endsWith(".xcodeproj"));
  return name && !others.length && exists(path.join(cwd, name, "project.pbxproj")) ? `${name}/project.pbxproj` : "";
}

/** What the iPhone app in this folder runs on as well. */
export const alsoOn = (/** @type {string} */ cwd) => [...new Set(xcodeApps(cwd).filter((a) => a.on.includes("iPhone")).flatMap((a) => a.on))].filter((on) => on !== "iPhone");

/** How to add the package by hand. */
export function packageSteps(/** @type {string} */ cwd) {
  const by = madeBy(cwd);
  if (by === "XcodeGen") return `XcodeGen makes your Xcode project, so add the package to its project.yml and run it again:\n\npackages:\n  YouAsked:\n    url: ${PACKAGE_URL}\n    from: ${FROM}\n\n# and in your app's target:\ndependencies:\n  - package: YouAsked`;
  if (by === "Tuist") return `Tuist makes your Xcode project, so add the package there: ${PACKAGE_URL}, from ${FROM}, with YouAsked among your app target's dependencies.`;
  const old = xcodeApps(cwd).find((a) => a.on.includes("iPhone") && a.ios < OLDEST);
  const more = alsoOn(cwd);
  return [
    `In Xcode, choose File > Add Package Dependencies…, paste ${PACKAGE_URL} and add the YouAsked library to your app.`,
    old && ` It needs iOS ${OLDEST}, and ${old.name} still supports iOS ${old.ios}: change that first, in its General tab under Minimum Deployments.`,
    more.length && ` It's for iPhone and iPad only, and your app runs on ${more.join(" and ")} too: under General > Frameworks, Libraries, and Embedded Content, set the filter next to YouAsked to iOS.`,
  ].filter(Boolean).join("");
}

/** Adds the package to the one Xcode project in this folder. @returns {boolean} whether it's in there now */
export function addToXcode(/** @type {string} */ cwd, /** @type {import("./files.js").Changes} */ changes) {
  const rel = projectFile(cwd);
  if (!rel || madeBy(cwd)) return false;
  const name = path.dirname(rel);
  // React Native and Flutter fill their ios folder themselves.
  if (exists(path.join(cwd, "Podfile")) && /react_native|flutter/i.test(read(path.join(cwd, "Podfile")))) return false;
  const before = read(path.join(cwd, rel));
  const added = before.includes("\ufffd") ? null : addPackage(before);
  if (!added) return false;
  if (added.text === before) {
    changes.push({ rel, status: "unchanged" });
    ok(`The YouAsked package is already in ${name}`);
    return true;
  }
  if (!mode.dry) fs.writeFileSync(path.join(cwd, rel), added.text);
  changes.push({ rel, status: "modified" });
  if (mode.dry) say(`  Would add the YouAsked package to ${bold(added.target)} in ${name}`);
  else ok(`Added the YouAsked package to ${bold(added.target)} in ${name}`);
  say(`  ${dim(`It's what Xcode's own Add Package Dependencies writes. ${mode.dry ? "Xcode would fetch" : "Xcode fetches"} it with your next build.`)}`);
  return true;
}

/**
 * The Swift code of the one iPhone app in this folder: `own` are the files it compiles, each with the other targets that
 * compile it too, and `packed` those of packages in this folder, which no target lists. Null when that can't be told.
 */
function phoneCode(/** @type {string} */ cwd) {
  const project = projectFile(cwd);
  const text = project && read(path.join(cwd, project));
  const phone = text ? phoneApp(text) : null;
  if (!phone) return null;
  const targets = targetsOf(text);
  const all = objects(text) ?? {};
  const files = swiftFiles(cwd).map((f) => ({ ...f, targets: targets(f.rel) }));
  const own = files.filter((f) => f.targets.includes(phone.id)).map((f) => ({ rel: f.rel, code: f.code, others: f.targets.filter((id) => id !== phone.id).map((id) => ({ name: String(all[id].name ?? ""), app: all[id].productType === APPLICATION })) }));
  const packages = files.filter((f) => path.basename(f.rel) === "Package.swift").map((f) => path.dirname(f.rel) + path.sep);
  return own.length ? { own, packed: files.filter((f) => !f.targets.length && packages.some((dir) => f.rel.startsWith(dir))) } : null;
}

/** The app's own file when other targets compile it too: their names, and whether each is an app, for another device then. */
export function sharedStart(/** @type {string} */ cwd) {
  const files = phoneCode(cwd)?.own ?? [];
  const app = appFile(files);
  const others = files.find((f) => f.rel === app?.rel)?.others ?? [];
  return app && others.length ? { rel: app.rel, names: others.map((o) => o.name), apps: others.every((o) => o.app) } : null;
}

/**
 * Starts the widget in the app's own file. One that a Mac app or an extension compiles too is left alone, because the
 * package is only there for the iPhone app.
 * @returns {boolean} whether it starts there now
 */
export function startInApp(/** @type {string} */ cwd, /** @type {string} */ configure, /** @type {import("./files.js").Changes} */ changes) {
  const { own, packed } = phoneCode(cwd) ?? { own: [], packed: [] };
  const app = appFile(own);
  if (!app || own.find((f) => f.rel === app.rel)?.others.length) return false;
  const setup = [configure];
  if (ownAccent(cwd, path.dirname(app.rel))) setup.push('YouAsked.appearance = Appearance(accent: Color("AccentColor"))');
  // The tabs at the bottom would sit under the button, unless they're the pages of a carousel.
  const tabs = [...own, ...packed].some(({ code }) => /\bTabView\b/.test(quietSwift(code)) && !/\bPageTabViewStyle\b|\.tabViewStyle\(\s*\.page/.test(code));
  return editFile(cwd, app.rel, (code) => startApp(code, { setup, modifier: tabs ? ".youAsked(offset: 60)" : ".youAsked()" }), changes);
}

/** Has somebody given the app its own accent colour? In a new project that colour is there, and empty. A widget has its own, so the app's folder goes first. */
function ownAccent(/** @type {string} */ cwd, /** @type {string} */ near) {
  const queue = [near, ""];
  for (let i = 0; i < queue.length && i < 1500; i++) {
    let entries;
    try {
      entries = fs.readdirSync(path.join(cwd, queue[i]), { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const rel = path.join(queue[i], e.name);
      if (!e.isDirectory()) continue;
      if (e.name === "AccentColor.colorset") return /"components"/.test(textOf(path.join(cwd, rel, "Contents.json")));
      if (!SKIP.test(e.name) || e.name.endsWith(".xcassets")) queue.push(rel);
    }
  }
  return false;
}

const textOf = (/** @type {string} */ file) => (exists(file) ? read(file) : "");

// ---------------------------------------------------------------- for `doctor`

const SHOWS = /\.youAsked\s*\(|\bYouAskedHostView\b|\bYA(?:AskBar|FeatureCard|RequestButton|AskAbout|AskForIt|FeatureBoard)\b|\bYouAsked\.open\s*\(/;

const IMPORT = /^[ \t]*(?:@\w+(?:\([^)]*\))?[ \t]+|(?:public|package|internal|fileprivate|private)[ \t]+)*import[ \t]+YouAsked\b/m;

/** The lines of a Swift file that are compiled everywhere, so none between #if and #endif. */
function outsideIf(/** @type {string} */ code) {
  let depth = 0;
  return code.split("\n").filter((line) => {
    if (/^\s*#if\b/.test(line)) depth++;
    const outside = !depth;
    if (/^\s*#endif\b/.test(line)) depth--;
    return outside;
  }).join("\n");
}

/** What an iPhone app that starts YouAsked still needs before anybody sees it. The key in the code says nothing about that. */
export function missingInSwift(/** @type {string} */ cwd) {
  const files = swiftFiles(cwd).map((f) => ({ rel: f.rel, code: quietSwift(f.code), raw: f.code }));
  const out = [];
  const names = fs.readdirSync(cwd).filter((n) => n.endsWith(".xcodeproj"));
  const projects = names.map((n) => textOf(path.join(cwd, n, "project.pbxproj")));
  const listed = [...files.filter((f) => /(^|\/)(Package|Project|Dependencies)\.swift$/.test(f.rel)).map((f) => f.raw), ...["project.yml", "project.yaml"].map((f) => textOf(path.join(cwd, f)))];
  if (!listed.some((t) => /youasked/i.test(t)) && projects.some(Boolean)) {
    const all = projects.flatMap((t) => Object.values(objects(t) ?? {}));
    const added = projects.some((t) => /productName = "?YouAsked"?;/.test(t));
    const ids = Object.assign({}, ...projects.map((t) => objects(t) ?? {}));
    const linked = all.some((o) => (o.packageProductDependencies ?? []).some((/** @type {string} */ id) => ids[id]?.productName === "YouAsked"));
    if (!added) out.push(`The YouAsked package isn't in ${names[0]} yet. ${packageSteps(cwd).split("\n")[0]}`);
    else if (all.length && !linked) out.push(`The YouAsked package is in ${names[0]}, but none of its targets has it. In Xcode, add YouAsked to your app under General > Frameworks, Libraries, and Embedded Content.`);
  }
  // A file that a Mac app or an extension compiles as well, with nothing around the import that keeps it out of there.
  for (const text of projects) {
    const all = objects(text) ?? {};
    const has = (/** @type {string} */ id) => (all[id].packageProductDependencies ?? []).some((/** @type {string} */ dep) => all[dep]?.productName === "YouAsked");
    if (!Object.keys(all).some(has)) continue;
    const targets = targetsOf(text);
    for (const f of files.filter((x) => IMPORT.test(outsideIf(x.code)))) {
      const lacking = targets(f.rel).filter((id) => !has(id) && !/-test/.test(all[id].productType ?? "")).map((id) => all[id].name);
      if (lacking.length) out.push(`${f.rel} is part of ${some(lacking, 3)} too, which ${lacking.length > 1 ? "don't" : "doesn't"} have the package, so that won't build. If it's for another device, put what's about YouAsked between #if os(iOS) and #endif. If not, use a condition of your own.`);
    }
  }
  const without = files.find((f) => /\bYouAsked\.\w/.test(f.code) && !IMPORT.test(f.code));
  if (without && !files.some((f) => /@_exported[ \t]+import[ \t]+YouAsked\b/.test(f.code))) out.push(`${without.rel} uses YouAsked without import YouAsked at its top, so it won't build.`);
  if (!files.some((f) => SHOWS.test(f.code))) out.push("Nothing opens the widget yet. Add .youAsked() to your first screen for the round button, or YARequestButton(.row) to your settings.");
  return out;
}
