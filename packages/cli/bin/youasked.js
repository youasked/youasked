#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { connectCommand } from "../src/connect.js";
import { doctor, openDashboard } from "../src/doctor.js";
import { init } from "../src/init.js";
import { bold, cyan, dim, say } from "../src/ui.js";
import { wake } from "../src/wake.js";
import { watch } from "../src/watch.js";

const VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

const HELP = `
${bold("youasked")} ${dim(`v${VERSION}`)}  feature requests your users can vote on

${bold("Usage")}
  npx youasked ${cyan("init")}      add YouAsked to this project, whatever it's made with
  npx youasked ${cyan("watch")}     when someone writes in, your coding agent drafts a reply for you to check
  npx youasked ${cyan("wake")}      the same with your computer off: starts your Claude agent in the cloud (--off to stop)
  npx youasked ${cyan("connect")}   save the app's secret key here, by tapping Connect in your browser
  npx youasked ${cyan("doctor")}    check the keys, the code and the connection (--send also sends a test request and removes it)
  npx youasked ${cyan("open")}      print your dashboard URL

${bold("Options for init")}
  --yes, -y          answer every question with its default (floating launcher; signed-in users if we recognise your auth)
  --dry-run          show what it would send and change, and stop there
  --keys-only        create the app and save its keys, without touching your code
  --name "My App"    the app's name (default: from the project or its folder)
  --readers <who>    who can read what people write: only-you (default) or everyone, a shared list they can vote on
  --no-install       don't install a package
  --key ya_pub_…     use an app you already have, instead of creating one (your browser opens once for its secret key)
  --secret ya_sec_…  its secret key, if you'd rather pass it yourself
  --api <url>        use a different API server

${bold("Works in")}
  ${dim("Next.js, React, Vite, Remix, Vue, Nuxt, Svelte, Angular, Astro, Expo, React Native, SwiftUI, Django, Rails, Laravel, Phoenix,")}
  ${dim("Flask, FastAPI, Express, ASP.NET, Spring Boot, Go, PHP, WordPress, Jekyll, Hugo, plain HTML. Kotlin gets the steps to follow.")}

${bold("Options for watch")}
  --agent codex      use Codex (the default is Claude Code)
  --since 3d         also look at messages from the last 3 days (default 24h)
  --once             handle what is waiting, then stop

${dim("init makes a free test app: no account, email or card. It sends the app's name, who can read what people write, the kind of project")}
${dim("and which tool ran it, and nothing about your code. The app answers on localhost only until somebody claims it. Guide: https://youasked.dev/install")}
`;

/** @returns {{ command: string | undefined, flags: Record<string, string | boolean> }} */
function parse(/** @type {string[]} */ argv) {
  /** @type {Record<string, string | boolean>} */
  const flags = {};
  /** @type {string[]} */
  const rest = [];
  const valued = new Set(["key", "secret", "api", "agent", "since", "name", "readers"]);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-y") flags.yes = true;
    else if (a === "-h") flags.help = true;
    else if (a === "-v") flags.version = true;
    else if (a.startsWith("--")) {
      const [name, inline] = a.slice(2).split(/=(.*)/s);
      const repeatedKey = (name === "key" || name === "secret") && Object.hasOwn(flags, name);
      if (inline !== undefined) flags[name] = inline;
      else if (valued.has(name) && argv[i + 1] && !argv[i + 1].startsWith("-")) flags[name] = argv[++i];
      else flags[name] = true;
      if (repeatedKey) flags[name] = true; // Reject like a missing value instead of taking the last one.
    } else rest.push(a);
  }
  return { command: rest[0], flags };
}

const { command, flags } = parse(process.argv.slice(2));
const cwd = process.cwd();

if (flags.version) say(VERSION);
else if (flags.help || !command || command === "help") say(HELP);
else if (command === "init") await init({ flags, cwd });
else if (command === "watch") await watch({ flags, cwd });
else if (command === "wake") await wake({ flags, cwd });
else if (command === "connect") await connectCommand({ flags, cwd });
else if (command === "doctor") await doctor({ flags, cwd });
else if (command === "open") await openDashboard({ flags });
else {
  say(`\n  Unknown command "${command}".\n${HELP}`);
  process.exitCode = 1;
}
