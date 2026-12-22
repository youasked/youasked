// Connects this folder to an app: the browser asks, someone taps Connect, and the key lands in .env.local.
import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import http from "node:http";
import path from "node:path";
import { ensureIgnored, readEnv, upsertEnv } from "./project.js";
import { cyan, dim, ok, say } from "./ui.js";

const FILE = ".env.local";
const WAIT_MS = 10 * 60_000;

/** Opens the default browser. Nothing goes through a shell, and a machine without a browser just uses the printed link. */
function openBrowser(/** @type {string} */ url) {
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
 * @param {{ api: string, dashboard: string, cwd: string, publicKey?: string, signal: AbortSignal }} opts
 * @returns {Promise<string>} the secret key
 */
export async function connect({ api, dashboard, cwd, publicKey, signal }) {
  if (spawnSync("git", ["ls-files", "--error-unmatch", FILE], { cwd, stdio: "ignore" }).status === 0) {
    throw new Error(`${FILE} is committed to git here, so I won't save a key in it. Put YOUASKED_SECRET_KEY in an env file that git ignores.`);
  }
  const state = crypto.randomBytes(24).toString("base64url");
  const verifier = crypto.randomBytes(32).toString("base64url");
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");

  /** @type {(v: { key: string, name: string }) => void} */
  let done;
  /** @type {(e: Error) => void} */
  let stop;
  const result = /** @type {Promise<{ key: string, name: string }>} */ (new Promise((a, b) => ((done = a), (stop = b))));
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const reply = (/** @type {number} */ status, /** @type {string} */ title, /** @type {string} */ text) => res.writeHead(status, { "content-type": "text/html; charset=utf-8", connection: "close" }).end(page(title, text));
    if (req.method !== "GET" || url.pathname !== "/done" || url.searchParams.get("state") !== state) return reply(404, "Not found", "This page only works right after you tap Connect.");
    const code = url.searchParams.get("code");
    if (!code) {
      reply(200, "Not connected", "You can close this tab.");
      return stop(new Error("Not connected. Run this again when you're ready."));
    }
    try {
      const r = await fetch(`${api}/v1/cli/token`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code, verifier }), signal: AbortSignal.timeout(20_000) });
      const body = /** @type {any} */ (await r.json().catch(() => ({})));
      if (!r.ok || !String(body.secretKey).startsWith("ya_sec_")) throw new Error();
      res.writeHead(302, { location: `${dashboard}/a/${encodeURIComponent(body.app.id)}/today`, connection: "close" }).end();
      done({ key: body.secretKey, name: String(body.app.name) });
    } catch {
      reply(502, "That didn't work", "Go back to your terminal and run the command again.");
      stop(new Error("Couldn't finish connecting. Run this again."));
    }
  });
  await /** @type {Promise<void>} */ (new Promise((a, b) => (server.once("error", b), server.listen(0, "127.0.0.1", () => a()))));
  const { port } = /** @type {import("node:net").AddressInfo} */ (server.address());
  const q = new URLSearchParams({ port: String(port), state, challenge, folder: path.basename(cwd).slice(0, 60), ...(publicKey ? { app: publicKey.replace(/^ya_pub_/, "") } : {}) });
  const link = `${dashboard}/connect-cli?${q}`;
  say(`  This folder isn't connected to YouAsked yet. Opening your browser: pick the app and tap Connect.`);
  say(`  ${dim("If it didn't open:")} ${cyan(link)}\n`);
  openBrowser(link);
  const timer = setTimeout(() => stop(new Error("Nobody tapped Connect for 10 minutes. Run this again when you're ready.")), WAIT_MS);
  const quit = () => stop(new Error("Stopped."));
  signal.addEventListener("abort", quit, { once: true });
  try {
    const { key, name } = await result;
    ensureIgnored(cwd, FILE);
    upsertEnv(path.join(cwd, FILE), { YOUASKED_SECRET_KEY: key });
    ok(`Connected to ${name.replace(/[\u0000-\u001f\u007f-\u009f]/g, "")}. The key is in ${FILE}, which git ignores.\n`);
    return key;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", quit);
    server.close();
  }
}

/** The app's public key, if this project already has the widget: it tells the dashboard which app to suggest. */
export function findPublicKey(/** @type {string[]} */ dirs, /** @type {string[]} */ files) {
  for (const d of dirs) for (const f of files) for (const v of Object.values(readEnv(path.join(d, f)))) if (/^ya_pub_\w+$/.test(v)) return v;
  return undefined;
}
