// `youasked watch`: waits for messages from your users and has your own coding agent draft a reply to each.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { AGENTS, hasAgent, headOf, knownSecrets, leaks, promptFor, repoRoot, runAgent, snapshot } from "./agents.js";
import { DEFAULT_API } from "./api.js";
import { connect, findPublicKey } from "./connect.js";
import { readEnv } from "./project.js";
import { bad, bold, cyan, dim, green, ok, say, warn } from "./ui.js";

const POLL_MS = 20_000;
/** A stop for a burst of messages, so one busy hour can't use up the plan. */
const MAX_PER_HOUR = 12;
const ENV_FILES = [".env.local", ".env", ".env.development.local", ".env.development", ".dev.vars"];

/** User text goes to a terminal: no control characters, one line. */
const plain = (/** @type {unknown} */ s, max = 90) => {
  const t = String(s ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]+/g, " ").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
};

const sleep = (/** @type {number} */ ms, /** @type {AbortSignal} */ signal) =>
  new Promise((r) => {
    const t = setTimeout(r, ms);
    signal.addEventListener("abort", () => (clearTimeout(t), r(null)), { once: true });
  });

/** "3d", "12h" or "2w" in hours. */
export function hoursOf(/** @type {unknown} */ s) {
  const m = /^(\d+)\s*([hdw])$/i.exec(String(s ?? ""));
  return m ? Number(m[1]) * { h: 1, d: 24, w: 168 }[/** @type {"h" | "d" | "w"} */ (m[2].toLowerCase())] : null;
}

function findKey(/** @type {string[]} */ dirs) {
  if (process.env.YOUASKED_SECRET_KEY) return process.env.YOUASKED_SECRET_KEY;
  for (const d of dirs) for (const f of ENV_FILES) {
    const v = readEnv(path.join(d, f)).YOUASKED_SECRET_KEY;
    if (v) return v;
  }
  return "";
}

export async function watch(/** @type {{ flags: Record<string, string | boolean>, cwd: string }} */ { flags, cwd }) {
  const api = String(flags.api || process.env.YOUASKED_API_URL || DEFAULT_API).replace(/\/$/, "");
  const stop = (/** @type {string} */ m) => {
    bad(m);
    process.exitCode = 1;
  };
  say();
  const root = repoRoot(cwd);
  if (!root || !headOf(root)) return stop("Run this inside your app's git repository, with at least one commit. Your agent reads a copy of the last commit.");

  const asked = flags.agent === undefined ? null : String(flags.agent);
  if (asked && !Object.hasOwn(AGENTS, asked)) return stop("--agent can be claude or codex.");
  const id = /** @type {keyof typeof AGENTS} */ (asked ?? "claude");
  if (!hasAgent(id)) {
    return stop(!asked && hasAgent("codex") ? `Claude Code isn't installed here. To use Codex: ${cyan("npx youasked watch --agent codex")}` : `${AGENTS[id].name} isn't installed here. Get it at ${cyan(AGENTS[id].install)}`);
  }
  const since = flags.since === undefined ? 24 : hoursOf(flags.since);
  if (!since) return stop("--since takes hours, days or weeks, like 12h, 3d or 2w.");

  const quit = new AbortController();
  for (const s of /** @type {const} */ (["SIGINT", "SIGTERM"])) process.once(s, () => quit.abort());

  // Self-hosted servers have their own dashboard.
  const dashboard = await fetch(`${api}/v1/cli`, { signal: AbortSignal.timeout(15_000) })
    .then(async (r) => (r.ok ? String(/** @type {any} */ (await r.json()).dashboard).replace(/\/$/, "") : ""))
    .catch(() => "");
  let key = findKey([cwd, root]);
  if (!key.startsWith("ya_sec_")) {
    if (key) return stop("YOUASKED_SECRET_KEY in this project isn't a YouAsked secret key. They start with ya_sec_. Remove that line and run this again to connect.");
    if (process.env.CI) return stop("No YOUASKED_SECRET_KEY here. Set it as an environment variable.");
    if (!dashboard) return stop(`Couldn't reach ${api}. Check your connection and try again.`);
    try {
      key = await connect({ api, dashboard, cwd, publicKey: findPublicKey([cwd, root], ENV_FILES), signal: quit.signal });
    } catch (e) {
      return stop(e instanceof Error ? e.message : String(e));
    }
  }

  const call = async (/** @type {string} */ method, /** @type {string} */ p, /** @type {unknown} */ body = undefined) => {
    const res = await fetch(`${api}/v1/admin${p}`, {
      method,
      headers: { authorization: `Bearer ${key}`, ...(body ? { "content-type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(30_000),
    });
    if (res.status === 401) throw Object.assign(new Error("YouAsked doesn't know this secret key. It may have been replaced. Remove YOUASKED_SECRET_KEY from this project and run this again to reconnect."), { fatal: true });
    if (!res.ok) throw new Error(`YouAsked answered ${res.status}`);
    return /** @type {any} */ (await res.json());
  };

  let app;
  try {
    app = await call("GET", "/app");
  } catch (e) {
    return stop(e instanceof Error && "fatal" in e ? e.message : `Couldn't reach ${api}. Check your connection and try again.`);
  }
  const today = `${dashboard || "https://app.youasked.dev"}/a/${app.id}/today`;

  say(`  ${bold(`Watching ${plain(app.name, 40)}.`)} When someone writes in, ${AGENTS[id].name} finds the likely cause and drafts a reply.`);
  say(`  ${dim("It reads a copy of your last commit and can't change anything. You send every reply.")}`);
  if (id === "codex") say(`  ${dim("Codex can read other files on this computer while it works. Claude Code is kept inside the copy.")}`);
  say(`  ${dim(flags.once ? "Running once." : "Leave this open. Ctrl+C stops it.")}`);

  const secrets = knownSecrets([cwd, root]);
  /** @type {number[]} */
  const runs = [];
  let copy = "";
  let copyOf = "";
  let offline = false;
  let done = 0;
  let toldLimit = false;
  try {
    while (!quit.signal.aborted) {
      while (runs.length && runs[0] < Date.now() - 3_600_000) runs.shift();
      if (runs.length >= MAX_PER_HOUR) {
        if (!toldLimit) warn(`${MAX_PER_HOUR} messages in an hour. Taking a break so this doesn't use up your plan.`);
        toldLimit = true;
        if (flags.once) break;
        await sleep(60_000, quit.signal);
        continue;
      }
      toldLimit = false;
      let job;
      try {
        ({ job } = await call("POST", "/agent/claim", { agent: id, sinceHours: since }));
        if (offline) ok("Back online.");
        offline = false;
      } catch (e) {
        if (e instanceof Error && "fatal" in e) return stop(e.message);
        if (flags.once) return stop("Couldn't reach YouAsked. Try again in a minute.");
        if (!offline) warn("Can't reach YouAsked right now. I'll keep trying.");
        offline = true;
        await sleep(POLL_MS, quit.signal);
        continue;
      }
      if (!job) {
        if (flags.once) break;
        await sleep(POLL_MS, quit.signal);
        continue;
      }
      runs.push(Date.now());
      const r = job.request;
      const lastWords = r.messages.filter((/** @type {any} */ m) => !m.team).at(-1)?.body || r.body || r.title;
      say(`\n  ${bold(plain(r.from ?? "Someone", 40))} ${dim(r.ref)}`);
      say(`  “${plain(lastWords, 160)}”`);
      say(`  ${dim("Reading your code…")}`);
      try {
        const head = /** @type {string} */ (headOf(root));
        if (head !== copyOf) {
          if (copy) fs.rmSync(copy, { recursive: true, force: true });
          copy = await snapshot(root);
          copyOf = head;
        }
        const images = await saveImages(api, r.images, copy);
        const draft = await runAgent({ id, dir: copy, prompt: promptFor(job, images, `message-${crypto.randomBytes(6).toString("hex")}`), signal: quit.signal });
        if (leaks(`${draft.reply}\n${draft.cause}\n${draft.files.join("\n")}`, secrets)) throw new Error("The draft had something in it that looks like a key, so I threw it away. Read this message yourself before you answer.");
        const out = await call("POST", "/agent/finish", { job: job.id, ...draft });
        done++;
        if (draft.cause) say(`  ${green("✓")} ${plain(draft.cause, 400)}`);
        say(out.stale ? `  ${dim("They wrote again while I was reading, so I'll look at the new message.")}` : draft.reply ? `  ${green("✓")} Reply ready for you to check: ${cyan(today)}` : `  ${green("✓")} Nothing to send. See it here: ${cyan(today)}`);
      } catch (e) {
        await call("POST", "/agent/fail", { job: job.id }).catch(() => {});
        if (quit.signal.aborted) break;
        bad(`No draft for this one. ${plain(e instanceof Error ? e.message : e, 240)}`);
      }
    }
  } finally {
    if (copy) fs.rmSync(copy, { recursive: true, force: true });
  }
  if (flags.once && !done) say(`\n  ${dim("No new messages waiting.")}`);
  say(flags.once ? "" : `\n  Stopped. New messages will wait in YouAsked.\n`);
}

/** Screenshots people attached, saved inside the copy so the agent can look at them. Only from the YouAsked API. */
async function saveImages(/** @type {string} */ api, /** @type {string[]} */ urls, /** @type {string} */ dir) {
  const out = [];
  for (const url of urls ?? []) {
    try {
      if (new URL(url).origin !== new URL(api).origin) continue;
      const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
      const ext = /** @type {Record<string, string>} */ ({ "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" })[(res.headers.get("content-type") ?? "").split(";")[0]];
      if (!res.ok || !ext) continue;
      const name = `youasked-screenshot-${crypto.randomBytes(4).toString("hex")}.${ext}`;
      fs.writeFileSync(path.join(dir, name), Buffer.from(await res.arrayBuffer()));
      out.push(name);
    } catch {
      /* a missing screenshot shouldn't stop the reply */
    }
  }
  return out;
}
