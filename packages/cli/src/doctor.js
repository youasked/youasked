// `youasked doctor` and `youasked open`.
import fs from "node:fs";
import path from "node:path";
import { DEFAULT_API, checkMode, checkSecretKey, roundTrip } from "./api.js";
import { detectProject, exists, hasDependency, read, readEnv, savedClaimLink } from "./project.js";
import { bad, bold, cyan, dim, ok, say, warn } from "./ui.js";

/** Env values from the project's env files, then the real environment. */
function loadKeys(/** @type {import("./project.js").Project} */ p) {
  const files = [".env.local", ".env", ".env.development.local", ".env.development"].map((f) => readEnv(path.join(p.cwd, f)));
  const get = (/** @type {string} */ name) => process.env[name] || files.map((f) => f[name]).find(Boolean) || "";
  return { get };
}

export async function doctor({ flags, cwd }) {
  const api = String(flags.api || process.env.YOUASKED_API_URL || DEFAULT_API).replace(/\/$/, "");
  const p = detectProject(cwd);
  say(`\n${bold("YouAsked doctor")}`);
  if (!p) {
    bad("No package.json here. Run this from your project's root.");
    process.exitCode = 1;
    return;
  }
  let failures = 0;
  let sendable = false;
  const fail = (/** @type {string} */ m) => (failures++, bad(m));

  const { get } = loadKeys(p);
  const pub = get(p.keyVar);
  const sec = get(p.secretVar);
  const customApi = get(p.apiVar);
  const target = String(flags.api || customApi || process.env.YOUASKED_API_URL || api).replace(/\/$/, "");

  if (pub.startsWith("ya_pub_")) ok(`${p.keyVar} is set`);
  else fail(`${p.keyVar} is missing. Run ${cyan("npx youasked init")} or add it to ${p.envFile}.`);

  if (sec.startsWith("ya_sec_")) ok(`${p.secretVar} is set`);
  else warn(`${p.secretVar} is not set. Signed-in users and your agent need it: ${cyan("npx youasked connect")} saves it.`);

  // The widget package for this kind of project: @youasked/react, @youasked/react-native or @youasked/js.
  if (hasDependency(p, p.sdk)) {
    ok(`${p.sdk} is in package.json`);
    if (!exists(path.join(cwd, "node_modules", ...p.sdk.split("/")))) warn("…but isn't in node_modules yet. Run your package manager's install.");
  } else fail(`${p.sdk} isn't installed. Run ${cyan(`${p.pm} ${p.pm === "npm" ? "install" : "add"} ${p.sdk}`)}.`);

  const wired = findWiring(cwd);
  if (wired) ok(`The widget is wired up in ${wired}`);
  else warn("Couldn't find <YouAsked> or <FeatureRequests> in your source. Is it added to your layout?");

  const team = sec ? await checkSecretKey(target, sec) : null;
  if (pub) {
    const mode = await checkMode(target, pub);
    if (mode === "live") ok(`${target} accepts your publishable key. The app is ${bold("live")}.`);
    else if (mode === "test") {
      ok(`${target} accepts your publishable key.`);
      // The server knows the link too, for when it got lost from the env file.
      const claim = (team && team.claimUrl) || savedClaimLink(cwd);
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
    if (!pub || !sendable) fail("Can't send a test request until both keys work.");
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

/** Looks through the usual source folders for the provider. */
function findWiring(/** @type {string} */ cwd) {
  const stack = ["app", "src", "pages", "components"].map((d) => path.join(cwd, d)).filter(exists);
  let seen = 0;
  while (stack.length && seen < 2000) {
    const dir = /** @type {string} */ (stack.pop());
    let entries;
    try {
      entries = /** @type {import("node:fs").Dirent[]} */ (fs.readdirSync(dir, { withFileTypes: true }));
    } catch {
      continue;
    }
    for (const e of entries) {
      if (e.name === "node_modules" || e.name.startsWith(".")) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) stack.push(full);
      else if (/\.(tsx|jsx|js|ts)$/.test(e.name)) {
        seen++;
        if (/<YouAsked[\s>]|<FeatureRequests[\s>]/.test(read(full))) return path.relative(cwd, full);
      }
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
