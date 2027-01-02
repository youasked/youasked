// `youasked init`: keys, env file, package, and the code that puts the widget in your app.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { DEFAULT_API, checkMode, runBy, signup } from "./api.js";
import { detectAuth } from "./auth.js";
import { secretFor } from "./connect.js";
import { addImport, editFile, mode, wrapRendered, wrapRoot, writeNew } from "./files.js";
import { findLook, sources } from "./look.js";
import { nameOf } from "./name.js";
import { scriptTag } from "./pages.js";
import { quietCode } from "./quiet.js";
import { appsBelow, detect, ensureIgnored, exists, firstExisting, HANDED_OUT, hasDependency, homeEnvFor, inGit, installCommand, isFlutter, markFolder, nextFolder, pagesBeside, read, readEnv, rootLayouts, savedClaimLink, serverWithoutPages, shown, unrecognised, upsertEnv } from "./project.js";
import {
  AGENTS_MARKER,
  agentsSection,
  entrySnippets,
  feedbackPageApp,
  feedbackPagePages,
  identityRouteApp,
  identityRoutePages,
  providerComponent,
  pagesAppFile,
  skillMd,
} from "./templates.js";
import { bold, bad, codeBlock, cyan, dim, green, makePrompter, ok, say, showDiff, showKey, some, step, warn, yellow } from "./ui.js";
import { addToSite, sayPolicy, wireWeb } from "./wire.js";
import { envFileOf, findWiring } from "./wiring.js";
import { addToXcode, alsoOn, isUIKit, packageSteps, sharedStart, startInApp, xcodeApps } from "./xcode.js";

/** @typedef {import("./project.js").Project} Project */
/** @typedef {"floating" | "askbar" | "card" | "settings" | "page"} Entry */

const posix = (/** @type {string} */ p) => p.split(path.sep).join("/");

/**
 * Who can read what people write? Only you, unless they pick everyone. `chosen` is false when nobody was there to ask.
 * @param {Record<string, string | boolean>} flags
 * @param {ReturnType<typeof makePrompter>} ask
 */
async function whoReads(flags, ask) {
  if (flags.readers !== undefined) {
    const r = String(flags.readers).toLowerCase();
    if (r !== "only-you" && r !== "everyone") throw new Error("Pass --readers only-you or --readers everyone.");
    return { onlyYou: r === "only-you", chosen: true };
  }
  const picked = await ask.one(
    "Who can read what people write?",
    [
      { key: "only-you", label: "Only you", hint: "each person has their own conversation with you" },
      { key: "everyone", label: "Everyone", hint: "a shared list people can read, vote on and join in" },
    ],
    "only-you",
  );
  return { onlyYou: picked.key === "only-you", chosen: picked.chosen };
}

/** Said whenever nobody was asked, so whoever runs this can pass it on. */
function sayReaders(/** @type {boolean} */ onlyYou, /** @type {boolean} */ chosen) {
  say(`  Who can read what people write: ${bold(onlyYou ? "only you" : "everyone")}.${chosen ? "" : ` Nobody was asked, so this is the safe one. For a shared list people can vote on, add ${cyan("--readers everyone")}, or change it when you turn YouAsked on.`}`);
}

/**
 * @param {{ flags: Record<string, string | boolean>, cwd: string }} o
 */
export async function init({ flags, cwd }) {
  const dry = (mode.dry = Boolean(flags["dry-run"]));
  const yes = Boolean(flags.yes) || dry;
  const keysOnly = Boolean(flags["keys-only"]);
  const api = String(flags.api || process.env.YOUASKED_API_URL || DEFAULT_API).replace(/\/$/, "");
  const customApi = api !== DEFAULT_API;
  const ask = makePrompter({ yes });

  say(`\n${bold("YouAsked")} ${dim("· your users write to you from inside your app")}`);

  const found = detect(cwd);
  if (isFlutter(cwd) && !keysOnly) {
    noWidgetFor("This is a Flutter app", "Flutter");
    say(`    Only want it in the web version? ${cyan("npx youasked init --keys-only")} prints one line for web/index.html.\n`);
    return;
  }
  const apps = (!found || found.kind === "unknown") && !keysOnly ? appsBelow(cwd) : [];
  if (apps.length) {
    bad(`${found ? "This is the root of a monorepo" : "The project is a folder further down"}. Run it in the folder of the app your users see:`);
    for (const a of apps) say(`     ${cyan(`cd ${a.dir} && npx youasked init`)}  ${dim(a.label)}`);
    say("");
    process.exitCode = 1;
    return;
  }
  if (!found && !keysOnly) {
    const server = serverWithoutPages(cwd);
    if (server) bad(`This is ${server}, and I can't find any pages in it. If what people see is made in another folder, run this there.`);
    else bad("Nothing here that I recognise. Run this in the root of your project: the folder with its package.json, manage.py, index.html, Xcode project or the like.");
    say(`    Right folder already? ${cyan("npx youasked init --keys-only")} makes the app and prints one line to paste into your pages.\n`);
    process.exitCode = 1;
    return;
  }
  const project = found ?? unrecognised(cwd);
  const elsewhere = project.kind === "ios" && !keysOnly ? xcodeApps(cwd) : [];
  if (elsewhere.length && elsewhere.every((a) => a.on.length && !a.on.includes("iPhone"))) {
    noWidgetFor(`${bold(elsewhere[0].name)} runs on ${elsewhere[0].on.join(" and ")}`, elsewhere[0].on.join(" or "));
    return say("");
  }
  const onNpm = Boolean(project.sdk) && project.kind !== "ios" && project.kind !== "android";
  say(found ? `  Found ${bold(project.label)}${onNpm ? ` ${dim(`(${project.pm})`)}` : ""}` : "  Any project works with keys only.");
  if (dry) say(`  ${dim("Dry run: nothing is sent and no file is changed.")}`);

  /** @type {import("./files.js").Changes} */
  const changes = [];
  let steps = 0;
  const next = (/** @type {string} */ title) => step(`${++steps}. ${title}`);
  /** @type {string[]} */
  const manual = [];
  let signed = false;
  let corner = true; // does this put a button in the corner?
  let entryless = false; // or nothing at all to tap?
  let packaged = false; // is the Swift package in the Xcode project?

  try {
    // ------------------------------------------------------------ keys
    next("Your app");
    const wiring = findWiring(project);
    project.envFile = envFileOf(project, wiring, typeof flags.key === "string" ? flags.key : "");
    let { publicKey, secretKey, from } = setupKeys(project, flags, api, wiring.keys);
    let dashboardUrl = "https://app.youasked.dev";
    let claimUrl = "";

    if (publicKey) {
      if (flags.key === undefined && !(await ask.confirm(`${from} already ${from.startsWith("Your ") ? "have" : "has"} a YouAsked key. Keep using it?`, true))) {
        throw new Error("Setup cancelled. Check the intended app in the dashboard before retrying.");
      }
      const state = await checkMode(api, publicKey);
      if (state === "invalid") throw new Error(`${api} doesn't know that publishable key.`);
      if (state === null) warn(`Couldn't reach ${api} to check the key. Carrying on.`);
      ok("Using your existing app");
      // Nobody has turned it on yet, and the first run may have scrolled away.
      if (state === "test") claimUrl = savedClaimLink(project);
    } else {
      if (flags.name === true) throw new Error('Pass --name with a value, like --name "Plantpal".');
      const name = typeof flags.name === "string" ? flags.name : await ask.text("App name?", nameOf(project));
      const { onlyYou, chosen } = await whoReads(flags, ask);
      if (dry) {
        say(`  Would create a free test app called ${bold(name)}. YouAsked gets that name, your answer above, "${project.site?.id ?? project.kind}" and "${runBy()}", and nothing about your code.`);
        say(`  ${dim("No account, email or card. It answers on localhost only until somebody claims it.")}`);
        sayReaders(onlyYou, chosen);
        publicKey = "ya_pub_new";
        secretKey = "ya_sec_new";
      } else {
        const made = await signup(api, name, { kind: project.site?.id ?? project.kind, onlyYou });
        publicKey = made.publicKey;
        secretKey = made.secretKey;
        dashboardUrl = made.dashboardUrl || dashboardUrl;
        claimUrl = made.claimUrl || "";
        ok(`Created ${bold(name)}`);
        if (yes && flags.name === undefined) say(`  ${dim("Your users see that name. You can change it in the dashboard.")}`);
        sayReaders(onlyYou, chosen);
      }
    }

    showKey(publicKey);
    const look = lookOf(project);

    // ------------------------------------------------------------ env + gitignore
    /** @type {Record<string, string>} */
    const vars = { [project.keyVar]: publicKey };
    if (secretKey) vars[project.secretVar] = secretKey;
    if (customApi) vars[project.apiVar] = api;
    // What's in this folder gets handed out, so its keys live in the home folder, unless an earlier setup put them here.
    const outside = Boolean(project.open) && (!project.envFile || path.isAbsolute(project.envFile));
    const why = HANDED_OUT[project.open || "site"].replace("and", "because");
    // Pages have no use for the secret key, so without one there's no need for a file. An app made on the website gives out
    // the publishable key only, and the other one comes last, below.
    const pagesOnly = outside && project.open !== "app";
    let needsSecret = !secretKey && !pagesOnly && flags.key !== undefined;
    if (outside) project.envFile = secretKey || needsSecret ? homeEnvFor(publicKey) : "";
    const envFile = shown(project.envFile);
    const envPath = path.resolve(cwd, project.envFile);
    const claimNote = claimUrl && `YouAsked. To turn it on for your users, open this link and sign in (free, no card): ${claimUrl}`;
    if (dry && outside) envFile && say(`  Would keep its keys in ${bold("~/.config/youasked")}, ${why}.`);
    else if (dry) say(`  Would write ${Object.keys(vars).join(", ")} to ${bold(envFile)} and keep it out of git.`);
    else if (envFile) {
      const envExisted = exists(envPath);
      const example = !outside && ![".env", ".env.local"].some((f) => exists(path.join(cwd, f))) && firstExisting(cwd, [".env.example", ".env.sample", ".env.dist", ".env.template"]);
      // Laravel's own setup copies the example only while there's no .env, and nothing runs without what's in it.
      const copied = example && project.site?.id === "laravel";
      if (copied) {
        fs.copyFileSync(path.join(cwd, example), envPath);
        ok(`Started ${bold(envFile)} from ${example}, as Laravel's own setup does`);
      }
      try {
        if (outside) fs.mkdirSync(path.dirname(envPath), { recursive: true, mode: 0o700 });
        const { added, kept } = upsertEnv(envPath, vars, claimNote || (outside ? "YouAsked" : ""));
        if (outside) markFolder(envPath, cwd);
        if (added.length) {
          changes.push({ rel: envFile, status: envExisted ? "modified" : "created" });
          ok(`Wrote ${added.join(", ")} to ${bold(envFile)}${outside ? `, ${why}` : ""}`);
        }
        if (kept.length) ok(`${kept.join(", ")} already in ${envFile}, left as is`);
        if (added.length && envFile === ".env.local" && project.keyVar === "YOUASKED_KEY" && inGit(cwd, ".env")) say(`  ${dim("Not in .env, because that one is in your git.")}`);
        if (example && !copied) say(`  ${dim(`${envFile} is new and holds only these. What else this project needs is listed in ${example}.`)}`);
      } catch (err) {
        // A coding agent's sandbox may keep us out of the home folder. The widget works without this file.
        if (!outside) throw err;
        project.envFile = "";
        secretKey = "";
        needsSecret = false;
        warn(`Couldn't write to ${envFile}, so the secret key isn't saved. The widget doesn't need it. Make a new one in the dashboard if you ever do.`);
      }
      if (!outside && !inGit(cwd, project.envFile)) {
        const ig = ensureIgnored(cwd, project.envFile);
        if (ig !== "already") {
          changes.push({ rel: ".gitignore", status: ig === "created" ? "created" : "modified" });
          ok(`Added ${envFile} to .gitignore`);
        } else ok(`${envFile} is already git-ignored`);
      }
    }
    if (project.open && !outside && secretKey) warn(`Your secret key is in ${envFile}, ${HANDED_OUT[project.open]}. Take that line out and run ${cyan("npx youasked connect")}: it keeps the key in your home folder instead.`);
    if (!secretKey && !needsSecret && !pagesOnly) warn(`No secret key here. Signed-in users and your agent need it: ${cyan("npx youasked connect")} saves it.`);
    if (needsSecret && dry) say(`  Would open your browser once, to save the app's secret key in ${bold(envFile)} too.`);

    if (keysOnly) {
      step(dry ? "That's all it would do" : "Done");
      say(`  ${dim("Keys only: your code is untouched.")} The guide for adding the widget: ${cyan("https://youasked.dev/install")}`);
      if (project.kind === "site" || project.kind === "unknown") {
        say("  On any page, this line just before </body> is all it takes. The key in it is made to be public:");
        codeBlock(scriptTag({ key: dry ? "ya_pub_…" : publicKey, accent: look && "accent" in look ? look.accent : null, api: customApi ? api : "" }));
      }
      sayLook(project, look);
      if (claimUrl) sayClaim(claimUrl, envFile);
      if (needsSecret && !dry) await secretFor({ api, cwd, file: project.envFile, publicKey });
      if (secretKey || needsSecret) say(`  Check the keys and send a test request: ${cyan("npx youasked doctor --send")}`);
      say("");
      return;
    }

    // ------------------------------------------------------------ package
    const native = project.kind === "ios" || project.kind === "android";
    const tagOnly = project.kind === "site" || project.kind === "unknown";
    if (!tagOnly) next("Install");
    if (tagOnly) {
      // Nothing to install: the script tag brings everything.
    } else if (project.kind === "ios") {
      packaged = !flags["no-install"] && addToXcode(cwd, changes);
      if (!packaged) manual.push(packageSteps(cwd));
      if (!packaged) say(`  ${dim("That's for you or Xcode. It's in the list at the end.")}`);
    } else if (native) {
      say(`  Add ${cyan('maven("https://jitpack.io")')} to your repositories, then ${cyan('implementation("com.github.youasked:youasked:0.4.2")')}.`);
    } else if (flags["no-install"]) {
      say(`  ${dim("Skipped (--no-install).")} Install it yourself: ${cyan(installLine(project))}`);
    } else if (hasDependency(project, project.sdk)) {
      ok(`${project.sdk} is already in package.json`);
    } else if (dry) {
      say(`  Would run ${cyan(installLine(project))}`);
    } else {
      const [cmd, args] = installCommand(project.pm, project.sdk);
      say(`  ${dim("$")} ${cmd} ${args.join(" ")}`);
      if (!run(cmd, args, cwd)) {
        // Code that imports a package that isn't there would only break the app.
        bad(`${cmd} couldn't install ${project.sdk}, and says why above. Your code is untouched.`);
        say(`    Once ${cyan(installLine(project))} works, run ${cyan("npx youasked init")} again. It goes on with this app.`);
        if (project.pm === "npm") {
          // Expo Router brings react-dom along. When it isn't in package.json, npm takes the newest, which wants a newer React
          // than Expo's. --legacy-peer-deps would only get past it here: `npm ci`, which EAS Build runs, still stops.
          const expo = project.kind === "expo" && !hasDependency(project, "react-dom");
          say(`    ${dim("Does it say ERESOLVE? Then packages you already had don't agree with each other.")}`);
          say(expo ? `    ${dim("In Expo it's mostly react-dom.")} ${cyan("npx expo install react-dom")} ${dim("gets the one that fits your React.")}`
            : `    ${dim("Adding --legacy-peer-deps gets past that. For your builds, put legacy-peer-deps=true in .npmrc.")}`);
        }
        if (claimUrl) sayClaim(claimUrl, envFile);
        say("");
        process.exitCode = 1;
        return;
      }
      ok(`Installed ${project.sdk}`);
    }
    if (project.kind === "expo" && !flags["no-install"] && !dry) {
      // Optional peers: a remembered anonymous id across restarts, and haptics on vote and ship.
      const peers = ["@react-native-async-storage/async-storage", "expo-haptics"].filter((n) => !hasDependency(project, n));
      if (peers.length) {
        say(`  ${dim("$")} npx expo install ${peers.join(" ")}`);
        if (run("npx", ["expo", "install", ...peers], cwd)) ok(`Installed ${peers.join(" and ")}`);
        else warn(`Couldn't install ${peers.join(" and ")}. Optional, but run ${cyan(`npx expo install ${peers.join(" ")}`)} for a remembered device id and haptics.`);
      }
    }

    // ------------------------------------------------------------ what to add
    // The code carries the publishable key itself, so it also works where nobody set an environment variable.
    const how = { key: dry ? "ya_pub_…" : publicKey, api: customApi ? api : "", changes, manual, wiring };
    if (project.kind === "site") {
      next("Your pages");
      addToSite(project, { ...how, accent: () => accentFrom(project, look) });
      saySite(project, manual);
    } else if (project.kind === "unknown") {
      next("Your pages");
      warn("I can't tell where your pages come from, so I haven't touched any code.");
      manual.push(`Put this line just before </body> in your pages. It needs nothing installed:\n\n${scriptTag(how)}`);
    } else if (project.kind === "ios" || project.kind === "android") {
      next("Add it to your app");
      printNative(project, { ...how, packaged });
    } else if (project.kind === "web") {
      next("Your code");
      const accent = accentFrom(project, look);
      if (!wireWeb(project, { ...how, accent })) printWeb(project, { ...how, accent });
      sayWeb(project, manual);
    } else if (project.kind === "expo") {
      next("Where should people ask?");
      /** @type {string[]} */
      const entries = await ask.multi(
        "Entry points",
        [
          { key: "floating", label: "Floating launcher", hint: "a round button in the corner, above your tabs if you have them" },
          { key: "settings", label: "Settings row", hint: "a row in your settings or profile screen" },
          { key: "icon", label: "Header button", hint: "a round icon in a screen header" },
          { key: "card", label: "Feature card", hint: "top requests with vote buttons (their own messages when only you can read), for a home screen" },
          { key: "askbar", label: "Ask bar", hint: "chat-style input for a home screen" },
        ],
        ["floating"],
      );
      next("Code");
      const floating = (corner = entries.includes("floating"));
      entryless = !entries.length;
      addExpoProvider(project, { ...how, floating, look });
      const rnSnippets = {
        settings: { import: "RequestButton", jsx: '<RequestButton variant="row" />', what: "settings row" },
        icon: { import: "RequestButton", jsx: '<RequestButton variant="icon" />', what: "header button" },
        card: { import: "FeatureCard", jsx: "<FeatureCard />", what: "feature card" },
        askbar: { import: "AskBar", jsx: "<AskBar />", what: "ask bar" },
      };
      for (const key of /** @type {const} */ (["settings", "icon", "card", "askbar"])) {
        if (entries.includes(key)) {
          const sn = rnSnippets[key];
          manual.push(`Put the ${sn.what} where it fits your screens:\n\nimport { ${sn.import} } from "@youasked/react-native";\n\n${sn.jsx}`);
        }
      }
      if (entries.join() === "floating") {
        manual.push(`Rather have it in your settings screen than in the corner? Put this row there, and set trigger="none" on <YouAsked>:\n\nimport { RequestButton } from "@youasked/react-native";\n\n<RequestButton variant="row" />`);
      }
      manual.push(
        `If people sign in, sign their id on your server (never in the app) and pass it in, so nobody can vote as someone else:\n\n// server: signUser(process.env.YOUASKED_SECRET_KEY, user.id) from "@youasked/react/server"\n<YouAsked appKey={…} user={{ id: userId }} signature={signature} ready={loaded}>`,
      );
    } else {
      next("Where should people ask?");
      /** @type {Entry[]} */
      const entries = await ask.multi(
        "Entry points",
        [
          { key: "floating", label: "Floating launcher", hint: "a chat bubble in the corner" },
          { key: "askbar", label: "Ask bar", hint: "chat-style input for a home screen" },
          { key: "card", label: "Feature card", hint: "top requests with vote buttons, or their own messages when only you can read" },
          { key: "settings", label: "Settings row", hint: "a row in your menu or settings" },
          { key: "page", label: "Embedded page", hint: "a /feedback page" },
        ],
        ["floating"],
      );
      corner = entries.includes("floating");
      entryless = !entries.length;
      say(`  ${entries.length ? "Adding: " + entries.map((e) => ({ floating: "floating launcher", askbar: "ask bar", card: "feature card", settings: "settings row", page: "embedded page" })[e]).join(", ") : "No entry points. Just the provider, so you can use useYouAsked().open()."}`);
      // Packed into an app, there's no server of its own to sign anybody on.
      const nextish = !project.open && (project.kind === "next-app" || project.kind === "next-pages");
      const auth = nextish ? detectAuth(project) : null;
      let identity = false;
      if (auth) {
        identity = await ask.confirm(`Your users sign in with ${auth.name}. Recognise them, so nobody can vote as someone else?`, true);
      } else if (nextish) {
        identity = await ask.confirm("Do your users sign in? (lets us know who is asking, and stops anyone voting as someone else)", false);
      } else {
        // Without this, "only you can read" isn't the whole truth on a shared phone.
        say(`  ${dim("Everyone is anonymous for now, and messages stay with the phone or browser. If your app has sign-in, connect it:")}`);
        say(`  ${dim("until then, two people who share a phone see each other's messages there. https://youasked.dev/docs/identity")}`);
      }

      next("Code");
      const wired = wireProvider(project, { ...how, entries, identity, look });
      if (wired && identity) addIdentityRoute(project, changes, auth);
      signed = Boolean(wired && identity);
      if (entries.includes("page")) addFeedbackPage(project, changes, manual);
      for (const key of /** @type {const} */ (["askbar", "card", "settings"])) {
        if (entries.includes(key)) {
          const s = entrySnippets[key];
          manual.push(`Put the ${s.what} wherever you want it:\n\nimport { ${s.import} } from "@youasked/react";\n\n${s.jsx}`);
        }
      }
    }

    if (!native && project.kind !== "expo" && project.site?.id !== "extension") sayPolicy(project, api, manual);

    // ------------------------------------------------------------ agent files
    next("For your coding agent");
    const skillRel = ".claude/skills/youasked/SKILL.md";
    if (exists(path.join(cwd, skillRel))) {
      ok(`${skillRel} already there`);
    } else if (pagesOnly && !exists(path.join(cwd, ".claude"))) {
      say(`  ${dim(`Nothing added, ${why}.`)}`);
    } else if (await ask.confirm("Add a Claude Code skill (.claude/skills/youasked) so your agent knows how to use YouAsked?", true)) {
      writeNew(cwd, skillRel, skillMd(project.kind), changes);
    }
    const agentsRel = firstExisting(cwd, ["AGENTS.md", "agents.md"]);
    if (agentsRel) {
      const text = read(path.join(cwd, agentsRel));
      if (text.includes(AGENTS_MARKER)) ok(`${agentsRel} already mentions YouAsked`);
      else if (await ask.confirm(`Add a short YouAsked section to ${agentsRel}?`, true)) {
        const next = `${text}${text.endsWith("\n") ? "" : "\n"}\n${agentsSection}`;
        if (!dry) fs.writeFileSync(path.join(cwd, agentsRel), next);
        changes.push({ rel: agentsRel, status: "modified" });
        if (dry) say(`  Would add a YouAsked section to ${bold(agentsRel)}`);
        else ok(`Added a YouAsked section to ${agentsRel}`);
        showDiff(text, next);
      }
    }

    // ------------------------------------------------------------ summary
    step(dry ? "What it would do" : "Done");
    for (const c of changes) {
      const tag = c.status === "created" ? green(dry ? "+ create" : "+ created ") : c.status === "modified" ? yellow(dry ? "~ change" : "~ modified") : dim("= unchanged");
      say(`  ${tag} ${c.rel}`);
    }
    if (manual.length) {
      say(`\n${bold("Left for you")} ${dim("(they go where they suit your UI, or I couldn't edit them safely)")}`);
      manual.forEach((m, i) => {
        say(`\n  ${i + 1}. ${m.split("\n")[0]}`);
        const rest = m.split("\n").slice(1).join("\n").trim();
        if (rest) codeBlock(rest);
      });
    }
    if (dry) {
      say(`\n  Nothing was sent or changed. To do it, run this again without ${cyan("--dry-run")}. For the keys alone: ${cyan("npx youasked init --keys-only")}\n`);
      return;
    }
    // Last, so that nothing else waits for it: a coding agent may be running this while its person is away.
    if (needsSecret) {
      step("Your secret key");
      secretKey = await secretFor({ api, cwd, file: project.envFile, publicKey });
    }
    say(`\n${bold("Next")}`);
    let count = 0;
    const then = (/** @type {string} */ what) => say(`  ${++count}. ${what}`);
    then(
      !corner
        ? `Start the app. There's no button in the corner, as you chose, so ${entryless ? `open it from your own code: ${cyan("useYouAsked().open()")}` : "open it from where you put the piece above"}. Ask for something (it counts as your vote).`
        : project.kind === "expo"
        ? `Start the app (${cyan("npx expo start")}) and tap the round button in the corner. Ask for something (it counts as your vote). Expo Go and development builds are its test mode.`
        : native
          ? "Run a debug build (it's in test mode) and tap the bubble in the corner. Add a request (it counts as your vote)."
          : `${project.open === "app" ? "Start your app" : outside ? "Open your page in a browser, straight from the folder or on localhost," : project.kind === "site" ? "Open your site on localhost" : "Start your dev server"} and look for the button in the corner. Add a request (it counts as your vote).`,
    );
    if (secretKey) say(`     No browser to hand? ${cyan("npx youasked doctor --send")} sends a test request from here and removes it again.`);
    if (claimUrl) sayClaim(claimUrl, envFile, `${++count}. `);
    else then(`Your dashboard: ${cyan(dashboardUrl)}`);
    if (signed) then(`When you deploy, add ${bold(project.secretVar)} from ${envFile} to your host's environment variables, so signed-in people are recognised there too.`);
    then(`In the dashboard, connect Telegram, Slack or Discord to hear about new requests as they come in. With GitHub too, writing ${bold('"closes YA-12"')} in a commit or PR tells everyone who asked.`);
    then("Let your agent read and ship requests:");
    // Works as pasted: the key is read from the env file, so it never shows up on screen. Windows shells can't do
    // that, so they get the hosted server, which signs in instead. So does anyone without the key here.
    say(
      process.platform === "win32" || !secretKey
        ? `     ${cyan("claude mcp add --transport http youasked https://api.youasked.dev/mcp")} ${dim(claimUrl ? "then /mcp to sign in, once the app is claimed" : "then /mcp to sign in")}`
        : `     ${cyan(`claude mcp add youasked -e YOUASKED_SECRET_KEY="$(sed -n 's/^${project.secretVar}=//p' ${envFile} | tr -d '"')" -- npx -y @youasked/mcp`)}`,
    );
    then(`Something off? ${cyan("npx youasked doctor")}\n`);
  } catch (err) {
    bad(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  } finally {
    ask.close();
  }
}

/** For apps we can't put a widget in yet: what does work, and that nothing was made. */
function noWidgetFor(/** @type {string} */ app, /** @type {string} */ what) {
  bad(`${app}. YouAsked has widgets for iPhone and iPad, Android, React Native and websites, and none for ${what} yet.`);
  say(`    What works today: put the widget on a page of your website (${cyan("npx youasked init")} in that folder), and open that page from a button or a menu in your app.`);
  process.exitCode = 1;
}

/** The one step only the developer can do. */
function sayClaim(/** @type {string} */ url, /** @type {string} */ envFile, n = "") {
  say(`  ${n}Turning it on for your users is the developer's step: open this link and sign in. It's free and needs no card.`);
  say(`     ${cyan(url)}`);
  say(`     ${dim(`Until then the widget answers on your own computer only.${envFile ? ` The link is saved in ${envFile} too.` : " Keep the link: nobody else has it."}`)}`);
}

/** Resolve one unambiguous setup before any request or file change. Never copy shell keys into files. */
function setupKeys(/** @type {Project} */ p, /** @type {Record<string, string | boolean>} */ flags, /** @type {string} */ api, /** @type {string[]} */ written) {
  const { keyVar, secretVar, apiVar, envFile } = p;
  // Some Expo and Next setups use the shorter _API name. Check it, never select a server from it.
  const apiNames = [apiVar];
  if (p.kind === "expo" || p.kind.startsWith("next-")) apiNames.push(apiVar.replace(/_URL$/, ""));
  const names = [keyVar, secretVar, ...apiNames];
  // `KEY=` with nothing after it is a place to fill in, not a key.
  const filled = (/** @type {Record<string, string | undefined>} */ env) => Object.fromEntries(Object.entries(env).filter(([k, v]) => v || !names.includes(k)));
  const saved = envFile ? filled(readEnv(path.resolve(p.cwd, envFile), names)) : {};
  let from = envFile;
  // The key is made to be public, so it's in the pages or the code too. After a fresh clone, that's the only place.
  const mine = p.site ? "Your pages" : "Your files";
  if (written.length && (p.site || saved[keyVar] === undefined)) {
    if (written.length > 1) throw new Error(`${mine} use more than one YouAsked key. Keep the one for this app, then run this again.`);
    if (saved[keyVar] === undefined) from = mine;
    saved[keyVar] ??= written[0];
    if (saved[keyVar] !== written[0]) throw new Error(`${mine} and ${envFile} have different YouAsked keys. Keep the one for this app, then run this again.`);
  }
  // A folder that gets handed out may have had its publishable key in an env file of its own before.
  const before = p.open && saved[keyVar] === undefined && [".env.local", ".env"].find((f) => readEnv(path.join(p.cwd, f))[keyVar]);
  if (before) {
    from = before;
    saved[keyVar] = readEnv(path.join(p.cwd, before))[keyVar];
  }
  const pub = saved[keyVar];
  const sec = saved[secretVar];

  if (sec !== undefined && pub === undefined) {
    throw new Error(`Found ${secretVar} without ${keyVar} in ${envFile}. Verify the pair in the dashboard first.`);
  }
  if (flags.secret !== undefined && flags.key === undefined && sec === undefined) {
    throw new Error("Supply --secret only with its matching --key.");
  }

  for (const [flag, name, format] of /** @type {const} */ ([
    ["key", keyVar, /^ya_pub_[a-zA-Z0-9_-]+$/],
    ["secret", secretVar, /^ya_sec_[a-zA-Z0-9_-]+$/],
  ])) {
    const value = flags[flag];
    if (value !== undefined && (typeof value !== "string" || !format.test(value))) {
      throw new Error(`Pass --${flag} once with a valid, nonempty value.`);
    }
    const current = saved[name];
    if (current !== undefined && (!format.test(current) || (value !== undefined && value !== current))) {
      throw new Error(`Check ${name === keyVar && from !== envFile ? "the publishable key in your files" : `${name} in ${envFile}`} against the intended app in the dashboard before retrying.`);
    }
  }

  // Match doctor's development sources. No precedence guess when the project and shell differ.
  for (const source of ["shell", ".env.local", ".env", ".env.development.local", ".env.development"]) {
    const env = source === "shell" ? filled(process.env) : source === envFile ? saved : filled(readEnv(path.join(p.cwd, source), names));
    for (const name of [keyVar, secretVar]) {
      if (env[name] !== undefined && env[name] !== saved[name]) {
        throw new Error(`Check ${name} in ${source} and ${envFile}. Resolve the override privately before retrying.`);
      }
    }
    for (const name of apiNames) {
      if (env[name] !== undefined && env[name]?.replace(/\/$/, "") !== api) {
        throw new Error(`Check ${name} in ${source}. Use --api only after confirming the intended server.`);
      }
    }
  }
  const comes = sec === undefined && (flags.secret !== undefined || (pub ?? flags.key) === undefined);
  if (comes && envFile && inGit(p.cwd, envFile)) {
    throw new Error(`${envFile} is in git here, so a secret key can't go in it. Take it out first with git rm --cached ${envFile}, then run this again.`);
  }
  return { publicKey: pub ?? String(flags.key ?? ""), secretKey: sec ?? String(flags.secret ?? ""), from };
}

/** Runs npm or the like and shows what it says. On Windows they're .cmd files, which only a shell can start. */
function run(/** @type {string} */ cmd, /** @type {string[]} */ args, /** @type {string} */ cwd) {
  const windows = process.platform === "win32";
  return spawnSync(windows ? [cmd, ...args].join(" ") : cmd, windows ? [] : args, { cwd, stdio: "inherit", shell: windows }).status === 0;
}

function installLine(/** @type {Project} */ p) {
  const [cmd, args] = installCommand(p.pm, p.sdk);
  return `${cmd} ${args.join(" ")}`;
}

// ---------------------------------------------------------------- writing files

/** Wraps the one place `target` appears. Returns null if it appears zero or several times. */
export function wrapOnce(code, target, open = "<FeatureRequests>", close = "</FeatureRequests>") {
  const plain = quietCode(code);
  if (plain.includes("<FeatureRequests")) return code;
  const matches = [...plain.matchAll(target)];
  if (matches.length !== 1) return null;
  const [from, to] = [matches[0].index, matches[0].index + matches[0][0].length];
  return `${code.slice(0, from)}${open}${code.slice(from, to)}${close}${code.slice(to)}`;
}

/** tsconfig files carry comments and trailing commas. Strings stay whole, because "@/*" and "**\/*.ts" look like comments. */
export function parseJsonc(/** @type {string} */ text) {
  const outsideStrings = (/** @type {string} */ s, /** @type {string} */ what) => s.replace(new RegExp(`("(?:\\\\.|[^"\\\\])*")|${what}`, "g"), (_, str) => str ?? "");
  return JSON.parse(outsideStrings(outsideStrings(text, "\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/"), ",(?=\\s*[}\\]])"));
}

/** Import specifier for a file, via the "@/" alias when the tsconfig has one, else relative. */
function specifier(cwd, fromFile, toFileNoExt) {
  for (const cfg of ["tsconfig.json", "jsconfig.json"]) {
    if (!exists(path.join(cwd, cfg))) continue;
    try {
      const json = parseJsonc(read(path.join(cwd, cfg)));
      const { baseUrl = ".", paths } = json.compilerOptions ?? {};
      const target = paths?.["@/*"]?.[0];
      if (typeof target === "string" && /(^|\/)\*$/.test(target)) {
        const dir = posix(path.join(baseUrl, target.slice(0, -1))).replace(/^\.?\/|\/$|^\.$/g, "");
        if (!dir || toFileNoExt.startsWith(`${dir}/`)) return `@/${toFileNoExt.slice(dir ? dir.length + 1 : 0)}`;
      }
    } catch {
      // fall through to a relative import
    }
  }
  const rel = posix(path.relative(path.dirname(fromFile), toFileNoExt));
  return rel.startsWith(".") ? rel : `./${rel}`;
}

// ---------------------------------------------------------------- the app's main colour

/** Matching is a nicety, so nothing that goes wrong while looking stops the setup. */
function lookOf(/** @type {Project} */ p) {
  try {
    return findLook(p);
  } catch {
    return null;
  }
}

/** For whoever adds the widget by hand: how to make it match. */
function sayLook(/** @type {Project} */ p, /** @type {import("./look.js").Look | null} */ look) {
  if (p.kind === "ios" || p.kind === "android" || p.kind === "unknown") return;
  const pass = (/** @type {string} */ c) => cyan(p.kind === "site" ? `data-accent="${c}"` : p.kind === "web" ? `appearance: { accent: "${c}" }` : `appearance={{ accent: "${c}" }}`);
  if (look && "follows" in look) say(`  It picks up ${look.follows} by itself, so it matches your app.`);
  else if (look) say(`  Your app's main colour looks like ${look.accent} ${dim(`(${look.from})`)}. So that the widget matches, add ${pass(look.accent)}`);
  else say(`  The widget is blue until you give it your main button's colour: ${pass("#…")}`);
}

/** The accent to write into the code, saying so. Null when there's nothing to write. */
function accentFrom(/** @type {Project} */ p, /** @type {import("./look.js").Look | null} */ look) {
  if (!look || "follows" in look) {
    sayLook(p, look);
    return null;
  }
  if (mode.dry) say(`  Would match your app's main colour: ${look.accent} ${dim(`(${look.from})`)}`);
  else ok(`Matched your app's main colour: ${look.accent} ${dim(`(${look.from})`)}`);
  return look.accent;
}

// ---------------------------------------------------------------- per-framework wiring

/**
 * Did somebody put the widget in by hand, or move what an earlier run made? Then that's where it stays. `usual` is the
 * file a second run finds it in, which goes on to say so file by file.
 */
function alreadyIn(/** @type {import("./wiring.js").Wiring} */ { own, used, idle }, /** @type {string | null} */ usual, /** @type {import("./files.js").Changes} */ changes) {
  const file = used[0] ?? (idle ? "" : own[0]);
  if (!file || (usual && [...used, ...own].includes(usual))) return false;
  changes.push({ rel: file, status: "unchanged" });
  ok(`It's already in ${bold(file)}`);
  return true;
}

const ONE_PAGE = "<Component {...pageProps} />";

/** Every page of Next.js's pages router goes through `pages/_app`, or `pages/_app.page` in a project with endings of its own. */
function pagesPlan(/** @type {string} */ cwd) {
  const dir = nextFolder(cwd, "pages");
  const found = dir ? fs.readdirSync(path.join(cwd, dir)).filter((n) => /^_app\.((?!test|spec|stories)\w+\.)?(tsx|jsx|js)$/.test(n)).sort((a, b) => a.length - b.length)[0] : "";
  return { host: found ? `${dir}/${found}` : null, targets: [/<Component\b[^<>]*\/>/g], what: ONE_PAGE, hostHint: `${dir || "pages"}/_app.tsx` };
}

/** Where a new `_app` goes. Next.js can be told to take only files that end in something like `.page.tsx`. "" when we can't tell, or there is one. */
function newPagesApp(/** @type {string} */ cwd, /** @type {string} */ ext) {
  const dir = nextFolder(cwd, "pages");
  if (!pagesBeside(cwd) || fs.readdirSync(path.join(cwd, dir)).some((n) => n.startsWith("_app."))) return "";
  const config = firstExisting(cwd, ["ts", "mjs", "js", "cjs"].map((e) => `next.config.${e}`));
  const own = config && /\bpageExtensions\b\s*:?\s*(\[[^\]]*\])?(\s*\.)?/.exec(quietCode(read(path.join(cwd, config)), { strings: true }));
  if (!own) return `${dir}/_app.${ext}`;
  const ends = own[2] ? [] : [...(own[1] ?? "").matchAll(/["']([\w.]+)["']/g)].map((m) => m[1]);
  const end = ends.find((e) => e === ext) ?? ends.find((e) => e.endsWith(`.${ext}`));
  return end ? `${dir}/_app.${end}` : "";
}

/**
 * Creates the provider component and wraps the app in it.
 * @returns {boolean} whether it's there now, wrapped around the app or for the developer to wrap. Not when it already was.
 */
function wireProvider(/** @type {Project} */ p, { key, entries, identity, api, look, changes, manual, wiring }) {
  const { cwd, kind } = p;
  const floating = entries.includes("floating");
  const jsx = (/** @type {string} */ ts, /** @type {string} */ js) => (p.ts ? ts : js);

  /** @type {{ host: string | null, dir: string, targets: RegExp[], what: string, hostHint: string }} */
  let plan;
  const children = /(?<=[>}]\s*)\{(?:props\.)?children\}(?=\s*[<{])/g; // {children} as JSX, with or without something beside it
  if (kind === "next-app") {
    const [host, ...others] = rootLayouts(cwd);
    plan = { host: others.length ? null : (host ?? null), dir: p.src ? "src/components" : "components", targets: [children], what: "{children}", hostHint: host ?? "app/layout.tsx" };
    if (others.length) say(`  ${dim(`This app has ${others.length + 1} root layouts: ${[host, ...others].join(", ")}.`)}`);
  } else if (kind === "next-pages") {
    plan = { dir: p.src ? "src/components" : "components", ...pagesPlan(cwd) };
  } else if (kind === "remix") {
    plan = {
      host: firstExisting(cwd, ["app/root.tsx", "app/root.jsx", "app/root.js"]),
      dir: "app/components",
      targets: [/<Outlet\s*\/>/g],
      what: "<Outlet />",
      hostHint: "app/root.tsx",
    };
  } else if (kind === "vite" && hasDependency(p, "@tanstack/react-start")) {
    const host = firstExisting(cwd, ["src", "app"].flatMap((d) => ["tsx", "jsx"].map((e) => `${d}/routes/__root.${e}`)));
    plan = { host, dir: `${host?.split("/")[0] ?? "src"}/components`, targets: [children], what: "{children}", hostHint: "src/routes/__root.tsx" };
  } else {
    const host = firstExisting(cwd, ["src/main.tsx", "src/main.jsx", "src/main.ts", "src/main.js", "src/index.tsx", "src/index.jsx", "src/index.js", "src/index.ts"]);
    plan = { host, dir: host ? posix(path.dirname(host)) : "src", targets: [/<App\b[^<>]*\/>/g, /<RouterProvider\b[^<>]*\/>/g], what: "<App />", hostHint: kind === "react" ? "the file that starts your app" : "src/main.tsx" };
  }

  const ext = plan.host ? (/\.tsx?$/.test(plan.host) ? "tsx" : "jsx") : jsx("tsx", "jsx");
  const compRel = `${plan.dir}/feature-requests.${ext}`;
  if (alreadyIn(wiring, exists(path.join(cwd, compRel)) ? plan.host : null, changes)) return false;
  const source = providerComponent({
    keyExpr: p.keyExpr ? `${p.keyExpr} || "${key}"` : `"${key}"`,
    apiExpr: api ? (p.apiExpr ? `${p.apiExpr} || "${api}"` : `"${api}"`) : null,
    ts: ext === "tsx",
    next: kind === "next-app",
    identity,
    floating,
    accent: accentFrom(p, look),
    identityPath: kind === "next-app" ? `${p.src ? "src/" : ""}app/api/youasked/identity/route` : `${p.src ? "src/" : ""}pages/api/youasked/identity`,
  });
  if (wiring.theirs.length) {
    // Theirs may show something else entirely, so ours goes by another name, and by hand.
    const other = `${plan.dir}/youasked.${ext}`;
    warn(`Your project has a FeatureRequests of its own, in ${wiring.theirs[0]}, so I haven't touched your code.`);
    manual.push(`Save this as ${other}, and put <YouAskedWidget> from it around ${plan.what} in ${plan.host ?? plan.hostHint}:\n\n${source.replace(/\bFeatureRequests\b/g, "YouAskedWidget")}`);
    return true;
  }
  const fresh = !exists(path.join(cwd, compRel));
  const wrote = writeNew(cwd, compRel, source, changes);
  if (!fresh && !wrote && identity) {
    manual.push(`${compRel} already exists with different contents, so I left it. Make sure it wraps your app in <YouAsked appKey="${key}">. Reference:\n\n${source}`);
  }

  const specifierFor = (/** @type {string} */ host) => specifier(cwd, path.join(cwd, host), compRel.replace(/\.\w+$/, ""));
  const wrap = (/** @type {Pick<typeof plan, "host" | "targets" | "what" | "hostHint">} */ { host, targets, what, hostHint }) => {
    // Next.js works without a pages/_app, and this one only adds the widget to what it does by itself.
    const made = !host && what === ONE_PAGE && newPagesApp(cwd, ext);
    if (made) {
      writeNew(cwd, made, pagesAppFile(specifierFor(made), ext === "tsx"), changes);
      return;
    }
    const wrapped = (/** @type {string} */ code) => {
      if (/<FeatureRequests[\s>]/.test(quietCode(code))) return code;
      // One clear place, or else everything the app starts with.
      const next = targets.map((t) => wrapOnce(code, t)).find((w) => w !== null) ?? (what === "<App />" ? wrapRendered(code) : null);
      return next === null ? null : addImport(next, `import { FeatureRequests } from "${specifierFor(/** @type {string} */ (host))}";`);
    };
    if (host && editFile(cwd, host, wrapped, changes)) return;
    if (host) warn(`Couldn't safely edit ${host} (expected exactly one place to wrap).`);
    else warn(exists(path.join(cwd, hostHint)) ? "Which of them should have it is up to you." : `Couldn't find ${hostHint}.`);
    manual.push(
      `In ${host ?? hostHint}, import FeatureRequests from ${compRel.replace(/\.\w+$/, "")} and wrap ${what} in <FeatureRequests>:\n\nimport { FeatureRequests } from "${specifierFor(host ?? (kind === "react" ? "src/index.js" : hostHint))}";\n\n<FeatureRequests>\n  ${what}\n</FeatureRequests>`,
    );
  };
  wrap(plan);
  // An app halfway between Next's two routers has pages in both, and neither shows what wraps the other.
  if (kind === "next-app" && pagesBeside(cwd)) wrap(pagesPlan(cwd));
  return true;
}

/** How far up the launcher sits so that it clears the tabs at the bottom, or "" without any. Android's native bar is taller. */
function aboveTabs(/** @type {Project} */ p) {
  const code = sources(p.cwd, false).map((f) => f.text);
  if (code.some((t) => /<NativeTabs\b|createNativeBottomTabNavigator/.test(t))) return 'Platform.OS === "android" ? 92 : 60';
  return code.some((t) => /<Tabs\b|createBottomTabNavigator/.test(t)) ? "60" : "";
}

/** Expo: a FeatureRequests wrapper, and the app's root inside it. */
function addExpoProvider(/** @type {Project} */ p, { key, floating, api, look, changes, manual, wiring }) {
  const dir = exists(path.join(p.cwd, "src")) ? "src/components" : "components";
  const rel = `${dir}/FeatureRequests.${p.ts ? "tsx" : "jsx"}`;
  const names = ["app/_layout", "src/app/_layout", "App", "src/App"];
  const layout = firstExisting(p.cwd, names.flatMap((n) => ["tsx", "jsx", "js"].map((e) => `${n}.${e}`)));
  if (alreadyIn(wiring, exists(path.join(p.cwd, rel)) ? layout : null, changes)) return;
  const props = [`appKey={${p.keyExpr} || "${key}"}`, `trigger="${floating ? "floating" : "none"}"`];
  const offset = floating ? aboveTabs(p) : "";
  if (offset) props.push(`offset={${offset}}`);
  if (api) props.push(`apiUrl={${p.apiExpr} || "${api}"}`);
  const accent = accentFrom(p, look);
  if (accent) props.push(`appearance={{ accent: ${JSON.stringify(accent)} }}`);
  const typed = p.ts ? ": { children: React.ReactNode }" : "";
  const source = `${offset.includes("Platform") ? 'import { Platform } from "react-native";\n' : ""}import { YouAsked } from "@youasked/react-native";

// Feature requests: people ask and vote inside the app, and hear when what they asked for ships.
// The key is made to be public. It's written here so store builds have it too, where .env.local never goes.
export function FeatureRequests({ children }${typed}) {
  return <YouAsked ${props.join(" ")}>{children}</YouAsked>;
}
`;
  if (wiring.theirs.length) {
    warn(`Your project has a FeatureRequests of its own, in ${wiring.theirs[0]}, so I haven't touched your code.`);
    manual.push(`Save this as ${dir}/YouAskedWidget.${p.ts ? "tsx" : "jsx"}, and put <YouAskedWidget> from it around what ${layout ?? "your root component"} returns:\n\n${source.replace(/\bFeatureRequests\b/g, "YouAskedWidget")}`);
    return;
  }
  writeNew(p.cwd, rel, source, changes);
  const line = `import { FeatureRequests } from "${specifier(p.cwd, path.join(p.cwd, layout ?? "App.js"), rel.replace(/\.\w+$/, ""))}";`;
  const wrap = (/** @type {string} */ code) => {
    const wrapped = wrapRoot(code);
    return wrapped === null || wrapped === code ? wrapped : addImport(wrapped, line);
  };
  if (layout && editFile(p.cwd, layout, wrap, changes)) return;
  if (layout) warn(`Couldn't safely edit ${layout}.`);
  manual.push(`Wrap your root ${layout ? `in ${layout}` : "component"} so every screen can open the sheet:\n\n${line}\n\n<FeatureRequests>\n  {/* your navigator */}\n</FeatureRequests>`);
}

function addIdentityRoute(/** @type {Project} */ p, changes, /** @type {import("./auth.js").Auth | null} */ auth) {
  const ext = p.ts ? "ts" : "js";
  if (p.kind === "next-app") {
    const root = p.src ? "src/app" : "app";
    const rel = `${root}/api/youasked/identity/route.${ext}`;
    const from = auth?.file ? specifier(p.cwd, path.join(p.cwd, rel), auth.file) : "";
    writeNew(p.cwd, rel, identityRouteApp(p.ts, auth, from), changes);
    if (auth) {
      const how = `recognised through ${auth.name}${auth.file ? ` (${auth.file})` : ""}`;
      if (mode.dry) say(`  Signed-in people would be ${how}`);
      else ok(`Signed-in people are ${how}`);
      return;
    }
  } else {
    const root = p.src ? "src/pages" : "pages";
    writeNew(p.cwd, `${root}/api/youasked/identity.${ext}`, identityRoutePages(p.ts), changes);
  }
  warn(`Open the new identity route and fill in getCurrentUser(). Until then everyone is anonymous.`);
}

function addFeedbackPage(/** @type {Project} */ p, changes, /** @type {string[]} */ manual) {
  const ext = p.ts ? "tsx" : "jsx";
  if (p.kind === "next-app") {
    writeNew(p.cwd, `${p.src ? "src/app" : "app"}/feedback/page.${ext}`, feedbackPageApp, changes);
  } else if (p.kind === "next-pages") {
    writeNew(p.cwd, `${p.src ? "src/pages" : "pages"}/feedback.${ext}`, feedbackPagePages, changes);
  } else {
    manual.push(`Add a page (e.g. at /feedback in your router) that renders the whole board:\n\nimport { FeatureBoard } from "@youasked/react";\n\n<FeatureBoard />`);
  }
}

/** The same start in an app that also runs on the Mac, where the package isn't there. */
const IOS_ONLY = (/** @type {string} */ configure) => `#if os(iOS)
import YouAsked
#endif

@main struct MyApp: App {
    init() {
        #if os(iOS)
        ${configure}
        #endif
    }
    var body: some Scene {
        WindowGroup {
            ContentView()
                #if os(iOS)
                .youAsked()
                #endif
        }
    }
}`;

/** Native iOS and Android: the publishable key is safe in the app; the secret stays on your server. */
function printNative(/** @type {Project} */ p, /** @type {{ key: string, api: string, changes: import("./files.js").Changes, manual: string[], wiring: import("./wiring.js").Wiring, packaged: boolean }} */ { key, api, changes, manual, wiring, packaged }) {
  if (p.kind === "ios") {
    const configure = `YouAsked.configure(appKey: "${key}"${api ? `, apiURL: URL(string: "${api}")!` : ""})`;
    if (wiring.own.length) ok(`It's already in ${bold(wiring.own[0])}`);
    else if (!packaged || !startInApp(p.cwd, configure, changes)) {
      const shared = sharedStart(p.cwd);
      const them = shared ? some(shared.names, 3) : "";
      if (shared) say(`  ${bold(shared.rel)} is part of ${them} too, which ${shared.names.length > 1 ? "don't" : "doesn't"} have the package. So I haven't touched it.`);
      say(`  ${dim("These lines are for you. They're in the list at the end.")}`);
      const plain = `import YouAsked\n\n@main struct MyApp: App {\n    init() { ${configure} }\n    var body: some Scene {\n        WindowGroup { ContentView().youAsked() }\n    }\n}`;
      const root = "Configure once and add the modifier to your root view";
      manual.push(
        isUIKit(p.cwd)
          ? `Configure once in application(_:didFinishLaunchingWithOptions:), and open it from a button:\n\nimport SwiftUI\nimport YouAsked\n\n${configure}\n\n// in a view controller\npresent(UIHostingController(rootView: YAFeatureBoard()), animated: true)`
          : shared && !shared.apps
            ? `${root}. These lines have to stay out of ${them}: put them between #if and #endif with a condition of your own, or in a file that only your app has.\n\n${plain}`
            : `${root}${shared ? `. The #if keeps it out of ${them}` : ""}:\n\n${shared || alsoOn(p.cwd).length ? IOS_ONLY(configure) : plain}`,
      );
    }
    manual.push(
      `Put entry points where people already look: YARequestButton(.row) in settings, YARequestButton(.icon) in a toolbar, YAFeatureCard() on a home screen, YAAskAbout(topic: "charts") next to a feature. Or YouAsked.open() from any button.`,
      `If people sign in, sign their id on your server with ${p.secretVar} (never in the app) and call YouAsked.identify(user:signature:). See https://youasked.dev/docs/ios`,
    );
  } else {
    manual.push(
      `Configure once in Application.onCreate, and wrap your UI:\n\nYouAsked.configure(this, appKey = "${key}"${api ? `, apiUrl = "${api}"` : ""})\n\nsetContent {\n    YouAskedHost {\n        AppContent()\n    }\n}`,
      `Put entry points where people already look: RequestButton(variant = Row) in settings, FeatureCard() on a home screen, AskAbout(topic = "charts") next to a feature. Or YouAsked.open() from any button.`,
      `If people sign in, sign their id on your server with ${p.secretVar} (never in the app) and call YouAsked.identify(user, signature). See https://youasked.dev/docs/android`,
    );
  }
  manual.push(`Keep the secret key (${p.secretVar}, saved in ${p.envFile} when there is one) on your server. Never ship it in the app.`);
}

/** A Vue, Svelte, Angular, Nuxt or Astro app whose starting file we couldn't find or read, or Next.js with an older React. */
function printWeb(/** @type {Project} */ p, /** @type {import("./wire.js").How} */ { key, accent, api, manual }) {
  const where = { Nuxt: "a client plugin (plugins/youasked.client.ts)", Angular: "src/main.ts", SvelteKit: "src/hooks.client.ts", Astro: "a <script> in your base layout" }[p.label] ?? "the file that starts your app, like src/main.ts";
  const extra = `${accent ? `, appearance: { accent: ${JSON.stringify(accent)} }` : ""}${api ? `, apiUrl: ${JSON.stringify(api)}` : ""}`;
  const call = `youasked.init({ appKey: "${key}", label: "Ask us"${extra} });`;
  manual.push(
    p.label.startsWith("Next.js")
      ? `Start it in your pages/_app, inside the component. The key in it is made to be public:\n\nuseEffect(() => {\n  import("@youasked/js").then(({ default: youasked }) => {\n    ${call}\n  });\n}, []);`
      : `Start it in ${where}. The key in it is made to be public:\n\nimport youasked from "@youasked/js";\n\n${call}`,
  );
}

const ELEMENTS = `<a href="#" data-youasked-open>Request a feature</a>\n<youasked-feature-card limit="3"></youasked-feature-card>`;

/** What's left on a Vue, Svelte, Angular, Nuxt or Astro app: things that depend on its screens and its server. */
function sayWeb(/** @type {Project} */ p, /** @type {string[]} */ manual) {
  const vue = p.label === "Vue" || p.label === "Nuxt";
  manual.push(`Want it inside a page or a menu too? These work anywhere in your markup:\n\n${ELEMENTS}`);
  if (vue) manual.push(`Using those elements? Tell Vue they're custom ones, in ${p.label === "Nuxt" ? "nuxt.config, under vue.compilerOptions" : "vite.config"}:\n\n${p.label === "Nuxt" ? "" : "vue({ template: { compilerOptions: { "}isCustomElement: (tag) => tag.startsWith("youasked-")${p.label === "Nuxt" ? "" : " } } })"}`);
  if (p.label === "Angular") manual.push("Using those elements? Add CUSTOM_ELEMENTS_SCHEMA to the schemas of the components they're in.");
  manual.push("If people sign in, sign their id on your server and pass it in: youasked.identify({ id: user.id }, signature). See https://youasked.dev/docs/identity");
}

/** Sites whose pages are the same for everybody, so nobody signs in on them. */
const SAME_FOR_ALL = ["html", "jekyll", "hugo", "eleventy", "extension"];

function saySite(/** @type {Project} */ p, /** @type {string[]} */ manual) {
  const id = p.site?.id ?? "";
  if (id === "extension") return;
  if (!SAME_FOR_ALL.includes(id)) {
    const own = ["django", "rails", "laravel", "flask", "phoenix", "express", "php", "wordpress"].includes(id) ? id : "server-pages";
    manual.push(`If people sign in, say who they are in the same tag, signed by your server. Then their votes follow them and nobody can vote as someone else. The lines for ${p.label}: https://youasked.dev/docs/identity#${own}`);
  }
  if (id === "wordpress") manual.push("Is the theme somebody else's? Its next update undoes this. Keep these lines in a child theme instead, or in a plugin that adds code to every page.");
  manual.push(`Want it inside a page or a menu too? These work anywhere on your pages:\n\n${ELEMENTS}`);
}
