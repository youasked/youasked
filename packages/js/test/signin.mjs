// Does our server hear who is signed in? Opens three small pages in a real browser, with the script as people paste it, and
// a pretend API that notes who each call was from. Run: node test/signin.mjs. Needs Chrome (set CHROME to use another path).
import { build } from "esbuild";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
const require = createRequire(import.meta.url);
const compat = require.resolve("preact/compat");
const here = (p) => new URL(p, import.meta.url).pathname;

const made = await build({
  entryPoints: [here("../src/script.ts")], bundle: true, write: false, format: "iife", target: "es2019", jsx: "automatic", jsxImportSource: "preact", logLevel: "error",
  alias: { "@youasked/react": here("../../react/src/index.ts"), react: compat, "react-dom": compat, "react-dom/client": compat, "react/jsx-runtime": require.resolve("preact/jsx-runtime") },
  define: { "process.env.NODE_ENV": '"production"' },
});
const CONFIG = { app: { name: "Shop" }, mode: "live", nudge: null, persona: null, watermark: false, identified: false, canCredit: false, private: false, unseen: [], whatsNew: null };
const ANA = 'YouAsked.identify({id:"u1",name:"Ana"},"sig")';
const tag = (more) => `<script src="/youasked.js" data-app-key="ya_pub_test" data-api-url="ORIGIN" ${more}></script>`;
const PAGES = {
  "/after-init": `<script src="/youasked.js"></script><script>YouAsked.init({appKey:"ya_pub_test",apiUrl:"ORIGIN"});${ANA}</script>`,
  "/waits": `<script>addEventListener("DOMContentLoaded",()=>${ANA})</script>${tag("data-wait-for-user defer")}`,
  "/nobody": tag("async"),
};
/** @type {Record<string, string[]>} */
const heard = {};
/** What the browser says about the page, on a site that asks it to say everything. */
const sites = new Set();
const server = createServer((q, r) => {
  const path = q.url.split("?")[0];
  if (path === "/youasked.js") return r.writeHead(200, { "content-type": "text/javascript" }).end(made.outputFiles[0].contents);
  // Each page calls its own address, /waits/v1/…, because the widget doesn't say which page it's on.
  const [, from, call] = /^(\/[\w-]+)(\/v1\/.*)$/.exec(path) ?? [];
  if (call) {
    sites.add(q.headers.referer);
    (heard[from] ??= []).push(q.headers["x-youasked-user"] ? "signed in" : "anonymous");
    return r.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(call === "/v1/config" ? CONFIG : { requests: [] }));
  }
  if (!PAGES[path]) return r.writeHead(404).end();
  r.writeHead(200, { "content-type": "text/html", "referrer-policy": "unsafe-url" }).end(`<!doctype html><title>Shop</title><body><h1>Shop</h1>${PAGES[path].replaceAll("ORIGIN", `http://${q.headers.host}${path}`)}</body>`);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const dir = mkdtempSync(join(tmpdir(), "ya-signin-"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
for (const [path, want] of [["/after-init", "signed in"], ["/waits", "signed in"], ["/nobody", "anonymous"]]) {
  const chrome = spawn(process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--remote-debugging-port=0", "--no-first-run", `--user-data-dir=${join(dir, path.slice(1))}`, `http://127.0.0.1:${server.address().port}${path}?email=ana@example.com`], { stdio: "ignore" });
  const gone = new Promise((r) => chrome.on("exit", r));
  for (let i = 0; i < 150 && !heard[path]?.includes(want); i++) await sleep(100);
  await sleep(500);
  chrome.kill();
  await gone;
  const got = heard[path] ?? [];
  // Somebody who waits for the sign-in must never be counted as a stranger first.
  const yes = got.at(-1) === want && !(path === "/waits" && got.includes("anonymous"));
  if (!yes) failed++;
  console.log(`${yes ? "PASS" : "FAIL"} ${path}: our server heard ${got.join(", ") || "nothing"}`);
}
const whole = [...sites].filter((s) => s && new URL(s).pathname + new URL(s).search !== "/");
if (whole.length) failed++;
console.log(`${whole.length ? "FAIL" : "PASS"} our server hears the site's name and never the page's whole address${whole.length ? `: ${whole[0]}` : ""}`);
server.close();
rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
process.exit(failed ? 1 : 0);
