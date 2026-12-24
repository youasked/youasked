// Connects this folder to an app: the browser asks, someone taps Connect, and the key lands in the project's env file.
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { DEFAULT_API } from "./api.js";
import { detect, ensureIgnored, homeEnvFor, inGit, markFolder, readEnv, shown, upsertEnv } from "./project.js";
import { bad, bold, cyan, dim, ok, say, warn } from "./ui.js";
import { envFileOf, findWiring } from "./wiring.js";

const SECRET = "YOUASKED_SECRET_KEY";

/**
 * How long to wait for someone to tap Connect. A person at a terminal can take their time. Coding agents stop a
 * command after about two minutes and only see what it said once it ends, so there it gives up sooner and says so.
 */
const waitMs = () => (process.stdin.isTTY ? 10 * 60_000 : 90_000);

/** Is there a browser here that could reach this computer? Not in CI, over SSH, or on a Linux box without a screen. */
export function canConnect(/** @type {Record<string, string | undefined>} */ env = process.env, platform = process.platform) {
  return !env.CI && !env.SSH_CONNECTION && (platform !== "linux" || Boolean(env.DISPLAY || env.WAYLAND_DISPLAY || env.WSL_DISTRO_NAME));
}

/** The dashboard that goes with this API, or "" when it can't be reached. Self-hosted servers have their own. */
const dashboardOf = (/** @type {string} */ api) =>
  fetch(`${api}/v1/cli`, { signal: AbortSignal.timeout(15_000) })
    .then(async (r) => (r.ok ? String(/** @type {any} */ (await r.json()).dashboard).replace(/\/$/, "") : ""))
    .catch(() => "");

/** Opens the default browser. Nothing goes through a shell, and a machine without a browser just uses the printed link. */
export function openBrowser(/** @type {string} */ url) {
  if (process.env.YOUASKED_NO_BROWSER) return;
  /** @type {[string, string[]]} */
  const [cmd, args] = process.platform === "darwin" ? ["open", [url]] : process.platform === "win32" ? ["rundll32", ["url.dll,FileProtocolHandler", url]] : ["xdg-open", [url]];
  const p = spawn(cmd, args, { stdio: "ignore", detached: true });
  p.on("error", () => {});
  p.unref();
}

const page = (/** @type {string} */ title, /** @type {string} */ text) =>
  `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><body style="font:16px/1.5 system-ui;display:grid;place-content:center;min-height:90vh;text-align:center;padding:24px"><h1 style="font-size:22px;margin:0 0 6px">${title}</h1><p style="margin:0;color:#667">${text}</p>`;

/**
 * @param {{ api: string, dashboard: string, cwd: string, file?: string, publicKey?: string, keyVar?: string, only?: boolean, signal?: AbortSignal, from?: "watch" | "init" }} opts
 *   only: it has to be the app `publicKey` belongs to, because this project already uses that key. file: "" for a file in
 *   the home folder, named after the app that gets picked. The publishable key goes in there too, as `keyVar`.
 * @returns {Promise<string>} the secret key
 */
export async function connect({ api, dashboard, cwd, file = ".env.local", publicKey = "", keyVar = "YOUASKED_KEY", only = false, signal, from = "watch" }) {
  if (inGit(cwd, file)) {
    throw new Error(`${file} is committed to git here, so I won't save a key in it. Put ${SECRET} in an env file that git ignores.`);
  }
  const again = from === "init" ? `Run ${cyan("npx youasked connect")} when you're at this computer.` : "Run this again when you're ready.";
  const state = crypto.randomBytes(24).toString("base64url");
  const verifier = crypto.randomBytes(32).toString("base64url");
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");

  /** @type {(v: { key: string, name: string, app: string }) => void} */
  let done;
  /** @type {(e: Error) => void} */
  let stop;
  const result = /** @type {Promise<{ key: string, name: string, app: string }>} */ (new Promise((a, b) => ((done = a), (stop = b))));
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const reply = (/** @type {number} */ status, /** @type {string} */ title, /** @type {string} */ text) => res.writeHead(status, { "content-type": "text/html; charset=utf-8", connection: "close" }).end(page(title, text));
    if (req.method !== "GET" || url.pathname !== "/done" || url.searchParams.get("state") !== state) return reply(404, "Not found", "This page only works right after you tap Connect.");
    const code = url.searchParams.get("code");
    if (!code) {
      reply(200, "Not connected", "You can close this tab.");
      return stop(new Error(`Not connected. ${again}`));
    }
    /** @type {any} */
    let body;
    try {
      const r = await fetch(`${api}/v1/cli/token`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code, verifier }), signal: AbortSignal.timeout(20_000) });
      body = await r.json().catch(() => ({}));
      if (!r.ok || !String(body.secretKey).startsWith("ya_sec_")) throw new Error();
    } catch {
      reply(502, "That didn't work", "Go back to your terminal and run the command again.");
      return stop(new Error(`Couldn't finish connecting. ${again}`));
    }
    const name = String(body.app.name).replace(/[\u0000-\u001f\u007f-\u009f]/g, "");
    if (only && body.app.publicKey && body.app.publicKey !== publicKey) {
      reply(200, "That's a different app", "This project uses another app's key. Go back to your terminal and try again.");
      return stop(new Error(`${name} isn't the app this project uses. Nothing was saved. Run ${cyan("npx youasked connect")} and pick the right one.`));
    }
    res.writeHead(302, { location: `${dashboard}/a/${encodeURIComponent(body.app.id)}/${from === "init" ? "install" : "today"}`, connection: "close" }).end();
    done({ key: body.secretKey, name, app: String(body.app.publicKey ?? "") });
  });
  await /** @type {Promise<void>} */ (new Promise((a, b) => (server.once("error", b), server.listen(0, "127.0.0.1", () => a()))));
  const { port } = /** @type {import("node:net").AddressInfo} */ (server.address());
  const q = new URLSearchParams({ port: String(port), state, challenge, folder: path.basename(cwd).slice(0, 60), file: file ? shown(file) : "~/.config/youasked", ...(publicKey ? { app: publicKey.replace(/^ya_pub_/, "") } : {}), ...(from === "init" ? { for: "init" } : {}) });
  const link = `${dashboard}/connect-cli?${q}`;
  say(from === "init" ? `  Opening your browser to save the app's secret key here. Tap Connect.` : `  This folder isn't connected to YouAsked yet. Opening your browser: pick the app and tap Connect.`);
  say(`  ${dim("If it didn't open:")} ${cyan(link)}\n`);
  openBrowser(link);
  const ms = waitMs();
  const timer = setTimeout(() => stop(new Error(`Nobody tapped Connect in ${ms >= 120_000 ? `${ms / 60_000} minutes` : `${ms / 1000} seconds`}. ${again}`)), ms);
  const quit = () => stop(new Error("Stopped."));
  signal?.addEventListener("abort", quit, { once: true });
  try {
    const { key, name, app } = await result;
    const pub = app || publicKey;
    // A server of an earlier version doesn't say which app it is. Then the file is named after the folder.
    const to = file || homeEnvFor(pub || `folder-${crypto.createHash("sha256").update(cwd).digest("hex").slice(0, 12)}`);
    const outside = path.isAbsolute(to);
    if (outside) fs.mkdirSync(path.dirname(to), { recursive: true, mode: 0o700 });
    else ensureIgnored(cwd, to);
    upsertEnv(path.resolve(cwd, to), { ...(outside && pub ? { [keyVar]: pub } : {}), [SECRET]: key });
    if (outside) markFolder(to, cwd);
    ok(`Connected to ${name}. The key is in ${shown(to)}, ${outside ? "outside this folder" : "which git ignores"}.\n`);
    return key;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", quit);
    server.close();
  }
}

/** `youasked connect`: saves the app's secret key in this project, for signed-in users, `doctor --send` and your agent. */
export async function connectCommand({ flags, cwd }) {
  const api = String(flags.api || process.env.YOUASKED_API_URL || DEFAULT_API).replace(/\/$/, "");
  const project = detect(cwd);
  const file = project ? envFileOf(project) : ".env.local";
  say(`\n${bold("YouAsked")} ${dim("· connect this folder")}`);
  try {
    if (!file) throw new Error(`The widget isn't here yet. Run ${cyan("npx youasked init")} first.`);
    if (findKey([cwd])) return ok(`This folder already has a secret key. ${cyan("npx youasked doctor")} checks it.\n`);
    if (!canConnect()) throw new Error(`No browser here. Make a key on the app's Install page and put it in ${shown(file)} as ${SECRET}. Keep it out of git.`);
    const dashboard = await dashboardOf(api);
    if (!dashboard) throw new Error(`Couldn't reach ${api}. Check your connection and try again.`);
    const publicKey = findPublicKey([cwd], ENV_FILES);
    await connect({ api, dashboard, cwd, file, publicKey, keyVar: project?.keyVar, only: Boolean(publicKey), from: "init" });
  } catch (err) {
    bad(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  }
}

/**
 * The last step of `init --key ya_pub_…`: the dashboard hands over the publishable key only, so ask for the other one in
 * the browser. Never fails the setup, because the widget works without it.
 * @param {{ api: string, cwd: string, file: string, publicKey: string }} opts
 * @returns {Promise<string>} the secret key, or "" when nobody was there to tap Connect
 */
export async function secretFor({ api, cwd, file, publicKey }) {
  const fine = "The widget works without it. Signed-in users and your agent need it.";
  const dashboard = canConnect() ? await dashboardOf(api) : "";
  if (!dashboard) {
    say(`  No secret key saved, because there's no browser here to ask in. ${fine}`);
    say(`  Make one on the app's Install page and put it in ${file} as ${SECRET}, or run ${cyan("npx youasked connect")} on your own computer.`);
    return "";
  }
  try {
    return await connect({ api, dashboard, cwd, file, publicKey, only: true, from: "init" });
  } catch (err) {
    warn(err instanceof Error ? err.message : String(err));
    say(`    ${dim(fine)}`);
    return "";
  }
}

/** The app's public key, if this project already has the widget: it tells the dashboard which app to suggest. */
export function findPublicKey(/** @type {string[]} */ dirs, /** @type {string[]} */ files) {
  for (const d of dirs) for (const f of files) for (const v of Object.values(readEnv(path.join(d, f)))) if (/^ya_pub_\w+$/.test(v)) return v;
  for (const p of dirs.map(detect)) {
    const [written] = p ? findWiring(p).keys : [];
    if (written) return written;
  }
}

const ENV_FILES = [".env.local", ".env", ".env.development.local", ".env.development", ".dev.vars"];

function findKey(/** @type {string[]} */ dirs) {
  if (process.env.YOUASKED_SECRET_KEY) return process.env.YOUASKED_SECRET_KEY;
  for (const d of dirs) for (const f of ENV_FILES) {
    const v = readEnv(path.join(d, f)).YOUASKED_SECRET_KEY;
    if (v) return v;
  }
  for (const p of dirs.map(detect)) {
    const outside = p?.open && envFileOf(p);
    const v = outside && readEnv(path.resolve(p.cwd, outside)).YOUASKED_SECRET_KEY;
    if (v) return v;
  }
  return "";
}

/**
 * This project's secret key, asking in the browser when there isn't one yet.
 * @param {{ api: string, cwd: string, root: string, signal: AbortSignal }} opts
 */
export async function projectKey({ api, cwd, root, signal }) {
  const dashboard = await dashboardOf(api);
  const key = findKey([cwd, root]);
  if (key.startsWith("ya_sec_")) return { key, dashboard };
  if (key) throw new Error("YOUASKED_SECRET_KEY in this project isn't a YouAsked secret key. They start with ya_sec_. Remove that line and run this again to connect.");
  if (process.env.CI) throw new Error("No YOUASKED_SECRET_KEY here. Set it as an environment variable.");
  if (!dashboard) throw new Error(`Couldn't reach ${api}. Check your connection and try again.`);
  const p = detect(cwd);
  const file = p?.open ? envFileOf(p) : ".env.local";
  return { key: await connect({ api, dashboard, cwd, file, publicKey: findPublicKey([cwd, root], ENV_FILES), keyVar: p?.keyVar, signal }), dashboard };
}
