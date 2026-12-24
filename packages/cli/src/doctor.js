// `youasked doctor` and `youasked open`.
import fs from "node:fs";
import path from "node:path";
import { DEFAULT_API, checkMode, checkSecretKey, roundTrip } from "./api.js";
import { detect, exists, hasDependency, inGit, read, readEnv, savedClaimLink, shown, unrecognised } from "./project.js";
import { bad, bold, cyan, dim, ok, say, warn } from "./ui.js";
import { findPolicy } from "./wire.js";

/** Env values from the project's env files, then the real environment. A site carries its publishable key in its pages. */
function loadKeys(/** @type {import("./project.js").Project} */ p, /** @type {string} */ written) {
  const files = [".env.local", ".env", ".env.development.local", ".env.development", ...(p.envFile ? [p.envFile] : [])].map((f) => ({ f, env: readEnv(path.resolve(p.cwd, f)) }));
  const get = (/** @type {string} */ name) => process.env[name] || files.map((x) => x.env[name]).find(Boolean) || (name === p.keyVar ? written : "");
  return { get, leaked: files.find((x) => x.env[p.secretVar] && inGit(p.cwd, x.f))?.f ?? "" };
}

export async function doctor({ flags, cwd }) {
  const api = String(flags.api || process.env.YOUASKED_API_URL || DEFAULT_API).replace(/\/$/, "");
  const p = detect(cwd) ?? ([".env", ".env.local"].some((f) => exists(path.join(cwd, f))) ? unrecognised(cwd) : null);
  say(`\n${bold("YouAsked doctor")}`);
  if (!p) {
    bad("Nothing here that I recognise. Run this in the root of your project.");
    process.exitCode = 1;
    return;
  }
  let failures = 0;
  let sendable = false;
  const fail = (/** @type {string} */ m) => (failures++, bad(m));

  const wired = findWiring(p);
  const { get, leaked } = loadKeys(p, wired?.key ?? "");
  const pub = get(p.keyVar);
  const sec = get(p.secretVar);
  const customApi = get(p.apiVar);
  const target = String(flags.api || customApi || process.env.YOUASKED_API_URL || api).replace(/\/$/, "");
  const inCode = p.kind === "site" || p.kind === "web" || p.kind === "ios" || p.kind === "android";
  const keysAt = shown(p.envFile);

  if (pub.startsWith("ya_pub_")) ok(wired?.key === pub ? `The publishable key is in ${wired.file}` : `${p.keyVar} is set`);
  else fail(`${p.keyVar} is missing. Run ${cyan("npx youasked init")}${p.envFile ? ` or add it to ${keysAt}` : ""}.`);
  if (inCode && wired?.key && pub && wired.key !== pub) fail(`${wired.file} has a different publishable key than ${keysAt}. Keep the one for this app.`);

  if (leaked) fail(`${leaked} is in git, so everyone who can see your code has your secret key. Take it out with git rm --cached ${leaked}, then rotate the key in your dashboard's settings.`);
  if (sec.startsWith("ya_sec_")) ok(`${p.secretVar} is set`);
  else if (p.site?.served) say(`  ${dim("No secret key here, and these pages don't need one.")}`);
  else warn(`${p.secretVar} is not set. Signed-in users and your agent need it: ${cyan("npx youasked connect")} saves it.`);

  // The widget package for this kind of project: @youasked/react, @youasked/react-native or @youasked/js.
  if (p.sdk.startsWith("@")) {
    if (hasDependency(p, p.sdk)) {
      ok(`${p.sdk} is in package.json`);
      if (!installed(cwd, p.sdk)) warn("…but isn't in node_modules yet. Run your package manager's install.");
    } else if (!wired) fail(`${p.sdk} isn't installed. Run ${cyan(`${p.pm} ${p.pm === "npm" ? "install" : "add"} ${p.sdk}`)}.`);
  }

  if (wired) ok(`The widget is in ${wired.file}${wired.more ? ` and ${wired.more} more` : ""}`);
  else warn(`Couldn't find the widget in your ${p.kind === "site" ? "pages" : "code"}. ${LOOKED_FOR[p.kind] ?? LOOKED_FOR.react}`);
  const policy = p.kind === "expo" || p.kind === "ios" || p.kind === "android" ? "" : findPolicy(p);
  if (policy) warn(`${policy} sets a Content-Security-Policy. If the widget doesn't show, allow it there: ${cyan("https://youasked.dev/docs/troubleshooting#csp")}`);

  const team = sec ? await checkSecretKey(target, sec) : null;
  if (pub) {
    const mode = await checkMode(target, pub);
    if (mode === "live") ok(`${target} accepts your publishable key. The app is ${bold("live")}.`);
    else if (mode === "test") {
      ok(`${target} accepts your publishable key.`);
      // The server knows the link too, for when it got lost from the env file.
      const claim = (team && team.claimUrl) || savedClaimLink(p);
      warn(`The app is in ${bold("test mode")}: it works on localhost and in dev builds only. ${claim ? "To turn it on for your users, open this link and sign in. Your first app is free." : `Turn it on for your users at ${cyan("https://app.youasked.dev")}`}`);
      if (claim) say(`    ${cyan(claim)}`);
    } else if (mode === "invalid") fail(`${target} rejected your publishable key. Is it from a different server?`);
    else fail(`Couldn't reach ${target}.`);
  }
  if (sec) {
    if (team) {
      ok(`Secret key works (app: ${team.name})`);
      sendable = true;
    } else if (team === false) fail(`${target} rejected your secret key.`);
    else fail(`Couldn't reach ${target} to check the secret key.`);
  }

  if (flags.send) {
    if (!pub || !sendable) fail(sec ? "Can't send a test request until both keys work." : `Can't send a test request without the secret key, which is how it gets read back and removed. ${cyan("npx youasked connect")} saves it.`);
    else {
      const r = await roundTrip(target, pub, sec);
      if (r.ok) ok("A test request went through, reached your inbox and was removed again.");
      else if (r.step === "send") fail(`The test request was refused: ${r.why}`);
      else fail(`The test request arrived, but couldn't be ${r.step === "read" ? "read back" : "removed"}: ${r.why}`);
    }
  } else if (!failures) say(`  ${dim("Add --send to send a real test request and remove it again.")}`);

  say(failures ? `\n  ${failures} problem${failures === 1 ? "" : "s"} found.\n` : `\n  All good.\n`);
  if (failures) process.exitCode = 1;
}

/** In this folder's node_modules, or a parent's in a monorepo. */
function installed(/** @type {string} */ cwd, /** @type {string} */ name) {
  for (let dir = cwd; ; dir = path.dirname(dir)) {
    if (exists(path.join(dir, "node_modules", ...name.split("/")))) return true;
    if (dir === path.dirname(dir)) return false;
  }
}

/** @type {Record<string, string>} */
const LOOKED_FOR = {
  site: "I looked for a script tag with @youasked/js.",
  web: 'I looked for an import of "@youasked/js".',
  ios: "I looked for YouAsked.configure(appKey:) in your Swift files.",
  android: "I looked for YouAsked.configure(…) in your Kotlin files.",
  react: "I looked for <YouAsked> and <FeatureRequests>.",
  unknown: "If your pages are made in another folder, run this there.",
};

/** What the widget looks like in each kind of project. @type {[RegExp, RegExp][]} */
const MARKS = [
  [/\.(tsx|jsx|js|ts|mjs|mts)$/, /<YouAsked[\s>]|<FeatureRequests[\s>]|["']@youasked\/js["']/],
  [/\.(vue|svelte|astro)$/, /["'/]@youasked\/js\b|\bdata-app-key\s*=/],
  [/\.swift$/, /\bYouAsked\.configure\(/],
  [/\.(kt|java)$/, /\bYouAsked\.configure\(/],
];
const SKIP = /^(node_modules|dist|build|out|Pods|DerivedData|vendor|\..*)$/;

/**
 * Where the widget is, and the publishable key if it's written there.
 * @returns {{ file: string, key: string, more: number } | null}
 */
function findWiring(/** @type {import("./project.js").Project} */ p) {
  const tagged = (p.site?.pages ?? []).filter((x) => x.tagged);
  if (tagged.length) return { file: tagged[0].rel, key: tagged.find((x) => x.key)?.key ?? "", more: tagged.length - 1 };
  const queue = [p.cwd];
  let seen = 0;
  for (let i = 0; i < queue.length && seen < 4000; i++) {
    let entries;
    try {
      entries = /** @type {import("node:fs").Dirent[]} */ (fs.readdirSync(queue[i], { withFileTypes: true }));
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
      if (!mark || fs.statSync(full).size > 500_000) continue;
      seen++;
      const code = read(full);
      if (mark[1].test(code)) return { file: path.relative(p.cwd, full), key: /["'](ya_pub_[\w-]+)["']/.exec(code)?.[1] ?? "", more: 0 };
    }
  }
  return null;
}

export async function openDashboard({ flags }) {
  const api = String(flags.api || process.env.YOUASKED_API_URL || DEFAULT_API).replace(/\/$/, "");
  void api;
  say(`\n  Your dashboard: ${cyan("https://app.youasked.dev")}`);
  say(`  ${dim("Sign in with Google, GitHub or an email link. Apps made with `init` show up after you claim them.")}\n`);
}
