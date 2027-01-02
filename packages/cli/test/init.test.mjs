// Runs the real command in throwaway projects, against a stand-in for the YouAsked API. From packages/cli: npm test
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { runBy } from "../src/api.js";
import { detectAuth } from "../src/auth.js";
import { canConnect, connect } from "../src/connect.js";
import { addImport, wrapRoot } from "../src/files.js";
import { parseJsonc, wrapOnce } from "../src/init.js";
import { findLook } from "../src/look.js";
import { nameOf } from "../src/name.js";
import { detect, detectProject, isIgnored } from "../src/project.js";
import { themeInUse } from "../src/wire.js";
import { findWiring } from "../src/wiring.js";
import { addPackage, appFile, startApp } from "../src/xcode.js";

const BIN = fileURLToPath(new URL("../bin/youasked.js", import.meta.url));
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "youasked-cli-"))); // on a Mac the temporary folder is behind a link

/** @type {{ method: string, url: string, headers: any, body: any }[]} */
let calls = [];
const server = http.createServer(async (req, res) => {
  let text = "";
  for await (const c of req) text += c;
  calls.push({ method: req.method, url: req.url, headers: req.headers, body: text ? JSON.parse(text) : null });
  const send = (status, body) => (res.writeHead(status, { "content-type": "application/json" }), res.end(JSON.stringify(body)));
  if (req.url === "/v1/signup") return send(201, { publicKey: "ya_pub_abc", secretKey: "ya_sec_def", dashboardUrl: "https://app.youasked.dev", claimUrl: "https://app.youasked.dev/claim?token=claim_xyz" });
  if (req.url === "/v1/config") return send(200, { mode: "test" });
  if (req.url === "/v1/admin/app") return send(200, { name: "Plantpal", claimUrl: "https://app.youasked.dev/claim?token=claim_again" });
  if (req.url === "/v1/cli") return send(200, { dashboard: "https://app.youasked.dev" });
  if (req.url === "/v1/cli/token") {
    const code = calls.at(-1)?.body.code;
    return send(200, { app: { id: "app_1", name: "Plantpal", publicKey: code === "old" ? undefined : code === "other" ? "ya_pub_other" : "ya_pub_mine" }, secretKey: "ya_sec_mine" });
  }
  if (req.url === "/v1/requests") return send(201, { request: { id: "req_1", number: 1 } });
  if (req.url === "/v1/admin/requests/req_1") return send(200, { ok: true });
  send(404, { error: "not_found" });
});
let api = "";
before(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", () => r()));
  api = `http://127.0.0.1:${/** @type {any} */ (server.address()).port}`;
});
after(() => {
  server.closeAllConnections();
  server.close();
  fs.rmSync(root, { recursive: true, force: true });
});

/** A project folder with these files. */
function project(name, files) {
  const dir = path.join(root, name);
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, typeof content === "string" ? content : JSON.stringify(content));
  }
  return dir;
}

/** Every file in the folder with its contents, to see what a command changed. */
function snapshot(dir) {
  return Object.fromEntries(
    fs.readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => [path.relative(dir, path.join(e.parentPath ?? e.path, e.name)), fs.readFileSync(path.join(e.parentPath ?? e.path, e.name), "utf8")]),
  );
}

/**
 * Runs `youasked …`. stdin stays open and silent when `open` is set, as some agents leave it. `tap` plays the person in
 * the browser: it gets the link the command would open, and what it returns goes back to the command.
 * @param {{ open?: boolean, input?: string, env?: Record<string, string>, tap?: (link: URL) => Record<string, string> }} [o]
 */
function run(cwd, args, { open = false, input, env: more = {}, tap } = {}) {
  calls = [];
  return new Promise((resolve) => {
    const env = { ...process.env, XDG_CONFIG_HOME: path.join(root, "home"), CI: "", SSH_CONNECTION: "", DISPLAY: ":0", YOUASKED_NO_BROWSER: "1", YOUASKED_API_URL: api, NO_COLOR: "1", ...more };
    const p = spawn(process.execPath, [BIN, ...args], { cwd, env, stdio: [open || input ? "pipe" : "ignore", "pipe", "pipe"] });
    if (input) p.stdin?.end(input);
    let out = "";
    /** @type {Response | undefined} */
    let landed;
    let tapped = false;
    p.stdout.on("data", async (d) => {
      const link = tap && !tapped && /https:\/\/\S+\/connect-cli\?\S+/.exec(out + d)?.[0];
      if (!link) return;
      tapped = true;
      const u = new URL(link);
      landed = await fetch(`http://127.0.0.1:${u.searchParams.get("port")}/done?${new URLSearchParams({ state: u.searchParams.get("state") ?? "", .../** @type {any} */ (tap)(u) })}`, { redirect: "manual" });
    });
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    p.on("close", (code) => (p.stdin?.destroy(), resolve({ code, out, landed })));
  });
}

const LAYOUT = `import "./globals.css";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Nav />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
`;
const SUPABASE = `import { createServerClient } from "@supabase/ssr";
export async function createClient() {
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {} as any);
}
`;
const next = (extra = {}, deps = {}) => ({
  "package.json": { name: "plant-pal", dependencies: { next: "16.0.0", react: "19.2.0", ...deps } },
  "tsconfig.json": `{\n  // the usual alias\n  "compilerOptions": { "paths": { "@/*": ["./*"] }, },\n  "include": ["**/*.ts"],\n}`,
  "app/layout.tsx": LAYOUT,
  "app/globals.css": "",
  ...extra,
});

test("an answer that isn't a number keeps the button, and says so", async () => {
  const expo = () => ({ "package.json": { name: "stretchy", dependencies: { expo: "58.0.0", "react-native": "0.88.2" } }, "tsconfig.json": "{}", "App.tsx": "export default function App() {\n  return <Home />;\n}\n" });
  const wrapper = (/** @type {string} */ dir) => fs.readFileSync(path.join(dir, "components/FeatureRequests.tsx"), "utf8");
  for (const [name, answer, trigger, says] of [
    ["expo-y", "y", "floating", /"y" isn't one of the numbers, so this adds the ● one: floating launcher/],
    ["expo-none", "0", "none", /There's no button in the corner, as you chose/],
  ]) {
    const dir = project(name, expo());
    const { code, out } = await run(dir, ["init", "--no-install"], { input: `Stretchy\n\n${answer}\ny\n` });
    assert.equal(code, 0, out);
    assert.match(out, says);
    assert.ok(wrapper(dir).includes(`trigger="${trigger}"`), wrapper(dir));
    assert.equal(/tap the round button/.test(out), trigger === "floating", out);
  }
});

test("who can read what people write: asked, passed in, or the safe one and said so", async () => {
  const site = () => ({ "index.html": "<html><body><h1>Hi</h1></body></html>" });
  for (const [name, args, input, onlyYou, says, never] of /** @type {[string, string[], string, boolean, RegExp, RegExp][]} */ ([
    ["r-everyone", [], "Plant\n2\n", false, /1\. Only you.*\n.*2\. Everyone[^]*Who can read what people write: everyone\./, /Nobody was asked/],
    ["r-word", [], "Plant\neveryone\n", false, /: everyone\./, /Nobody was asked/],
    ["r-one", [], "Plant\n1\n", true, /: only you\./, /Nobody was asked/],
    ["r-odd", [], "Plant\n7\n", true, /"7" isn't one of the numbers, so this takes the ● one: only you/, /^$/],
    ["r-yes", ["--yes"], "", true, /: only you\. Nobody was asked, so this is the safe one/, /^$/],
    ["r-flag", ["--yes", "--readers", "everyone"], "", false, /: everyone\./, /Nobody was asked/],
    ["r-flag2", ["--yes", "--readers=only-you"], "", true, /: only you\./, /Nobody was asked/],
  ])) {
    calls.length = 0;
    const { code, out } = await run(project(name, site()), ["init", "--keys-only", ...args], { input });
    assert.equal(code, 0, out);
    assert.equal(calls[0].body.privateMode, onlyYou, name);
    assert.match(out, says, name);
    assert.doesNotMatch(out, never, name);
  }
  calls.length = 0;
  const bad = await run(project("r-bad", site()), ["init", "--yes", "--readers", "friends"], {});
  assert.equal(bad.code, 1);
  assert.match(bad.out, /--readers only-you or --readers everyone/);
  assert.equal(calls.length, 0, "nothing was made");
});

test("a dry run sends nothing and changes nothing, and says what it would do", async () => {
  const dir = project("dry", next({ "lib/supabase/server.ts": SUPABASE }, { "@supabase/ssr": "0.8.0" }));
  const was = snapshot(dir);
  const { code, out } = await run(dir, ["init", "--dry-run"], { open: true });
  assert.equal(code, 0, out);
  assert.deepEqual(calls, []);
  assert.deepEqual(snapshot(dir), was);
  for (const line of ["free test app called Plant Pal", "app/api/youasked/identity/route.ts", "Supabase", "npm install @youasked/react"]) assert.ok(out.includes(line), `${line}\n${out}`);
});

test("keys only: one request, one env file, no code touched, and the claim link is kept", async () => {
  const dir = project("keys", next({ ".gitignore": ".env*.local\n" }));
  const was = snapshot(dir);
  const { code, out } = await run(dir, ["init", "--keys-only", "--name", "Plantpal"], { open: true });
  assert.equal(code, 0, out);
  assert.equal(calls.length, 1);
  assert.deepEqual(Object.keys(calls[0].body).sort(), ["agent", "kind", "name", "privateMode"]);
  assert.equal(calls[0].body.privateMode, true);
  assert.match(out, /Who can read what people write: only you\. Nobody was asked.*--readers everyone/);
  assert.equal(calls[0].body.name, "Plantpal");
  assert.equal(calls[0].body.kind, "next-app");
  const now = snapshot(dir);
  const env = now[".env.local"];
  delete now[".env.local"];
  assert.deepEqual(now, was);
  assert.match(env, /^# YouAsked\..*https:\/\/app\.youasked\.dev\/claim\?token=claim_xyz\n/);
  assert.match(env, /^NEXT_PUBLIC_YOUASKED_KEY=ya_pub_abc$/m);
  assert.match(env, /^YOUASKED_SECRET_KEY=ya_sec_def$/m);
  assert.ok(out.includes("claim?token=claim_xyz"));
  assert.ok(!out.includes("ya_sec_def"), "the secret key never shows on screen");
});

test("the whole install on Next.js, twice: wired, signed in through Supabase, and safe to repeat", async () => {
  const dir = project("full", next({ "lib/supabase/server.ts": SUPABASE }, { "@supabase/ssr": "0.8.0" }));
  const first = await run(dir, ["init", "--yes", "--no-install"]);
  assert.equal(first.code, 0, first.out);
  const now = snapshot(dir);
  assert.ok(now["app/layout.tsx"].includes('import { FeatureRequests } from "@/components/feature-requests";'));
  assert.ok(now["app/layout.tsx"].includes("<FeatureRequests>{children}</FeatureRequests>\n        <Toaster />"));
  const route = now["app/api/youasked/identity/route.ts"];
  assert.match(route, /if \(!user\) return Response\.json\(null\);/); // no red 401 in the console of everyone who's signed out
  assert.match(now["components/feature-requests.tsx"], /useEffect\(ask, \[ask\]\);[\s\S]*onOpen=\{ask\}/);
  assert.ok(route.includes('import { createClient } from "@/lib/supabase/server";'));
  assert.ok(!route.includes("export const dynamic"), "Cache Components refuses it");
  assert.ok(route.includes("private, no-store"));
  const second = await run(dir, ["init", "--yes", "--no-install"]);
  assert.equal(second.code, 0, second.out);
  assert.ok(!calls.some((c) => c.url === "/v1/signup"), "no second app");
  assert.deepEqual(snapshot(dir), now);
});

test("an app from the dashboard: the browser hands over its secret key, last, and it's never shown", async () => {
  const dir = project("mine", next({ ".gitignore": ".env*.local\n" }));
  let asked;
  const { code, out, landed } = await run(dir, ["init", "--key", "ya_pub_mine", "--yes", "--no-install"], { tap: (link) => ((asked = link), { code: "good" }) });
  assert.equal(code, 0, out);
  assert.equal(asked.searchParams.get("app"), "mine");
  assert.equal(asked.searchParams.get("for"), "init");
  assert.equal(landed.headers.get("location"), "https://app.youasked.dev/a/app_1/install");
  const env = snapshot(dir)[".env.local"];
  assert.match(env, /^NEXT_PUBLIC_YOUASKED_KEY=ya_pub_mine$/m);
  assert.match(env, /^YOUASKED_SECRET_KEY=ya_sec_mine$/m);
  assert.ok(!calls.some((c) => c.url === "/v1/signup"), "no second app");
  assert.ok(out.indexOf("components/feature-requests.tsx") < out.indexOf("connect-cli"), "the code is in before anyone has to tap");
  assert.ok(!out.includes("ya_sec_"));
  const again = await run(dir, ["connect"]);
  assert.ok(again.out.includes("already has a secret key"), again.out);
});

test("nobody there, the wrong app, or a no: the setup still stands and says what to do", async () => {
  for (const [name, more, says] of /** @type {const} */ ([
    ["no", { tap: () => ({ error: "denied" }) }, "npx youasked connect"],
    ["wrong", { tap: () => ({ code: "other" }) }, "isn't the app this project uses"],
    ["ci", { env: { CI: "1" } }, "no browser here"],
  ])) {
    const dir = project(`key-${name}`, next());
    const { code, out } = await run(dir, ["init", "--key", "ya_pub_mine", "--yes", "--no-install"], more);
    assert.equal(code, 0, out);
    assert.ok(out.includes(says), `${name}: ${out}`);
    assert.ok(!snapshot(dir)[".env.local"].includes("SECRET"));
    assert.ok(out.includes("claude mcp add --transport http"), "the server that signs in, not the one that needs the key");
  }
});

test("connect saves the key where this project keeps its keys, and never in a file git tracks", async () => {
  const pkg = { name: "tally", dependencies: { vite: "8", react: "19" } };
  const dir = project("late", { "package.json": pkg, ".env": "VITE_YOUASKED_KEY=ya_pub_mine\n" });
  const { code, out } = await run(dir, ["connect"], { tap: () => ({ code: "good" }) });
  assert.equal(code, 0, out);
  assert.match(snapshot(dir)[".env"], /^YOUASKED_SECRET_KEY=ya_sec_mine$/m);
  assert.match(snapshot(dir)[".gitignore"], /^\.env$/m);
  const tracked = project("tracked", { "package.json": pkg, ".env": "VITE_YOUASKED_KEY=ya_pub_mine\n" });
  for (const args of [["init", "-q"], ["add", ".env"]]) spawnSync("git", args, { cwd: tracked });
  const no = await run(tracked, ["connect"]);
  assert.equal(no.code, 1);
  assert.ok(no.out.includes("committed to git"), no.out);
});

test("where there's a browser to ask in", () => {
  assert.equal(canConnect({}, "darwin"), true);
  assert.equal(canConnect({ SSH_CONNECTION: "1" }, "darwin"), false);
  assert.equal(canConnect({}, "linux"), false);
  assert.equal(canConnect({ DISPLAY: ":0" }, "linux"), true);
  assert.equal(canConnect({ DISPLAY: ":0", CI: "true" }, "linux"), false);
});

test("doctor --send goes the whole way round and cleans up", async () => {
  const { out } = await run(path.join(root, "full"), ["doctor", "--send"]);
  assert.ok(out.includes("reached your inbox and was removed again"), out);
  assert.ok(out.includes("claim?token=claim_again"), "the server's own link, so a lost one is no dead end");
  const sent = calls.find((c) => c.url === "/v1/requests");
  assert.equal(sent.body.private, true);
  assert.equal(sent.headers["x-youasked-anon"], "youasked-doctor");
  assert.deepEqual(calls.filter((c) => c.url.includes("req_1")).map((c) => c.method), ["GET", "DELETE"]);
});

const TAG = '<script src="https://cdn.jsdelivr.net/npm/@youasked/js" data-app-key="ya_pub_abc" data-label="Ask us"';
const doc = (inside = "") => `<!doctype html>\n<html>\n  <head><title>Site</title></head>\n  <body>\n    <main>${inside}</main>\n  </body>\n</html>\n`;
/** The document with the tag where it belongs, and nothing else changed. */
const tagged = (/** @type {string} */ html, extra = "") => html.replace("\n  </body>", `\n    ${TAG}${extra} data-api-url="${api}" async></script>\n  </body>`);

test("any website: one line in the page the others are built from, and nothing else", async () => {
  /** @type {Record<string, [string, string, Record<string, any>]>} */
  const sites = {
    django: ["Django", "templates/base.html", { "manage.py": "", "blog/templates/blog/post.html": "{% extends 'base.html' %}", "templates/404.html": doc(), "templates/landing.html": doc(), "venv/lib/x/admin/base.html": doc() }],
    rails: ["Rails", "app/views/layouts/application.html.erb", { "config/routes.rb": "", "package.json": { devDependencies: { esbuild: "1" } }, "app/views/layouts/mailer.html.erb": doc(), "public/404.html": doc(), "public/406-unsupported-browser.html": doc() }],
    laravel: ["Laravel", "resources/views/layouts/app.blade.php", { artisan: "", "package.json": { devDependencies: { vite: "7", "laravel-vite-plugin": "2" } }, "resources/views/layouts/guest.blade.php": doc(), "resources/views/welcome.blade.php": doc(), "vendor/x/layout.blade.php": doc() }],
    inertia: ["Laravel", "resources/views/app.blade.php", { artisan: "", "package.json": { dependencies: { react: "19", vite: "7" } }, "resources/js/app.tsx": "" }],
    phoenix: ["Phoenix", "lib/shop_web/components/layouts/root.html.heex", { "mix.exs": '{:phoenix, "~> 1.8"}', "deps/phoenix/x/root.html.heex": doc() }],
    symfony: ["Symfony", "templates/base.html.twig", { "bin/console": "", "composer.json": '{"require":{"symfony/framework-bundle":"7"}}' }],
    flask: ["Flask", "templates/layout.html", { "app.py": "from flask import Flask", "templates/index.html": "{% extends 'layout.html' %}" }],
    go: ["Go", "web/base.tmpl", { "go.mod": "module x", "web/home.tmpl": "{{ template }}" }],
    spring: ["Spring Boot", "src/main/resources/templates/layout.html", { "build.gradle": 'id "org.springframework.boot"', "build/x/layout.html": doc() }],
    express: ["Express", "views/partials/footer.ejs", { "package.json": { dependencies: { express: "5", ejs: "3" } }, "views/index.ejs": "<%- include('partials/footer') %>" }],
    jekyll: ["Jekyll", "_layouts/default.html", { "_config.yml": "", "_layouts/post.html": "---\nlayout: default\n---", "_site/index.html": doc() }],
    hugo: ["Hugo", "layouts/baseof.html", { "hugo.toml": "", "themes/x/layouts/baseof.html": doc(), "public/index.html": doc() }],
    eleventy: ["Eleventy", "_includes/base.njk", { "package.json": { devDependencies: { "@11ty/eleventy": "3" } } }],
  };
  for (const [name, [label, layout, files]] of Object.entries(sites)) {
    const dir = project(`site-${name}`, { ...files, [layout]: doc("{{ content }}") });
    const before = snapshot(dir);
    const { code, out } = await run(dir, ["init", "--yes"]);
    assert.equal(code, 0, out);
    assert.match(out, new RegExp(`Found ${label}\\n`), name);
    assert.deepEqual(calls.map((c) => c.url), ["/v1/signup"]);
    assert.equal(calls[0].body.kind, name === "inertia" ? "laravel" : name);
    const after = snapshot(dir);
    assert.equal(after[layout], tagged(before[layout]), name);
    const changed = Object.keys(after).filter((f) => after[f] !== before[f]);
    // Symfony's own .env goes in git, so what's secret goes in .env.local.
    const env = name === "symfony" ? ".env.local" : ".env";
    assert.deepEqual(changed.sort(), [".claude/skills/youasked/SKILL.md", env, ".gitignore", layout].sort(), name);
    assert.match(after[env], /claim_xyz\nYOUASKED_KEY=ya_pub_abc\nYOUASKED_SECRET_KEY=ya_sec_def\n/);
    assert.ok(after[".gitignore"].split("\n").includes(env));
    assert.doesNotMatch(after[".claude/skills/youasked/SKILL.md"], /React|FeatureRequests/);
    assert.doesNotMatch(out, /ya_sec_/);
    // Again: the same app, and not a second tag.
    const again = await run(dir, ["init", "--yes"]);
    assert.equal(again.code, 0, again.out);
    assert.ok(!calls.some((c) => c.url === "/v1/signup"));
    assert.deepEqual(snapshot(dir), after, name);
    const checked = await run(dir, ["doctor", "--send"]);
    assert.equal(checked.code, 0, checked.out);
    assert.match(checked.out, new RegExp(`The widget is in ${layout.replace(/[.]/g, "\\.")}\\n`));
    assert.match(checked.out, /reached your inbox and was removed again/);
  }
});

test("ASP.NET writes the @ twice, and WordPress keeps its keys out of the website's folder", async () => {
  const net = project("site-aspnet", { "Shop.csproj": '<Project Sdk="Microsoft.NET.Sdk.Web">', "Pages/Shared/_Layout.cshtml": doc("@RenderBody()"), "bin/Debug/_Layout.cshtml": doc() });
  await run(net, ["init", "--yes"]);
  assert.match(fs.readFileSync(path.join(net, "Pages/Shared/_Layout.cshtml"), "utf8"), /npm\/@@youasked\/js" data-app-key="ya_pub_abc"/);
  const wp = project("site-theme", { "style.css": "/*\nTheme Name: Corner Shop\n*/", "footer.php": doc("<?php wp_footer(); ?>"), "functions.php": "" });
  const { out } = await run(wp, ["init", "--yes"]);
  assert.match(out, /Found WordPress/);
  assert.ok(fs.readFileSync(path.join(wp, "footer.php"), "utf8").includes(TAG));
  assert.deepEqual(Object.keys(snapshot(wp)).sort(), ["footer.php", "functions.php", "style.css"]);
});

test("the app is called what the site calls itself, and a title that says little gives way to the folder", () => {
  const titled = (/** @type {string} */ title, extra = "") => `<!doctype html><html><head>${extra}<title>${title}</title></head><body></body></html>`;
  const php = { "index.php": "<?php include 'footer.php';", "footer.php": "</body></html>" };
  /** @type {[string, Record<string, any>, string][]} */
  const cases = [
    ["name-shared", { "index.html": titled("Kopi &amp; Co: coffee, roasted on Tuesdays"), "order.html": titled("Order beans | Kopi &amp; Co"), "about/index.html": titled("Kopi &amp; Co – About us") }, "Kopi & Co"],
    ["name-one", { "index.html": titled("Chordbox - Guitar chords you can hear") }, "Chordbox"],
    ["public_html", { "index.html": titled("Home"), "a.html": titled("The best coffee in this town") }, "Public Html"],
    ["name-meta", { "index.html": titled("Welcome", '<meta property="og:site_name" content="Tidal Pool">') }, "Tidal Pool"],
    ["name-sentence", { "index.html": titled("The best coffee in this town") }, "Name Sentence"],
    ["name-login", { "manage.py": "", "templates/base.html": titled("{% block title %}{% endblock %}"), "templates/accounts/login.html": titled("Sign in") }, "Name Login"],
    ["name-django", { "manage.py": "", "templates/base.html": titled("{% block title %}{% endblock %} · Potluck") }, "Potluck"],
    ["name-rails", { "config/routes.rb": "", "app/views/layouts/application.html.erb": titled('<%= content_for(:title) || "Trailmix" %>') }, "Trailmix"],
    ["name-laravel", { artisan: "", "resources/views/app.blade.php": titled("{{ config('app.name', 'Laravel') }}") }, "Name Laravel"],
    ["name-php", php, "Name Php"],
    ["theme-folder", { "style.css": "/*\nTheme Name: Corner Shop\n*/", "functions.php": "" }, "Corner Shop"],
    ["name-vite", { "package.json": { name: "frontend", dependencies: { vite: "8", react: "19" } }, "index.html": titled("Tally book") }, "Tally book"],
    ["name-starter", { "package.json": { name: "my-tally", dependencies: { vite: "8", react: "19" } }, "index.html": titled("Vite + React") }, "My Tally"],
  ];
  for (const [dir, files, name] of cases) assert.equal(nameOf(/** @type {any} */ (detect(project(dir, files)))), name, dir);
});

test("a WordPress block theme gets it from its functions.php, however that file ends", async () => {
  const css = "/*\nTheme Name: Corner Shop\n*/";
  const fills = { version: 3, styles: { elements: { button: { color: { background: "var:preset|color|contrast" } } } } };
  const hook = `add_action('wp_footer', function () { ?>\n  ${TAG} data-accent="var(--wp--preset--color--contrast)" data-api-url="${api}" async></script>\n<?php });\n`;
  const note = "// Feature requests: people ask and vote here, and hear when what they asked for ships. This key is made to be public.\n";
  for (const [end, kept] of [["", ""], ["\n?>\n\n", ""], ["\n?><!-- html -->\n<?php shop();\n", "\n?><!-- html -->\n<?php shop();"]]) {
    const dir = project(`site-blocks-${end.length}`, { "style.css": css, "theme.json": fills, "functions.php": `<?php\nadd_theme_support('x');${end}`, "templates/index.html": "<!-- wp:post-title /-->" });
    const { code, out } = await run(dir, ["init", "--yes"]);
    assert.equal(code, 0, out);
    assert.equal(snapshot(dir)["functions.php"], `<?php\nadd_theme_support('x');${kept}\n\n${note}${hook}`);
    assert.match(out, /its next update undoes this/i);
    const was = snapshot(dir);
    await run(dir, ["init", "--yes"]);
    assert.ok(!calls.some((c) => c.url === "/v1/signup"));
    assert.deepEqual(snapshot(dir), was);
    assert.match((await run(dir, ["doctor"])).out, /The widget is in functions\.php/);
  }
  // Only the site knows which of two themes is on, and a file that ends in HTML can't just be added to.
  const both = project("site-content", { "themes/one/style.css": css, "themes/one/functions.php": "<?php", "themes/two/style.css": css, "plugins/x/page.php": doc() });
  const odd = project("site-odd", { "style.css": css, "functions.php": "<?php shop(); ?>\n<p>Hello</p>" });
  for (const dir of [both, odd]) {
    const before = snapshot(dir);
    const { code, out } = await run(dir, ["init", "--yes"]);
    assert.equal(code, 0, out);
    assert.match(out, /Found WordPress/);
    assert.match(out, /at the end of your theme's functions\.php/);
    assert.equal(out.includes("I found one, two"), dir === both);
    assert.deepEqual(snapshot(dir), before);
  }
});

test("a secret key never goes in a file that git has", async () => {
  const git = (dir, ...files) => { for (const args of [["init", "-q"], ["add", ...files]]) spawnSync("git", args, { cwd: dir }); };
  const files = { "manage.py": "", "templates/base.html": doc(), ".env": "DEBUG=1\n" };
  const dir = project("env-in-git", files);
  git(dir, ".env");
  const { code, out } = await run(dir, ["init", "--yes"]);
  assert.equal(code, 0, out);
  assert.match(out, /Not in \.env, because that one is in your git/);
  assert.equal(snapshot(dir)[".env"], files[".env"]);
  assert.match(snapshot(dir)[".env.local"], /^YOUASKED_SECRET_KEY=ya_sec_def$/m);
  assert.match(snapshot(dir)[".gitignore"], /^\.env\.local$/m);
  assert.equal((await run(dir, ["doctor", "--send"])).code, 0);
  // Nowhere safe to put it: say so before making an app.
  const none = project("env-none", next({ ".env.local": "A=1\n" }));
  git(none, ".env.local");
  const no = await run(none, ["init", "--yes"]);
  assert.equal(no.code, 1);
  assert.match(no.out, /git rm --cached \.env\.local/);
  assert.deepEqual(calls, []);
  // One that got in some other way.
  const leaked = project("env-leaked", { ...files, ".env": "YOUASKED_KEY=ya_pub_abc\nYOUASKED_SECRET_KEY=ya_sec_def\n" });
  git(leaked, ".env");
  const checked = await run(leaked, ["doctor"]);
  assert.equal(checked.code, 1);
  assert.match(checked.out, /\.env is in git, so everyone who can see your code has your secret key/);
  assert.doesNotMatch(checked.out, /ya_sec_/);
});

test("nothing secret goes in a folder that gets handed out: a website's, or one that's packed into an app", async () => {
  const vite = { dependencies: { react: "19" }, devDependencies: { vite: "7", electron: "38" } };
  const main = { "src/main.jsx": 'import App from "./App";\ncreateRoot(el).render(<App />);\n' };
  /** @type {Record<string, [Record<string, any>, boolean, RegExp]>} */
  const cases = {
    "php-home": [{ "home.php": doc(), "login.php": doc() }, false, /because anything in this folder can end up on your website/],
    "php-root": [{ "public/index.php": doc(), "src/db.php": "<?php" }, true, /to \.env/],
    "html-python": [{ "index.html": doc(), "requirements.txt": "requests\n" }, false, /can end up on your website/],
    "html-go": [{ "home.html": doc(), "go.mod": "module x\n" }, false, /can end up on your website/],
    "flask-root": [{ "index.html": doc(), "app.py": "from flask import Flask\n" }, false, /can end up on your website/],
    "flask-templates": [{ "templates/index.html": doc(), "requirements.txt": "flask\n" }, true, /to \.env/],
    "express-root": [{ "package.json": { dependencies: { express: "5" } }, "index.html": doc() }, true, /to \.env/],
    "php-react": [{ "package.json": { dependencies: { react: "19", "react-dom": "19" } }, "index.php": doc(), "src/index.jsx": "createRoot(el).render(<App />);\n" }, false, /can end up on your website/],
    "php-theme": [{ "home.php": doc(), "html/index.html": doc() }, false, /can end up on your website/],
    forge: [{ "package.json": { devDependencies: { electron: "38" } }, "src/index.html": doc(), "src/index.js": "" }, false, /Found an Electron app[\s\S]*because anything in this folder can end up inside your app/],
    electron: [{ "package.json": { devDependencies: { electron: "38" } }, "index.html": doc(), "main.js": "" }, false, /Found an Electron app[\s\S]*can end up inside your app/],
    "electron-vite": [{ "package.json": vite, ...main }, false, /can end up inside your app/],
  };
  for (const [name, [files, inside, says]] of Object.entries(cases)) {
    const dir = project(`open-${name}`, files);
    const env = { XDG_CONFIG_HOME: path.join(root, `home-${name}`) };
    const { code, out } = await run(dir, ["init", "--yes", "--no-install"], { env });
    assert.equal(code, 0, out);
    assert.match(out, says, name);
    const made = snapshot(dir);
    assert.equal(Object.values(made).some((text) => text.includes("ya_sec_def")), inside, name);
    // It's found again: nothing new is made, and doctor has the key too.
    const again = await run(dir, ["init", "--yes", "--no-install"], { env });
    assert.equal(calls.some((c) => c.url === "/v1/signup"), false, again.out);
    assert.deepEqual(snapshot(dir), made, name);
    if (inside || name === "forge") assert.match((await run(dir, ["doctor"], { env })).out, /YOUASKED_SECRET_KEY is set[\s\S]*Secret key works/, name);
  }
  // Set up before we knew: it goes on with the keys it finds, and says what's wrong with where they are.
  const before = project("open-before", { "package.json": vite, ...main, ".env.local": "VITE_YOUASKED_KEY=ya_pub_abc\nYOUASKED_SECRET_KEY=ya_sec_def\n", ".gitignore": ".env.local\n" });
  const kept = await run(before, ["init", "--yes", "--no-install"]);
  assert.equal(kept.code, 0, kept.out);
  assert.match(kept.out, /Your secret key is in \.env\.local, and anything in this folder can end up inside your app\. Take that line out/);
  assert.match((await run(before, ["doctor"])).out, /Your secret key is in \.env\.local/);

  // The browser hands the key over into the home folder too.
  const web = project("open-connect", { "package.json": vite, ...main });
  const asked = await run(web, ["init", "--yes", "--no-install", "--key", "ya_pub_mine"], { tap: () => ({ code: "one-time" }) });
  assert.match(asked.out, /Connected to Plantpal\. The key is in .*mine\.env, outside this folder/);
  assert.ok(!Object.values(snapshot(web)).some((text) => text.includes("ya_sec_")));
  assert.match((await run(web, ["doctor"])).out, /YOUASKED_SECRET_KEY is set/);
  // Connected before there's a widget, which is what `watch` does: both keys are kept, and `init` goes on with them. A
  // server that doesn't say which app it is gives no name to the file, and the secret key never does.
  for (const [code, file, kept] of [["one-time", /^mine\.env$/, "YOUASKED_KEY=ya_pub_mine\nYOUASKED_SECRET_KEY=ya_sec_mine\n"], ["old", /^folder-\w{12}\.env$/, "YOUASKED_SECRET_KEY=ya_sec_mine\n"]]) {
    const site = project(`open-first-${code}`, { "index.html": doc() });
    const env = { XDG_CONFIG_HOME: path.join(root, `home-first-${code}`), YOUASKED_NO_BROWSER: "1" };
    const was = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));
    const log = console.log;
    Object.assign(process.env, env);
    console.log = (/** @type {string} */ said) => {
      const link = /https:\/\/\S+\/connect-cli\?\S+/.exec(said)?.[0];
      const q = link && new URL(link).searchParams;
      if (q) fetch(`http://127.0.0.1:${q.get("port")}/done?${new URLSearchParams({ state: q.get("state") ?? "", code: String(code) })}`, { redirect: "manual" });
    };
    try {
      await connect({ api, dashboard: "https://app.youasked.dev", cwd: site, file: "" });
    } finally {
      console.log = log;
      for (const [k, v] of Object.entries(was)) v === undefined ? delete process.env[k] : (process.env[k] = v);
    }
    const [name] = fs.readdirSync(path.join(env.XDG_CONFIG_HOME, "youasked"));
    assert.match(name, /** @type {RegExp} */ (file));
    assert.equal(fs.readFileSync(path.join(env.XDG_CONFIG_HOME, "youasked", name), "utf8"), `# These keys belong to ${site}\n${kept}`);
    if (code === "one-time") {
      assert.match((await run(site, ["init", "--yes"], { env })).out, /Using your existing app/);
      assert.match(snapshot(site)["index.html"], /ya_pub_mine/);
    }
  }

  const work = project("open-dart", { "pubspec.yaml": "name: _\nenvironment:\n  flutter: 3.40.0\nworkspace:\n  - apps/mobile\n", "apps/mobile/pubspec.yaml": "dependencies:\n  flutter:\n    sdk: flutter\n", "apps/web/package.json": { dependencies: { next: "16" } } });
  assert.match((await run(work, ["init", "--yes"])).out, /cd apps\/web && npx youasked init/);
  const flutter = project("open-flutter", { "pubspec.yaml": "dependencies:\n  flutter:\n    sdk: flutter\nflutter:\n  assets:\n    - .env\n", "web/index.html": doc(), "ios/Runner.xcodeproj/project.pbxproj": "" });
  const none = await run(flutter, ["init", "--yes"]);
  assert.deepEqual([none.code, calls.length], [1, 0]);
  assert.match(none.out, /This is a Flutter app\.[\s\S]*none for Flutter yet/);
  await run(flutter, ["init", "--yes", "--keys-only"]);
  assert.equal(snapshot(flutter)[".env"], undefined);
});

test("plain pages: every one of them, byte for byte, with the keys outside the folder", async () => {
  fs.rmSync(path.join(root, "home"), { recursive: true, force: true });
  const latin = Buffer.from("<body>\r\n\t<p>Caf\u00e9 \u00a3</p>\r\n</body>\r\n", "latin1");
  const dir = project("site-html", { "index.html": doc(), "menu.html": "<body><p>one line</p></body>", "404.html": doc(), "part.html": "<p>no body here</p>", "shop/index.html": doc(), "app.js": "" });
  fs.writeFileSync(path.join(dir, "about.html"), latin);
  const { code, out } = await run(dir, ["init", "--yes", "--name", "Corner Shop"]);
  assert.equal(code, 0, out);
  assert.match(out, /Found a plain HTML site/);
  assert.equal(calls[0].body.kind, "html");
  const line = `${TAG} data-api-url="${api}" async></script>`;
  assert.equal(fs.readFileSync(path.join(dir, "about.html"), "latin1"), latin.toString("latin1").replace("</p>\r\n", `</p>\r\n\t${line}\r\n`));
  const files = snapshot(dir);
  assert.equal(files["menu.html"], `<body><p>one line</p>${line}</body>`);
  assert.equal(files["shop/index.html"], tagged(doc()));
  assert.equal(files["404.html"], doc());
  assert.equal(files["part.html"], "<p>no body here</p>");
  // What's in this folder is on the web, so there's no key file, no notes and no .gitignore in it.
  assert.deepEqual(Object.keys(files).sort(), ["404.html", "about.html", "app.js", "index.html", "menu.html", "part.html", "shop/index.html"]);
  const kept = path.join(root, "home/youasked/abc.env");
  assert.match(fs.readFileSync(kept, "utf8"), /claim_xyz\n# These keys belong to .*site-html\nYOUASKED_KEY=ya_pub_abc\nYOUASKED_SECRET_KEY=ya_sec_def\n/);
  if (process.platform !== "win32") assert.equal(fs.statSync(kept).mode & 0o777, 0o600);
  const checked = await run(dir, ["doctor", "--send"]);
  assert.equal(checked.code, 0, checked.out);
  // A page added later gets it too.
  fs.writeFileSync(path.join(dir, "new.html"), doc());
  await run(dir, ["init", "--yes"]);
  assert.ok(!calls.some((c) => c.url === "/v1/signup"));
  assert.deepEqual(snapshot(dir), { ...files, "new.html": tagged(doc()) });
});

test("plain pages in a sandbox that keeps us out of the home folder: the widget still goes in", async () => {
  const dir = project("site-sandbox", { "index.html": doc() });
  fs.writeFileSync(path.join(root, "locked"), "");
  const { code, out } = await run(dir, ["init", "--yes"], { env: { XDG_CONFIG_HOME: path.join(root, "locked") } });
  assert.equal(code, 0, out);
  assert.match(out, /isn't saved/);
  assert.match(out, /claim_xyz/);
  assert.equal(fs.readFileSync(path.join(dir, "index.html"), "utf8"), tagged(doc()));
  const checked = await run(dir, ["doctor"], { env: { XDG_CONFIG_HOME: path.join(root, "locked") } });
  assert.equal(checked.code, 0, checked.out);
});

test("pages where nothing closes the body: HTML that leaves the tag out, Haml, Slim and Pug", async () => {
  const line = `${TAG} data-api-url="${api}" async></script>`;
  /** @type {Record<string, [string, string, string, Record<string, any>]>} what it was, and what it is after */
  const sites = {
    flaskr: ["flaskr/templates/base.html", "<!doctype html>\n<title>Flaskr</title>\n<main>\n  {% block content %}{% endblock %}\n</main>\n", `<!doctype html>\n<title>Flaskr</title>\n<main>\n  {% block content %}{% endblock %}\n</main>\n${line}\n`, { "pyproject.toml": 'dependencies = ["flask"]', "flaskr/templates/index.html": "{% extends 'base.html' %}" }],
    short: ["index.html", "<!doctype html>\n<html>\n  <p>Hello\n</html>", `<!doctype html>\n<html>\n  <p>Hello\n  ${line}\n</html>`, {}],
    haml: ["app/views/layouts/application.html.haml", '!!!\n%html\n  %head\n    :css\n      body { margin: 0 }\n  %body{ class: "home",\n         id: "top" }\n    %main= yield\n    :javascript\n      body.x()\n\n', `!!!\n%html\n  %head\n    :css\n      body { margin: 0 }\n  %body{ class: "home",\n         id: "top" }\n    %main= yield\n    :javascript\n      body.x()\n    ${line}\n\n`, { "config/routes.rb": "" }],
    slim: ["app/views/layouts/application.html.slim", "doctype html\nhtml\n  body\n    == yield\n", `doctype html\nhtml\n  body\n    == yield\n    ${line}\n`, { "config/routes.rb": "" }],
    pug: ["views/layout.pug", "doctype html\r\nhtml\r\n  body.home\r\n    block content\r\n", `doctype html\r\nhtml\r\n  body.home\r\n    block content\r\n    ${line}\r\n`, { "package.json": { dependencies: { express: "5", pug: "3" } }, "views/index.pug": "extends layout\n\nblock content\n  h1 Hello\n" }],
  };
  for (const [name, [file, is, becomes, files]] of Object.entries(sites)) {
    const dir = project(`site-open-${name}`, { ...files, [file]: is });
    const { code, out } = await run(dir, ["init", "--yes"]);
    assert.equal(code, 0, out);
    assert.equal(snapshot(dir)[file], becomes, name);
    assert.equal((await run(dir, ["doctor", "--send"])).code, 0, name);
  }
  // The top half of a PHP page isn't a page that leaves the tag out: its other half has it.
  const php = project("site-halves", { "index.php": "<?php include 'top.php'; ?>", "top.php": "<!doctype html>\n<title>Shop</title>\n", "bottom.php": "</main>\n</body>\n</html>\n" });
  await run(php, ["init", "--yes"]);
  assert.equal(snapshot(php)["top.php"], "<!doctype html>\n<title>Shop</title>\n");
  assert.ok(snapshot(php)["bottom.php"].includes(line));
});

test("Thymeleaf: pages inside a layout, and files with pieces for others, aren't pages of their own", async () => {
  const dir = project("site-thymeleaf", {
    "build.gradle": 'id "org.springframework.boot"',
    "src/main/resources/templates/fragments/layout.html": doc().replace("<html", '<html th:fragment="layout (template)"'),
    "src/main/resources/templates/fragments/inputs.html": doc('<th:block th:fragment="input (name)"></th:block>'),
    "src/main/resources/templates/welcome.html": doc().replace("<html", '<html th:replace="~{fragments/layout :: layout (~{::body})}"'),
  });
  const { out } = await run(dir, ["init", "--yes"]);
  assert.match(out, /Added one line to src\/main\/resources\/templates\/fragments\/layout\.html:/);
  assert.doesNotMatch(out, /welcome\.html|inputs\.html/);
});

test("emails and exports are left alone, whatever they're called, and a page about email isn't one", async () => {
  const excel = (/** @type {string} */ before) => `<?php ${before}header("Content-Type: application/vnd.ms-excel"); ?>\n${doc()}`;
  const site = project("mail", {
    "index.php": doc(),
    "email-marketing.html": doc().replace("</head>", '<link rel="stylesheet" href="style.css"></head>'),
    "orders.php": `<?php if (isset($_POST["export"])) { header('Content-Disposition: attachment; filename="a.xls"'); exit; } // } ?>\n${doc()}`,
    "email_confirm.html": doc(),
    "welcomeMail.html": doc(),
    "passwordResetMailer.html": doc(),
    "EMAIL.html": doc(),
    "VerifyEmail.html": doc().replace("</head>", '<link href="https://fonts.googleapis.com/css?family=Inter" rel="stylesheet"></head>'),
    "email_templates/welcome.html": doc(),
    "emailTemplates/reset.html": doc(),
    "export.php": excel('$a = "{"; '),
  });
  await run(site, ["init", "--yes"]);
  const tagged = Object.entries(snapshot(site)).filter(([, text]) => text.includes(TAG)).map(([f]) => f);
  assert.deepEqual(tagged.sort(), ["email-marketing.html", "index.php", "orders.php"]);
  const flask = project("mail-flask", { "app.py": "from flask import Flask", "templates/index.html": doc(), "templates/email_verification.html": doc() });
  await run(flask, ["init", "--yes"]);
  assert.ok(!snapshot(flask)["templates/email_verification.html"].includes(TAG));
});

test("a footer only counts when most pages end with it", async () => {
  const pages = { "package.json": { dependencies: { express: "5", ejs: "3" } }, "views/partials/footer.ejs": "<footer></footer>\n</body>\n</html>\n" };
  const few = project("foot-few", { ...pages, "views/index.ejs": doc(), "views/login.ejs": doc(), "views/oops.ejs": "<body>\n<%- include('partials/footer') %>\n" });
  await run(few, ["init", "--yes"]);
  const has = (/** @type {string} */ dir) => Object.entries(snapshot(dir)).filter(([, text]) => text.includes(TAG)).map(([f]) => f).sort();
  assert.deepEqual(has(few), ["views/index.ejs", "views/login.ejs", "views/partials/footer.ejs"]);
  const most = project("foot-most", { ...pages, "views/about.ejs": doc(), ...Object.fromEntries(["a", "b"].map((n) => [`views/${n}.ejs`, "<body>\n<%- include('partials/footer') %>\n"])) });
  await run(most, ["init", "--yes"]);
  assert.deepEqual(has(most), ["views/partials/footer.ejs"]);
  // Controllers that put the pages together name the footer, and not the pages themselves.
  const show = ["home", "shop", "cart"].map((n) => `  function ${n}() {\n    return view('header') . view('${n}') . view('footer');\n  }\n`).join("");
  const mvc = project("foot-mvc", { artisan: "", "app/Http/Controllers/Shop.php": `<?php class Shop extends Controller {\n${show}}\n`, "resources/views/footer.blade.php": "</main>\n</body>\n</html>\n", "resources/views/login.blade.php": doc(), "resources/views/bill.blade.php": doc() });
  await run(mvc, ["init", "--yes"]);
  assert.deepEqual(has(mvc), ["resources/views/footer.blade.php"]);
});

test("JSF templates stay valid XML, and Dropbox's button isn't ours", async () => {
  const jsf = project("jsf", { "pom.xml": "<project/>", "src/main/webapp/template.xhtml": '<!DOCTYPE html>\n<html xmlns:h="http://xmlns.jcp.org/jsf/html">\n<h:head></h:head>\n<h:body>\n  <ui:insert name="a"/>\n</h:body>\n</html>\n' });
  await run(jsf, ["init", "--yes"]);
  const page = snapshot(jsf)["src/main/webapp/template.xhtml"];
  assert.ok(page.includes(`\n  ${TAG}`), page);
  assert.match(page, / async="async"><\/script>\n<\/h:body>/);
  const dropbox = '<script src="https://www.dropbox.com/static/api/2/dropins.js" id="dropboxjs" data-app-key="abc123"></script>';
  const files = project("dropbox", { "index.html": doc().replace("</head>", `${dropbox}</head>`) });
  await run(files, ["init", "--yes"]);
  assert.ok(snapshot(files)["index.html"].includes(TAG) && snapshot(files)["index.html"].includes(dropbox));
});

test("a new .env doesn't get in the way of the project's own", async () => {
  const laravel = project("env-laravel", { artisan: "", ".env.example": "APP_NAME=Shop\nAPP_KEY=\n", ".gitignore": ".env\n", "resources/views/welcome.blade.php": doc() });
  assert.match((await run(laravel, ["init", "--yes"])).out, /Started \.env from \.env\.example/);
  assert.match(fs.readFileSync(path.join(laravel, ".env"), "utf8"), /^APP_NAME=Shop\nAPP_KEY=\n# YouAsked.*\nYOUASKED_KEY=ya_pub_abc\n/);
  const django = project("env-django", { "manage.py": "", ".env.example": "DATABASE_URL=postgres://localhost/shop\n", "templates/base.html": doc() });
  assert.match((await run(django, ["init", "--yes"])).out, /holds only these\. What else this project needs is listed in \.env\.example/);
  assert.doesNotMatch(fs.readFileSync(path.join(django, ".env"), "utf8"), /DATABASE_URL/);
  const running = project("env-running", { artisan: "", ".env": "APP_KEY=base64:abc\n", ".env.example": "APP_KEY=\n", "resources/views/welcome.blade.php": doc() });
  assert.doesNotMatch((await run(running, ["init", "--yes"])).out, /\.env\.example/);
  assert.match(fs.readFileSync(path.join(running, ".env"), "utf8"), /^APP_KEY=base64:abc\n/);
});

test("a package.json that doesn't say what makes the pages: nothing gets installed, just the line to paste", async () => {
  const dir = project("npm-only", { "package.json": { name: "toolbox", devDependencies: { gulp: "5" } } });
  const { code, out } = await run(dir, ["init", "--yes"]);
  assert.equal(code, 0, out);
  assert.ok(out.includes(TAG), out);
  assert.doesNotMatch(out, /npm install|@youasked\/react/);
  assert.deepEqual(JSON.parse(snapshot(dir)["package.json"]), { name: "toolbox", devDependencies: { gulp: "5" } });
  const api = project("npm-api", { "package.json": { dependencies: { express: "5" } }, "server.js": "" });
  const none = await run(api, ["init", "--yes"]);
  assert.equal(none.code, 0, none.out);
  assert.ok(none.out.includes(TAG));
  const flask = await run(project("flask-api", { "requirements.txt": "flask" }), ["init", "--yes"]);
  assert.equal(flask.code, 1);
  assert.match(flask.out, /This is Flask, and I can't find any pages in it/);
  assert.equal(calls.length, 0);
});

test("when the package can't be installed, the code stays as it was, and the next run goes on from there", { skip: process.platform === "win32" }, async () => {
  const dir = project("no-install", next());
  const bin = project("no-install-bin", { npm: "#!/bin/sh\nexit 1\n" });
  fs.chmodSync(path.join(bin, "npm"), 0o755);
  const env = { PATH: `${bin}${path.delimiter}${process.env.PATH}` };
  const failed = await run(dir, ["init", "--yes"], { env });
  assert.equal(failed.code, 1, failed.out);
  assert.match(failed.out, /npm couldn't install @youasked\/react, and says why above\. Your code is untouched\.[\s\S]*npx youasked init[\s\S]*claim\?token=claim_xyz/);
  assert.equal(snapshot(dir)["app/layout.tsx"], LAYOUT);
  assert.match(snapshot(dir)[".env.local"], /ya_pub_abc/);
  fs.writeFileSync(path.join(bin, "npm"), "#!/bin/sh\nexit 0\n");
  const fine = await run(dir, ["init", "--yes"], { env });
  assert.equal(fine.code, 0, fine.out);
  assert.ok(!calls.some((c) => c.url === "/v1/signup"));
  assert.match(snapshot(dir)["app/layout.tsx"], /<FeatureRequests>/);
  assert.match(fine.out, /claim\?token=claim_xyz/, "the link is there again while nobody has claimed it");
  // Where the keys can't be in the folder, they're found by its name: Electron, Flutter, and PHP that shows no whole page.
  fs.writeFileSync(path.join(bin, "npm"), "#!/bin/sh\nexit 1\n");
  // What gets past npm's ERESOLVE for good: in Expo a react-dom that fits, elsewhere a setting that builds read too.
  assert.match(failed.out, /ERESOLVE\?[\s\S]*--legacy-peer-deps[\s\S]*legacy-peer-deps=true in \.npmrc/);
  const EXPO = { main: "expo-router/entry", dependencies: { expo: "~54.0.0", "expo-router": "~6.0.0", react: "19.1.0", "react-native": "0.81.4" } };
  const router = { "app/_layout.tsx": 'import { Stack } from "expo-router";\nexport default function Root() {\n  return <Stack />;\n}\n' };
  const expo = await run(project("no-install-expo", { "package.json": EXPO, ...router }), ["init", "--yes"], { env });
  assert.equal(expo.code, 1, expo.out);
  assert.match(expo.out, /ERESOLVE\?[\s\S]*npx expo install react-dom/);
  assert.doesNotMatch(expo.out, /legacy-peer-deps/);
  const web = await run(project("no-install-expo-web", { "package.json": { ...EXPO, dependencies: { ...EXPO.dependencies, "react-dom": "19.1.0" } }, ...router }), ["init", "--yes"], { env });
  assert.match(web.out, /ERESOLVE\?[\s\S]*--legacy-peer-deps/);
  const electron = project("no-install-electron", { "package.json": { dependencies: { react: "19" }, devDependencies: { vite: "7", electron: "38" } }, "src/main.jsx": 'import App from "./App";\ncreateRoot(el).render(<App />);\n' });
  const flutter = project("no-install-flutter", { "pubspec.yaml": "dependencies:\n  flutter:\n    sdk: flutter\n" });
  const php = project("no-install-php", { "index.html": "<p>half a page</p>\n", "about.php": "<p>x</p>\n" });
  for (const [where, args] of /** @type {[string, string[]][]} */ ([[electron, []], [flutter, ["--keys-only"]], [php, ["--keys-only"]]])) {
    calls.length = 0;
    await run(where, ["init", "--yes", ...args], { env });
    assert.equal(calls.filter((c) => c.url === "/v1/signup").length, 1, where);
    const second = await run(where, ["init", "--yes", ...args], { env });
    assert.match(second.out, /Using your existing app/, where);
    assert.ok(!calls.some((c) => c.url === "/v1/signup"), where);
    assert.match((await run(where, ["doctor"], { env })).out, /YOUASKED_SECRET_KEY is set[\s\S]*Secret key works/, where);
  }
  // All three have the same app here, so its file says three folders, each once, and the keys are in it once.
  const kept = fs.readFileSync(path.join(root, "home/youasked/abc.env"), "utf8");
  for (const where of [electron, flutter, php]) assert.equal(kept.split(`# These keys belong to ${where}\n`).length, 2, kept);
  assert.equal(kept.split("YOUASKED_SECRET_KEY=").length, 2, kept);
});

test("an older React gets the build that brings its own, because our package needs 18", async () => {
  const start = 'import React from "react";\nimport ReactDOM from "react-dom";\nimport App from "./App";\n\nReactDOM.render(<App />, document.getElementById("root"));\n';
  const cra = project("react-17", { "package.json": { dependencies: { react: "^17.0.2", "react-dom": "^17.0.2", "react-scripts": "4" } }, "public/index.html": doc(), "src/index.js": start });
  const { code, out } = await run(cra, ["init", "--yes", "--no-install"]);
  assert.equal(code, 0, out);
  assert.match(out, /Found React 17[\s\S]*npm install @youasked\/js/);
  assert.equal(snapshot(cra)["src/index.js"], `${start.replace('"./App";\n', '"./App";\nimport youasked from "@youasked/js";\n')}\n// Feature requests: people ask and vote here, and hear when what they asked for ships. This key is made to be public.\nyouasked.init({ appKey: "ya_pub_abc", label: "Ask us", apiUrl: "${api}" });\n`);
  const old = project("next-12", { "package.json": { dependencies: { next: "12", react: "17.0.2", "react-dom": "17.0.2" } }, "pages/_app.js": "export default function App({ Component, pageProps }) {\n  return <Component {...pageProps} />;\n}\n", "public/google123.html": doc() });
  const said = await run(old, ["init", "--yes", "--no-install"]);
  assert.match(said.out, /Found Next\.js with React 17[\s\S]*pages\/_app[\s\S]*useEffect\(\(\) => \{\s+(?:│ )?\s*import\("@youasked\/js"\)/);
  // One that an earlier version set up goes on with the keys it has.
  const before = project("react-17-before", { "package.json": { dependencies: { react: "17.0.2", "react-dom": "17.0.2", "react-scripts": "4", "@youasked/js": "0.7.2" } }, "src/index.js": start, ".gitignore": ".env.local\n", ".env.local": "REACT_APP_YOUASKED_KEY=ya_pub_abc\nYOUASKED_SECRET_KEY=ya_sec_def\n" });
  const on = await run(before, ["init", "--yes"]);
  assert.equal(on.code, 0, on.out);
  assert.match(on.out, /Using your existing app/);
  assert.match(snapshot(before)["src/index.js"], /youasked\.init\(\{ appKey: "ya_pub_abc"/);
  assert.equal(snapshot(before)[".env"], undefined);
  assert.equal(detectProject(project("react-both", { "package.json": { dependencies: { react: "^16.8 || ^17 || ^18", vite: "5" } } }))?.kind, "vite");
});

test("a FeatureRequests of the project's own isn't taken for ours", async () => {
  const own = "export function FeatureRequests() {\n  return <section>Our roadmap</section>;\n}\n";
  const page = 'import { FeatureRequests } from "@/components/feature-requests";\nexport default function P() {\n  return <FeatureRequests />;\n}\n';
  const dir = project("own-named", next({ "components/feature-requests.tsx": own, "app/roadmap/page.tsx": page }));
  const { code, out } = await run(dir, ["init", "--yes", "--no-install"]);
  assert.equal(code, 0, out);
  assert.match(out, /Your project has a FeatureRequests of its own, in components\/feature-requests\.tsx, so I haven't touched your code/);
  assert.match(out, /Save this as components\/youasked\.tsx, and put <YouAskedWidget> from it around \{children\} in app\/layout\.tsx:[\s\S]*export function YouAskedWidget/);
  assert.deepEqual([snapshot(dir)["app/layout.tsx"], snapshot(dir)["components/feature-requests.tsx"]], [LAYOUT, own]);
  assert.match((await run(dir, ["doctor"])).out, /Couldn't find the widget in your code/);
  // Done by hand as it says, and doctor sees it.
  fs.writeFileSync(path.join(dir, "components/youasked.tsx"), 'export function YouAskedWidget({ children }) {\n  return <YouAsked appKey="ya_pub_abc">{children}</YouAsked>;\n}\n');
  assert.match((await run(dir, ["doctor"])).out, /The widget is in components\/youasked\.tsx/);
  // Theirs from a package, in an Expo app. And ours beside theirs, each found by where it's imported from.
  const expo = project("own-expo", { "package.json": { dependencies: { expo: "55" } }, "tsconfig.json": {}, "App.tsx": 'import { FeatureRequests } from "@acme/ui";\nexport default function App() {\n  return <FeatureRequests />;\n}\n' });
  const said = await run(expo, ["init", "--yes", "--no-install"]);
  assert.match(said.out, /has a FeatureRequests of its own, in App\.tsx[\s\S]*Save this as components\/YouAskedWidget\.tsx/);
  assert.equal(snapshot(expo)["components/FeatureRequests.tsx"], undefined);
  const both = project("own-both", next({ "app/layout.tsx": `import { FeatureRequests } from "../lib/feature-requests";\n${LAYOUT.replace("{children}", "<FeatureRequests>{children}</FeatureRequests>")}`, "lib/feature-requests.tsx": 'export function FeatureRequests({ children }) {\n  return <YouAsked appKey="ya_pub_abc">{children}</YouAsked>;\n}\n', "components/feature-requests.tsx": own, "app/roadmap/page.tsx": page }));
  const wiring = findWiring(/** @type {any} */ (detect(both)));
  assert.deepEqual([wiring.used, wiring.theirs, wiring.idle], [["app/layout.tsx"], [], false]);
  // A page of theirs that comes later changes nothing, and neither does loading ours only when it's needed.
  const later = project("own-later", next());
  await run(later, ["init", "--yes", "--no-install"]);
  fs.mkdirSync(path.join(later, "app/admin"));
  fs.writeFileSync(path.join(later, "app/admin/page.tsx"), "export default function FeatureRequests() {\n  return <table />;\n}\n");
  const again = await run(later, ["init", "--yes", "--no-install"]);
  assert.doesNotMatch(again.out, /of its own|YouAskedWidget/);
  assert.match((await run(later, ["doctor"])).out, /The widget is in components\/feature-requests\.tsx/);
  for (const load of ['dynamic(() => import("@/components/feature-requests").then((m) => m.FeatureRequests), { ssr: false })', 'React.lazy(async () => ({ default: (await import("../components/feature-requests")).FeatureRequests }))']) {
    fs.writeFileSync(path.join(later, "app/layout.tsx"), `const FeatureRequests = ${load};\n${LAYOUT.replace("{children}", "<FeatureRequests>{children}</FeatureRequests>")}`);
    assert.deepEqual(findWiring(/** @type {any} */ (detect(later))).used, ["app/layout.tsx"], load);
  }
});

test("Next.js halfway between its two routers: the widget is in both", async () => {
  const APP = "export default function App({ Component, pageProps }) {\n  return <Component {...pageProps} />;\n}\n";
  const dir = project("next-both", next({ "pages/_app.tsx": APP, "pages/index.tsx": "" }));
  await run(dir, ["init", "--yes", "--no-install"]);
  const made = snapshot(dir);
  assert.match(made["app/layout.tsx"], /<FeatureRequests>/);
  assert.match(made["pages/_app.tsx"], /import \{ FeatureRequests \} from "@\/components\/feature-requests";[\s\S]*<FeatureRequests><Component \{\.\.\.pageProps\} \/><\/FeatureRequests>/);
  await run(dir, ["init", "--yes", "--no-install"]);
  assert.deepEqual(snapshot(dir), made);
  // Without a pages/_app there's one now. A leftover error page or an API isn't a reason for it.
  const bare = project("next-bare", next({ "pages/about.tsx": "" }));
  await run(bare, ["init", "--yes", "--no-install"]);
  assert.match(snapshot(bare)["pages/_app.tsx"], /<FeatureRequests>\n {6}<Component \{\.\.\.pageProps\} \/>\n {4}<\/FeatureRequests>/);
  const left = project("next-left", next({ "pages/_error.tsx": "", "pages/api/hi.js": "" }));
  await run(left, ["init", "--yes", "--no-install"]);
  assert.equal(snapshot(left)["pages/_app.tsx"], undefined);
  // Two layouts, and it's not for us to pick one: doctor doesn't call that done. An _app with more on its line is fine.
  const layouts = project("next-two", next({ "app/(a)/layout.tsx": LAYOUT, "app/(b)/layout.tsx": LAYOUT, "pages/old.tsx": "", "pages/_app.tsx": APP.replace("{...pageProps}", "{...pageProps} key={router.asPath}"), "node_modules/@youasked/react/package.json": "{}" }, { "@youasked/react": "0.14.2" }));
  fs.rmSync(path.join(layouts, "app/layout.tsx"));
  await run(layouts, ["init", "--yes", "--no-install"]);
  assert.match(snapshot(layouts)["pages/_app.tsx"], /<FeatureRequests><Component \{\.\.\.pageProps\} key=\{router\.asPath\} \/><\/FeatureRequests>/);
  const half = await run(layouts, ["doctor"]);
  assert.match(half.out, /Your pages in app\/ don't have it yet\. Put <FeatureRequests> around \{children\} in your root layout[\s\S]*Works, but not on every page yet/);
  // The _app goes where Next.js looks for it, under the name it wants.
  const src = project("next-src", next({ "src/pages/nothing.txt": "", "pages/about.tsx": "" }));
  await run(src, ["init", "--yes", "--no-install"]);
  assert.deepEqual(Object.keys(snapshot(src)).filter((f) => f.includes("_app")), ["pages/_app.tsx"]);
  const ended = project("next-ended", next({ "pages/about.page.tsx": "", "pages/_app.page.tsx": APP, "pages/_app.test.tsx": "" }));
  await run(ended, ["init", "--yes", "--no-install"]);
  assert.match(snapshot(ended)["pages/_app.page.tsx"], /<FeatureRequests><Component/);
  for (const [ends, file] of [['["page.tsx", "page.ts"]', "pages/_app.page.tsx"], ['["mdx", "tsx"]', "pages/_app.tsx"], ['["tsx", "ts"].map((e) => `page.${e}`)', undefined]]) {
    const named = project("next-ends", next({ "pages/about.page.tsx": "", "next.config.ts": `export default { pageExtensions: ${ends} };\n` }));
    await run(named, ["init", "--yes", "--no-install"]);
    assert.deepEqual(Object.keys(snapshot(named)).filter((f) => f.includes("_app")), [file].filter(Boolean), ends);
    fs.rmSync(named, { recursive: true });
  }
  // In an Electron app there's no server to sign anybody on, so no route that would wait for a key.
  const desk = project("next-electron", next({ "package.json": { dependencies: { next: "16", react: "19", "@clerk/nextjs": "6" }, devDependencies: { electron: "38" } } }));
  await run(desk, ["init", "--yes", "--no-install"]);
  assert.ok(!Object.keys(snapshot(desk)).some((f) => f.includes("identity")));
  // Only an API or a sitemap in app/, and every page in pages/.
  assert.equal(detectProject(project("next-api", { "package.json": { dependencies: { next: "16" } }, "app/api/hi/route.js": "", "pages/index.tsx": "" }))?.kind, "next-pages");
});

test("React with another bundler: wrapped where the app starts, with nothing that only works in one of them", async () => {
  const dir = project("webpack", { "package.json": { name: "board", dependencies: { react: "19", "react-dom": "19" }, devDependencies: { webpack: "5" } }, "src/index.jsx": 'import { createRoot } from "react-dom/client";\nimport App from "./App";\n\ncreateRoot(document.getElementById("root")).render(<App />);\n' });
  const { code, out } = await run(dir, ["init", "--yes", "--no-install"]);
  assert.equal(code, 0, out);
  const files = snapshot(dir);
  assert.match(files["src/index.jsx"], /render\(<FeatureRequests><App \/><\/FeatureRequests>\)/);
  assert.match(files["src/feature-requests.jsx"], /appKey="ya_pub_abc"/);
  assert.doesNotMatch(files["src/feature-requests.jsx"], /process\.env|import\.meta|children }:/);
});

test("when it can't tell which page, it changes none and gives the line to paste", async () => {
  const two = project("site-two", { "manage.py": "", "shop/templates/base.html": doc(), "blog/templates/base.html": doc() });
  const before = snapshot(two);
  const { out } = await run(two, ["init", "--yes"]);
  assert.match(out, /Put this line just before <\/body>.*usually templates\/base\.html.*I found .*templates\/base\.html/);
  assert.ok(out.includes(TAG));
  for (const f of ["shop/templates/base.html", "blog/templates/base.html"]) assert.equal(snapshot(two)[f], before[f]);
  const none = project("site-none", { "manage.py": "" });
  assert.ok((await run(none, ["init", "--yes"])).out.includes(TAG));
  const ext = project("site-extension", { "manifest.json": { manifest_version: 3 }, "popup.html": doc() });
  const said = await run(ext, ["init", "--yes"]);
  assert.match(said.out, /can't load scripts from the web/);
  assert.match(said.out, /<script src="youasked\.js" data-app-key="ya_pub_abc"/);
  assert.equal(snapshot(ext)["popup.html"], doc());
});

test("a different app's key in the pages stops it before anything is sent", async () => {
  const dir = project("site-conflict", { "manage.py": "", "templates/base.html": tagged(doc()), ".env": "YOUASKED_KEY=ya_pub_other\nYOUASKED_SECRET_KEY=ya_sec_other\n" });
  const { code, out } = await run(dir, ["init", "--yes"]);
  assert.equal(code, 1);
  assert.match(out, /different YouAsked keys/);
  assert.equal(calls.length, 0);
  const checked = await run(dir, ["doctor"]);
  assert.equal(checked.code, 1);
  assert.match(checked.out, /templates\/base\.html has a different publishable key than \.env/);
  assert.doesNotMatch(checked.out, /ya_pub_other|ya_sec_/);
});

test("says what a Content-Security-Policy has to allow, and ignores one that's commented out", async () => {
  const strict = project("site-strict", { "package.json": { dependencies: { express: "5", helmet: "8" } }, "server.js": "app.use(helmet());", "views/layout.ejs": doc() });
  const { out } = await run(strict, ["init", "--yes"]);
  assert.match(out, /server\.js sets a Content-Security-Policy/);
  assert.match(out, /script-src https:\/\/cdn\.jsdelivr\.net/);
  const loose = project("site-loose", { "config/routes.rb": "", "config/initializers/content_security_policy.rb": "# policy.script_src :self\n# config.content_security_policy", "app/views/layouts/application.html.erb": doc() });
  assert.doesNotMatch((await run(loose, ["init", "--yes"])).out, /Content-Security-Policy/);
});

test("the site's own colour: a class on its buttons, Tailwind from a script tag, or a kit it links to", () => {
  const look = (/** @type {string} */ name, /** @type {Record<string, any>} */ files) => findLook(/** @type {any} */ (detect(project(`look-${name}`, files))));
  assert.deepEqual(look("class", { "index.html": '<body><button class="play big">Go</button></body>', "style.css": ":root { --amber: #d97a12 } .play { background: var(--amber) }" }), { accent: "var(--amber)", from: "your .play style" });
  assert.deepEqual(look("static", { "manage.py": "", "static/css/site.css": ":root { --brand: #c2410c } .button { background: var(--brand) }" }), { accent: "var(--brand)", from: "your .button style" });
  assert.deepEqual(look("cdn", { "index.html": '<script src="https://cdn.tailwindcss.com"></script><body><a class="px-4 bg-indigo-600 text-white">Go</a></body>' }), { accent: "#4f46e5", from: "indigo-600, like your buttons" });
  assert.deepEqual(look("cdn-own", { "index.html": `<script src="https://cdn.tailwindcss.com"></script><script>tailwind.config = { theme: { extend: { colors: { brand: '#7a2e8e' } } } }</script><body><button class="bg-brand text-white">Go</button></body>` }), { accent: "#7a2e8e", from: "brand, like your buttons" });
  assert.deepEqual(look("rails", { "config/routes.rb": "", "app/assets/tailwind/application.css": '@import "tailwindcss";', "app/views/posts/_form.html.erb": '<%= form.submit class: "rounded-md px-3.5 bg-blue-600 hover:bg-blue-500 text-white" %>' }), { accent: "var(--color-blue-600)", from: "blue-600, like your buttons" });
  assert.deepEqual(look("bootstrap", { "index.html": '<link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.8/dist/css/bootstrap.min.css"><body></body>' }), { follows: "Bootstrap's main colour" });
  assert.equal(look("none", { "index.html": "<body><button>Go</button></body>" }), null);
  // One theme's near-black is another's white, and a white button on a white page is no button at all.
  assert.equal(look("themes", { "index.html": "<body></body>", "dark.css": ":root { --box: #111 }", "light.css": ":root { --box: #fff }", "site.css": ".button { background: var(--box) }" }), null);
  assert.deepEqual(look("hex", { "index.html": '<script src="https://cdn.tailwindcss.com"></script><body><a class="bg-[#1b1b18] text-white">Go</a></body>' }), { accent: "#1b1b18", from: "like your buttons" });
});

test("Vue, Svelte, Angular, Nuxt and Astro: started where the app starts, in the file's own style", async () => {
  const note = "// Feature requests: people ask and vote here, and hear when what they asked for ships. This key is made to be public.\n";
  const call = () => `youasked.init({ appKey: "ya_pub_abc", label: "Ask us", apiUrl: "${api}" });`;
  const single = (/** @type {string} */ s) => s.replace(/"/g, "'").replace(/;$/, "");
  const index = '<body><div id="app"></div><script type="module" src="/src/main.ts"></script></body>';
  /** @type {Record<string, [Record<string, any>, string, () => string]>} */
  const apps = {
    vue: [{ "package.json": { dependencies: { vue: "3" }, devDependencies: { vite: "7" } }, "index.html": index, "src/main.ts": "import { createApp } from 'vue'\nimport App from './App.vue'\n\ncreateApp(App).mount('#app')\n" }, "src/main.ts", () => `import { createApp } from 'vue'\nimport App from './App.vue'\nimport youasked from '@youasked/js'\n\ncreateApp(App).mount('#app')\n\n${note}${single(call())}\n`],
    svelte: [{ "package.json": { devDependencies: { svelte: "5", vite: "7" } }, "index.html": index, "src/main.ts": 'import { mount } from "svelte";\nconst app = mount(App, {});\nexport default app;\n' }, "src/main.ts", () => `import { mount } from "svelte";\nimport youasked from "@youasked/js";\nconst app = mount(App, {});\nexport default app;\n\n${note}${call()}\n`],
    plain: [{ "package.json": { devDependencies: { vite: "7" } }, "index.html": '<body><script type="module" src="./main.js"></script></body>', "main.js": "function init() {}\ninit();\n" }, "main.js", () => `import youasked from "@youasked/js";\n\nfunction init() {}\ninit();\n\n${note}${call()}\n`],
    angular: [{ "package.json": { dependencies: { "@angular/core": "21" } }, "tsconfig.json": {}, "src/index.html": "<body></body>", "src/main.ts": "import { App } from './app/app';\n\nbootstrapApplication(App);\n" }, "src/main.ts", () => `import { App } from './app/app';\nimport youasked from '@youasked/js';\n\nbootstrapApplication(App);\n\n${note}${call().replace(/"/g, "'")}\n`],
    kit: [{ "package.json": { devDependencies: { "@sveltejs/kit": "2", svelte: "5", vite: "7", typescript: "5" } }, "src/app.html": "<body></body>" }, "src/hooks.client.ts", () => `import youasked from "@youasked/js";\n\n${note}${call()}\n`],
    nuxt: [{ "package.json": { dependencies: { nuxt: "4" } }, "nuxt.config.ts": "export default defineNuxtConfig({})", "app/app.vue": "" }, "app/plugins/youasked.client.ts", () => `import youasked from "@youasked/js";\n\n${note}export default defineNuxtPlugin(() => {\n  ${call()}\n});\n`],
    nuxt3: [{ "package.json": { dependencies: { nuxt: "3" } }, "nuxt.config.ts": "export default defineNuxtConfig({})", "app.vue": "" }, "plugins/youasked.client.ts", () => `import youasked from "@youasked/js";\n\n${note}export default defineNuxtPlugin(() => {\n  ${call()}\n});\n`],
    astro: [{ "package.json": { dependencies: { astro: "5" } }, "src/layouts/BaseLayout.astro": doc("<slot />"), "src/pages/index.astro": "<BaseLayout />" }, "src/layouts/BaseLayout.astro", () => doc("<slot />").replace("\n  </body>", `\n    <script>\n      import youasked from "@youasked/js";\n      ${call()}\n    </script>\n  </body>`)],
  };
  for (const [name, [files, entry, want]] of Object.entries(apps)) {
    const dir = project(`web-${name}`, files);
    const { code, out } = await run(dir, ["init", "--yes", "--no-install"]);
    assert.equal(code, 0, out);
    assert.equal(snapshot(dir)[entry], want(), name);
    const after = snapshot(dir);
    await run(dir, ["init", "--yes", "--no-install"]);
    assert.deepEqual(snapshot(dir), after, `${name}, again`);
    const checked = await run(dir, ["doctor"]);
    assert.match(checked.out, new RegExp(`The widget is in ${entry.replace(/[.]/g, "\\.")}\\n`), name);
    assert.doesNotMatch(checked.out, /Couldn't find the widget/);
  }
  // No starting file to be found: the script tag in index.html does the same job.
  const odd = project("web-odd", { "package.json": { dependencies: { vue: "3", quasar: "2" } }, "index.html": doc() });
  await run(odd, ["init", "--yes", "--no-install"]);
  assert.ok(snapshot(odd)["index.html"].includes(TAG));
});

test("the publishable key is in the code, so a deploy works without setting anything", async () => {
  const next = project("key-next", { "package.json": { dependencies: { next: "16", react: "19" } }, "tsconfig.json": {}, "app/layout.tsx": "export default function L({ children }) {\n  return <body>{children}</body>;\n}\n" });
  const { out } = await run(next, ["init", "--yes", "--no-install"]);
  assert.match(snapshot(next)["components/feature-requests.tsx"], /appKey=\{process\.env\.NEXT_PUBLIC_YOUASKED_KEY \|\| "ya_pub_abc"\}/);
  assert.doesNotMatch(out, /When you deploy/);
  const expo = project("key-expo", { "package.json": { dependencies: { expo: "55" } }, "tsconfig.json": {} });
  await run(expo, ["init", "--yes", "--no-install"]);
  assert.match(snapshot(expo)["components/FeatureRequests.tsx"], /appKey=\{process\.env\.EXPO_PUBLIC_YOUASKED_KEY \|\| "ya_pub_abc"\}/);
  // The launcher shows straight away, and clears the tabs.
  const tabs = project("key-expo-tabs", { "package.json": { dependencies: { expo: "58" } }, "tsconfig.json": { compilerOptions: { paths: { "@/*": ["./src/*"] } } }, "src/app/_layout.tsx": "export default function L() {\n  return <Nav />;\n}\n", "src/components/nav.tsx": "export const Nav = () => <NativeTabs />;" });
  const said = await run(tabs, ["init", "--yes", "--no-install"]);
  assert.match(snapshot(tabs)["src/components/FeatureRequests.tsx"], /import \{ Platform \}[\s\S]*trigger="floating" offset=\{Platform\.OS === "android" \? 92 : 60\}/);
  assert.match(snapshot(tabs)["src/app/_layout.tsx"], /^import \{ FeatureRequests \} from "@\/components\/FeatureRequests";\n[\s\S]*<FeatureRequests>\n      <Nav \/>\n    <\/FeatureRequests>/);
  assert.match(said.out, /Rather have it in your settings screen/);
  assert.doesNotMatch(said.out, /Wrap your root/);
});

test("phone apps: the steps carry the key, and doctor finds it in the code", async () => {
  const ios = project("ios", { "Ember.xcodeproj/project.pbxproj": "", "Ember/EmberApp.swift": "@main struct EmberApp: App {}" });
  const { code, out } = await run(ios, ["init", "--yes"]);
  assert.equal(code, 0, out);
  // With an API of your own, the phone has to know its address too.
  assert.ok(out.includes(`YouAsked.configure(appKey: "ya_pub_abc", apiURL: URL(string: "${api}")!)`), out);
  const before = await run(ios, ["doctor"]);
  assert.match(before.out, /Couldn't find the widget in your code. I looked for YouAsked\.configure/);
  const swift = 'import YouAsked\ninit() { YouAsked.configure(appKey: "ya_pub_abc") }\nContentView().youAsked()\n';
  fs.writeFileSync(path.join(ios, "Ember/EmberApp.swift"), swift);
  const checked = await run(ios, ["doctor", "--send"]);
  assert.equal(checked.code, 0, checked.out);
  assert.match(checked.out, /The widget starts in Ember\/EmberApp\.swift/);
  fs.writeFileSync(path.join(ios, "Ember/EmberApp.swift"), swift.replace("import", "@preconcurrency private import"));
  assert.match((await run(ios, ["doctor"])).out, /All good/);
  // The key in the code is one thing. Without the import, the package or anything that opens it, nobody sees a widget.
  for (const [code, project, says] of /** @type {[string, string, RegExp][]} */ ([
    [swift.replace("import YouAsked\n", ""), "", /Ember\/EmberApp\.swift uses YouAsked without import YouAsked/],
    [swift.replace(".youAsked()", ""), "", /Nothing opens the widget yet\. Add \.youAsked\(\)/],
    [swift, "// !$*UTF8*$!\n{ objects = {}; }", /The YouAsked package isn't in Ember\.xcodeproj yet\. In Xcode, choose File > Add Package Dependencies/],
  ])) {
    fs.writeFileSync(path.join(ios, "Ember/EmberApp.swift"), code);
    fs.writeFileSync(path.join(ios, "Ember.xcodeproj/project.pbxproj"), project);
    const said = await run(ios, ["doctor"]);
    assert.equal(said.code, 1, said.out);
    assert.match(said.out, says);
    assert.match(said.out, /1 problem found/);
  }
  const android = project("android", { "settings.gradle.kts": "", "app/src/main/AndroidManifest.xml": "" });
  const droid = await run(android, ["init", "--yes"]);
  assert.match(droid.out, /Found an Android project/);
  assert.ok(droid.out.includes(`YouAsked.configure(this, appKey = "ya_pub_abc", apiUrl = "${api}")`), droid.out);
  const start = path.join(android, "app/src/main/java/App.kt");
  fs.mkdirSync(path.dirname(start), { recursive: true });
  fs.writeFileSync(start, 'YouAsked.configure(this, appKey = "ya_pub_abc")\n');
  const half = await run(android, ["doctor"]);
  assert.match(half.out, /library isn't in your Gradle files yet[\s\S]*Nothing opens the widget yet\. Wrap your UI in YouAskedHost[\s\S]*2 problems found/);
  fs.appendFileSync(start, "setContent { YouAskedHost { AppContent() } }\n");
  fs.writeFileSync(path.join(android, "app/build.gradle.kts"), 'implementation("com.github.youasked:youasked:0.1.0")');
  assert.match((await run(android, ["doctor"])).out, /The widget starts in app\/src\/main\/java\/App\.kt\n[\s\S]*All good/);
  for (const list of ["gradle/dependencies.gradle", "buildSrc/src/main/kotlin/Libs.kt"]) {
    fs.writeFileSync(path.join(android, "app/build.gradle.kts"), "implementation(Libs.youasked)\n".replace("youasked", "asks"));
    fs.mkdirSync(path.dirname(path.join(android, list)), { recursive: true });
    fs.writeFileSync(path.join(android, list), 'const val asks = "com.github.youasked:youasked:0.1.0"\n');
    assert.match((await run(android, ["doctor"])).out, /All good/, list);
    fs.rmSync(path.join(android, list));
  }
});

/** An id in that file. */
const t = (/** @type {string} */ a, /** @type {number} */ n) => `${a}000000000000000000000${n}`;

/** A project file the way Xcode writes it, cut down to what an app needs. `exceptions` is a target the app's start is an exception for. */
const xcode = (apps = ["Ember"], builds = "IPHONEOS_DEPLOYMENT_TARGET = 18.0; SDKROOT = iphoneos;", exceptions = "") => {
  return `// !$*UTF8*$!
{
	archiveVersion = 1;
	objectVersion = 77;
	objects = {

${exceptions && `/* Begin PBXFileSystemSynchronizedBuildFileExceptionSet section */
		${t("B", 0)} /* Exceptions */ = {
			isa = PBXFileSystemSynchronizedBuildFileExceptionSet;
			membershipExceptions = (
				EmberApp.swift,
			);
			target = ${exceptions};
		};
/* End PBXFileSystemSynchronizedBuildFileExceptionSet section */

`}/* Begin PBXFileSystemSynchronizedRootGroup section */
${apps.map((name, i) => `		${t("D", i)} /* ${name} */ = {
			isa = PBXFileSystemSynchronizedRootGroup;
			exceptions = (
				${t("B", i)} /* Exceptions */,
			);
			path = ${name};
			sourceTree = "<group>";
		};
`).join("")}/* End PBXFileSystemSynchronizedRootGroup section */

/* Begin PBXFrameworksBuildPhase section */
${apps.map((_, i) => `		${t("F", i)} /* Frameworks */ = {
			isa = PBXFrameworksBuildPhase;
			files = (
			);
		};
`).join("")}/* End PBXFrameworksBuildPhase section */

/* Begin PBXGroup section */
		${t("E", 1)} = {
			isa = PBXGroup;
			children = (
${apps.map((name, i) => `				${t("D", i)} /* ${name} */,\n`).join("")}			);
			sourceTree = "<group>";
		};
/* End PBXGroup section */

/* Begin PBXNativeTarget section */
${apps.map((name, i) => `		${t("A", i)} /* ${name} */ = {
			isa = PBXNativeTarget;
			buildConfigurationList = ${t("C", name === "Watch" ? 7 : 9)};
			buildPhases = (
				${t("F", i)} /* Frameworks */,
			);
			fileSystemSynchronizedGroups = (
				${t("D", i)} /* ${name} */,
			);
			name = ${name};
			productName = ${name};
			productType = "com.apple.product-type.${name.endsWith("Extension") ? "app-extension" : "application"}";
		};
`).join("")}/* End PBXNativeTarget section */

/* Begin PBXProject section */
		${t("E", 0)} /* Project object */ = {
			isa = PBXProject;
			buildConfigurationList = ${t("C", 0)};
			mainGroup = ${t("E", 1)};
			targets = (
${apps.map((name, i) => `				${t("A", i)} /* ${name} */,\n`).join("")}			);
		};
/* End PBXProject section */

/* Begin XCBuildConfiguration section */
		${t("C", 1)} /* Release */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
				${builds}
			};
			name = Release;
		};
		${t("C", 8)} /* Release */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
				PRODUCT_NAME = Ember;
			};
			name = Release;
		};
		${t("C", 6)} /* Release */ = {
			isa = XCBuildConfiguration;
			buildSettings = {
				SDKROOT = watchos;
			};
			name = Release;
		};
/* End XCBuildConfiguration section */

/* Begin XCConfigurationList section */
		${t("C", 0)} = {
			isa = XCConfigurationList;
			buildConfigurations = (
				${t("C", 1)} /* Release */,
			);
		};
		${t("C", 9)} = {
			isa = XCConfigurationList;
			buildConfigurations = (
				${t("C", 8)} /* Release */,
			);
		};
		${t("C", 7)} = {
			isa = XCConfigurationList;
			buildConfigurations = (
				${t("C", 6)} /* Release */,
			);
		};
/* End XCConfigurationList section */
	};
	rootObject = ${t("E", 0)} /* Project object */;
}
`;
};
const EMBER = "import SwiftUI\n\n@main\nstruct EmberApp: App {\n    /// The windows.\n    var body: some Scene {\n        WindowGroup {\n            RootView()\n                .tint(.orange)\n        }\n    }\n}\n";

test("an Xcode project gets the package and the code, and the steps when that's not safe", { skip: process.platform !== "darwin" }, async () => {
  const files = { "Ember.xcodeproj/project.pbxproj": xcode(), "Ember/EmberApp.swift": EMBER, "Ember/RootView.swift": "struct RootView: View { var body: some View { TabView { Text(\"a\") } } }\n", "Ember/Assets.xcassets/AccentColor.colorset/Contents.json": '{"colors":[{"color":{"components":{"red":"1"}}}]}' };
  const dir = project("ember", files);
  const { code, out } = await run(dir, ["init", "--yes"]);
  assert.equal(code, 0, out);
  const made = snapshot(dir);
  assert.equal(made["Ember/EmberApp.swift"], EMBER.replace("import SwiftUI\n", "import SwiftUI\nimport YouAsked\n").replace("    /// The", `    init() {\n        YouAsked.configure(appKey: "ya_pub_abc", apiURL: URL(string: "${api}")!)\n        YouAsked.appearance = Appearance(accent: Color("AccentColor"))\n    }\n\n    /// The`).replace(".tint(.orange)", ".tint(.orange)\n                .youAsked(offset: 60)"));
  const pbx = JSON.parse(spawnSync("plutil", ["-convert", "json", "-o", "-", path.join(dir, "Ember.xcodeproj/project.pbxproj")], { encoding: "utf8" }).stdout).objects;
  const of = (/** @type {string} */ isa) => Object.entries(pbx).filter(([, o]) => o.isa === isa);
  const [[product, { productName, package: ref }]] = of("XCSwiftPackageProductDependency");
  assert.deepEqual([productName, pbx[ref].repositoryURL, pbx[ref].requirement], ["YouAsked", "https://github.com/youasked/youasked", { kind: "upToNextMajorVersion", minimumVersion: "0.1.0" }]);
  assert.deepEqual([of("PBXNativeTarget")[0][1].packageProductDependencies, of("PBXProject")[0][1].packageReferences], [[product], [ref]]);
  assert.equal(pbx[of("PBXFrameworksBuildPhase")[0][1].files[0]].productRef, product);
  assert.doesNotMatch(out, /Add Package Dependencies…/);
  const again = await run(dir, ["init", "--yes"]);
  assert.match(again.out, /The YouAsked package is already in Ember\.xcodeproj[\s\S]*It's already in Ember\/EmberApp\.swift/);
  assert.deepEqual(snapshot(dir), made);
  assert.match((await run(dir, ["doctor"])).out, /The widget starts in Ember\/EmberApp\.swift\n[\s\S]*All good/);

  // A watch app next to it has a start of its own, and its tabs aren't the iPhone's.
  const wrist = project("ember-watch", { ...files, "Ember.xcodeproj/project.pbxproj": xcode(["Ember", "Watch"]), "Ember/RootView.swift": "", "Watch/WatchApp.swift": EMBER.replace("EmberApp", "WatchApp").replace("RootView()", "TabView { Text(\"a\") }") });
  await run(wrist, ["init", "--yes"]);
  assert.match(snapshot(wrist)["Ember/EmberApp.swift"], /YouAsked\.configure[\s\S]*\.youAsked\(\)\n/);
  assert.doesNotMatch(snapshot(wrist)["Watch/WatchApp.swift"], /YouAsked/);

  // Its screens can sit in a package of its own, tabs and all.
  const apiece = project("ember-packed", { ...files, "Ember/RootView.swift": "", "Kit/Package.swift": "", "Kit/Sources/Kit/Tabs.swift": files["Ember/RootView.swift"] });
  await run(apiece, ["init", "--yes"]);
  assert.match(snapshot(apiece)["Ember/EmberApp.swift"], /\.youAsked\(offset: 60\)/);

  // Two apps in one project, one that XcodeGen makes, a UIKit app, one whose first screen depends on something, one
  // for the Mac too, and one for an iOS we don't support.
  const steps = /In Xcode, choose File > Add Package Dependencies…, paste https:\/\/github\.com\/youasked\/youasked/;
  const two = project("ember-two", { ...files, "Ember.xcodeproj/project.pbxproj": xcode(["Ember", "Other"]) });
  // The app's start is compiled into a share sheet too, or not into the app at all.
  const shared = project("ember-shared", { ...files, "Ember.xcodeproj/project.pbxproj": xcode(["Ember", "ShareExtension"], undefined, t("A", 1)) });
  const wrists = project("ember-wrists", { ...files, "Ember.xcodeproj/project.pbxproj": xcode(["Ember", "Watch"], undefined, t("A", 1)) });
  const apart = project("ember-apart", { ...files, "Ember.xcodeproj/project.pbxproj": xcode(["Ember"], undefined, t("A", 0)) });
  const gen = project("ember-gen", { ...files, "project.yml": "targets:\n  Ember: {}\n" });
  const uikit = project("ember-uikit", { "Ember.xcodeproj/project.pbxproj": xcode(), "Ember/AppDelegate.swift": "@main class AppDelegate: UIResponder, UIApplicationDelegate {}" });
  const both = project("ember-both", { ...files, "Ember.xcodeproj/project.pbxproj": xcode(["Ember"], 'IPHONEOS_DEPLOYMENT_TARGET = 18.0; SDKROOT = auto; SUPPORTED_PLATFORMS = "iphoneos iphonesimulator macosx";') });
  const old = project("ember-old", { ...files, "Ember.xcodeproj/project.pbxproj": xcode(["Ember"], "IPHONEOS_DEPLOYMENT_TARGET = 14.0; SDKROOT = iphoneos;") });
  const either = project("ember-if", { ...files, "Ember/EmberApp.swift": EMBER.replace("RootView()\n                .tint(.orange)", "if ready {\n                RootView()\n            }") });
  for (const [where, changes, says] of /** @type {[string, boolean, RegExp][]} */ ([
    [two, false, steps],
    [gen, false, /project\.yml and run it again:\n[\s\S]*- package: YouAsked/],
    [uikit, true, /didFinishLaunchingWithOptions[\s\S]*UIHostingController\(rootView: YAFeatureBoard\(\)\)/],
    [either, true, /Configure once and add the modifier to your root view/],
    [shared, true, /Ember\/EmberApp\.swift is part of ShareExtension too, which doesn't have the package\. So I haven't touched it[\s\S]*These lines have to stay out of ShareExtension: put them between #if and #endif/],
    [wrists, true, /Ember\/EmberApp\.swift is part of Watch too[\s\S]*The #if keeps it out of Watch:\s+(?:│ )?#if os\(iOS\)/],
    [apart, true, /Configure once and add the modifier to your root view/],
    [both, false, /your app runs on the Mac too: under General[\s\S]*#if os\(iOS\)\s+(?:│ )?import YouAsked/],
    [old, false, /It needs iOS 15, and Ember still supports iOS 14/],
  ])) {
    const before = snapshot(where);
    const said = await run(where, ["init", "--yes"]);
    assert.equal(said.code, 0, said.out);
    assert.match(said.out, says);
    const after = snapshot(where);
    assert.equal(after["Ember.xcodeproj/project.pbxproj"] !== before["Ember.xcodeproj/project.pbxproj"], changes, where);
    for (const f of Object.keys(before)) if (f.endsWith(".swift")) assert.equal(after[f], before[f]);
  }
  assert.equal(addPackage("{ objects = { }; }"), null);
  // Done by hand all the same, or by an earlier version: doctor sees that it can't build, and not when an #if is there.
  const start = path.join(wrists, "Ember/EmberApp.swift");
  fs.writeFileSync(start, snapshot(dir)["Ember/EmberApp.swift"]);
  const broken = await run(wrists, ["doctor"]);
  assert.match(broken.out, /Ember\/EmberApp\.swift is part of Watch too, which doesn't have the package, so that won't build[\s\S]*1 problem found/);
  fs.writeFileSync(start, snapshot(dir)["Ember/EmberApp.swift"].replace("import YouAsked\n", "#if os(iOS)\nimport YouAsked\n#endif\n"));
  assert.match((await run(wrists, ["doctor"])).out, /All good/);

  // The Mac on its own has no widget, so nothing is made.
  calls.length = 0;
  const mac = project("ember-mac", { ...files, "Ember.xcodeproj/project.pbxproj": xcode(["Ember"], "MACOSX_DEPLOYMENT_TARGET = 14.0; SDKROOT = macosx;") });
  const was = snapshot(mac);
  const stopped = await run(mac, ["init", "--yes"]);
  assert.equal(stopped.code, 1);
  assert.match(stopped.out, /Ember runs on the Mac\. YouAsked has widgets for iPhone and iPad/);
  assert.deepEqual([calls, snapshot(mac)], [[], was]);
});

test("Swift: the start of the app, whatever its file looks like", () => {
  const how = { setup: ["YouAsked.configure()"], modifier: ".youAsked()" };
  assert.equal(
    startApp('import SwiftUI\n\n@main struct A: App {\n  init() {\n    Other.start("{")\n  }\n  var body: some Scene {\n    WindowGroup("Main") { ContentView() }\n  }\n}\n', how),
    'import SwiftUI\nimport YouAsked\n\n@main struct A: App {\n  init() {\n    YouAsked.configure()\n    Other.start("{")\n  }\n  var body: some Scene {\n    WindowGroup("Main") { ContentView().youAsked() }\n  }\n}\n',
  );
  // An init on one line, below the body, or with a word in front. Two of them, or one that takes something, are left alone.
  const body = EMBER.slice(EMBER.indexOf("    ///"), EMBER.lastIndexOf("}"));
  const app = (/** @type {string} */ inside) => EMBER.replace(body, inside);
  const started = (/** @type {string} */ init) => `${init} {\n        YouAsked.configure()\n        Other.start()\n    }`;
  const done = body.replace(".tint(.orange)", ".tint(.orange)\n                .youAsked()");
  const start = (/** @type {string} */ inside) => startApp(app(inside), how)?.replace("import YouAsked\n", "");
  assert.equal(start(`    init() { Other.start() }\n\n${body}`), app(`    ${started("init()")}\n\n${done}`));
  assert.equal(start(`    init() {}\n\n${body}`), app(`    init() {\n        YouAsked.configure()\n    }\n\n${done}`));
  assert.equal(start(`${body}\n    internal init() {\n        Other.start()\n    }\n`), app(`${done}\n    ${started("internal init()")}\n`));
  assert.equal(start(`    init() { // first\n        Other.start()\n    }\n\n${body}`), app(`    ${started("init()").replace("{", "{ // first")}\n\n${done}`));
  assert.equal(start(`    init(a: Int = 1) {}\n\n${body}`), undefined);
  assert.equal(start(`    init() {}\n    init(a: Int) {}\n\n${body}`), undefined);
  assert.equal(startApp(`${EMBER}extension EmberApp {\n    init(a: Int) { self.init() }\n}\n`, how), null);
  assert.equal(startApp(EMBER.replace("WindowGroup {", "WindowGroup {\n            Text(\"a\")"), how), null, "two views");
  assert.equal(startApp(EMBER.replace("        WindowGroup {", "        WindowGroup { Text(\"a\") }\n        WindowGroup {"), how), null, "two windows");
  assert.equal(appFile([{ rel: "a.swift", code: `/* ${EMBER} */` }]), null);
  assert.equal(appFile([{ rel: "a.swift", code: EMBER }, { rel: "watch.swift", code: EMBER }]), null);
});

test("folders it doesn't know: it says where to go, and keys only works anywhere", async () => {
  const split = project("split", { "backend/manage.py": "", "frontend/package.json": { dependencies: { next: "16" } }, "README.md": "" });
  const apart = await run(split, ["init", "--yes"]);
  assert.equal(apart.code, 1);
  assert.match(apart.out, /cd backend && npx youasked init {2}Django/);
  assert.match(apart.out, /cd frontend && npx youasked init {2}Next\.js/);
  const empty = project("empty", { "notes.txt": "" });
  const lost = await run(empty, ["init", "--yes"]);
  assert.equal(lost.code, 1);
  assert.match(lost.out, /Nothing here that I recognise/);
  assert.equal(calls.length, 0);
  const keys = await run(empty, ["init", "--yes", "--keys-only"]);
  assert.equal(keys.code, 0, keys.out);
  assert.ok(keys.out.includes(TAG));
  assert.deepEqual(Object.keys(snapshot(empty)).sort(), [".env", ".gitignore", "notes.txt"]);
  const checked = await run(empty, ["doctor", "--send"]);
  assert.equal(checked.code, 0, checked.out);
  assert.match(checked.out, /Couldn't find the widget in your code\. If your pages are made in another folder, run this there\./);
});

test("a monorepo root points at the app's folder and makes nothing", async () => {
  const dir = project("mono", { "package.json": { name: "acme", workspaces: ["apps/*"] }, "apps/web/package.json": { name: "web", dependencies: { next: "16.0.0" } }, "apps/web/app/layout.tsx": LAYOUT });
  const { code, out } = await run(dir, ["init", "--yes"]);
  assert.equal(code, 1);
  assert.deepEqual(calls, []);
  assert.ok(out.includes("cd apps/web && npx youasked init"), out);
});

test("Vite keeps its keys in .env.local, unless an earlier setup used .env", () => {
  const pkg = { name: "tally", dependencies: { vite: "8", react: "19" } };
  assert.equal(detectProject(project("vite", { "package.json": pkg }))?.envFile, ".env.local");
  assert.equal(detectProject(project("vite-old", { "package.json": pkg, ".env": "VITE_YOUASKED_KEY=ya_pub_x\n" }))?.envFile, ".env");
});

test("says what happens on a shared phone until people are signed in", async () => {
  const dir = project("vite-shared", { "package.json": { name: "tally", dependencies: { vite: "8", react: "19" } }, "src/main.jsx": 'import App from "./App";\ncreateRoot(el).render(<App />);\n' });
  const { code, out } = await run(dir, ["init", "--yes", "--no-install"]);
  assert.equal(code, 0, out);
  assert.match(out, /two people who share a phone see each other's messages there\. https:\/\/youasked\.dev\/docs\/identity/);
});

test("finds how the app signs people in", () => {
  const auth = (name, deps, files = {}) => detectAuth(/** @type {any} */ (detectProject(project(`auth-${name}`, next(files, deps)))));
  assert.equal(auth("clerk", { "@clerk/nextjs": "7" })?.name, "Clerk");
  assert.equal(auth("better", { "better-auth": "1" }, { "lib/auth.ts": "export const auth = betterAuth({});" })?.file, "lib/auth");
  assert.equal(auth("v5", { "next-auth": "5" }, { "auth.ts": "export const { handlers, auth, signIn } = NextAuth({ providers: [] });" })?.name, "Auth.js");
  assert.equal(auth("v4", { "next-auth": "4" }, { "lib/auth.ts": "export const authOptions: NextAuthOptions = {};" })?.name, "NextAuth");
  assert.equal(auth("supabase", { "@supabase/ssr": "0.8" }, { "utils/supabase/server.ts": SUPABASE })?.file, "utils/supabase/server");
  assert.equal(auth("none", {}), null);
  assert.equal(auth("unsure", { "better-auth": "1" }), null, "installed but no auth file: leave it to the developer");
});

test("finds the colour of the app's main button, or says the widget finds it by itself", () => {
  let n = 0;
  const look = (files) => findLook(detectProject(project(`look-${n++}`, files)));
  const vite = (deps = {}) => ({ "package.json": { dependencies: { react: "19", ...deps }, devDependencies: { vite: "7" } } });
  const four = { "app/globals.css": '@import "tailwindcss";' };

  // Tailwind 4: the variable. A pale wash, a hover, a red Delete and a grey button aren't it.
  assert.deepEqual(
    look(next({ ...four, "app/page.tsx": [
      `<><button onClick={() => a > b && go("it's on")} className={\`rounded text-white hover:bg-pink-600 \${busy ? "" : "bg-emerald-700"}\`}>Add</button>`,
      '<button className="bg-red-600 text-white">Delete</button><button className="bg-red-600 text-white">Delete all</button><span className="bg-indigo-600" />',
      '<a className="bg-emerald-100 text-emerald-800">New</a><Button className="bg-gray-500">Later</Button></>',
    ].join("\n") })),
    { accent: "var(--color-emerald-700)", from: "emerald-700, like your buttons" },
  );
  // A name this project gave a colour, unless it's white.
  assert.deepEqual(
    look(next({ "app/globals.css": '@import "tailwindcss"; @theme { --color-surface: #fff; --color-grape: #6d28d9 }', "app/page.tsx": '<><button className="bg-surface">a</button><button className="bg-surface">b</button><button className="bg-grape text-white">c</button></>' })),
    { accent: "var(--color-grape)", from: "grape, like your buttons" },
  );
  assert.equal(look(next({ ...four, "components/ui/button.tsx": 'cva("", { variants: { default: "bg-[#7c3aed] text-white" } })' }))?.accent, "#7c3aed");
  // Tailwind 3: the value, from the config or from Tailwind itself.
  const three = { ...vite({ tailwindcss: "3.4.0" }), "node_modules/tailwindcss/lib/public/colors.js": 'exports.default = { sky: { 600: "#0284c7" } }' };
  assert.equal(look({ ...three, "src/App.jsx": '<button className="bg-sky-600 text-white">Go</button>' })?.accent, "#0284c7");
  assert.equal(look({ ...three, "tailwind.config.js": 'module.exports = { theme: { extend: { colors: { brand: { DEFAULT: "#db2777", 700: "#be185d" } } } } }', "src/App.jsx": '<button className="bg-brand">Go</button>' })?.accent, "#db2777");

  // What the widget reads for itself.
  assert.deepEqual(look(next({ "app/globals.css": ":root{--primary:oklch(0.2 0 0)}", "app/page.tsx": '<button className="bg-emerald-700" />' })), { follows: "your theme's --primary" });
  assert.deepEqual(look(vite({ "@mantine/core": "^8.1.0" })), { follows: "Mantine's main colour" });
  assert.deepEqual(look(vite({ daisyui: "latest" })), { follows: "DaisyUI's main colour" });
  // Older versions use other names, or none.
  assert.equal(look(vite({ daisyui: "^4.12.0" }))?.accent, "oklch(var(--p))");
  assert.equal(look(vite({ "@mantine/core": "6.0.21" })), null);
  // `@theme inline` names never reach the page, so it's the value behind them.
  const inline = '@import "tailwindcss"; :root{--brand:#0f766e} @theme inline { --color-brand: var(--brand); --color-paper: #fff }';
  assert.equal(look(next({ "app/globals.css": inline, "app/page.tsx": '<><button className="bg-brand text-white">a</button><button className="bg-paper">b</button><button className="bg-paper">c</button></>' }))?.accent, "var(--brand)");
  // Colours kept in code.
  assert.equal(look({ ...vite({ "@mui/material": "7" }), "src/theme.ts": "createTheme({ palette: { primary: { main: '#00695c' } } })" })?.accent, "#00695c");
  assert.equal(look(vite({ antd: "6" }))?.accent, "#1677ff");

  // Plain CSS: the button people press, not the quiet ones, and nothing you can see through.
  assert.deepEqual(
    look({ ...vite(), "src/App.css": ":root{--brand:#c2410c} /* button{background:#111} */ @media (min-width:1px){.btn-secondary{background:#0000ff} .btn-primary:hover{background:#00ff00} .card,.btn-primary{color:#fff;background:var(--brand)}} button{background:rgba(0,0,0,.4)}" }),
    { accent: "var(--brand)", from: "your .btn-primary style" },
  );
  assert.equal(look({ ...vite(), "src/App.css": "button{background:#e7e5e4} .btn{background:#fff}" }), null);
  // A file with no braces at all used to take seconds.
  const began = Date.now();
  look({ "package.json": { devDependencies: { vite: "7" } }, "index.html": `<style>${"a ".repeat(90_000)}</style>` });
  assert.ok(Date.now() - began < 1000);

  // React Native takes a value, never a var().
  const expo = (files) => look({ "package.json": { dependencies: { expo: "56" } }, ...files });
  assert.deepEqual(expo({ "constants/Colors.ts": "const tintColorLight = '#0a7ea4'; export default { light: { text: '#11181C' } }" }), { accent: "#0a7ea4", from: "tint in constants/Colors.ts" });
  assert.equal(expo({ "app/index.tsx": "StyleSheet.create({ card: { backgroundColor: '#ff0000' }, saveButton: { padding: 8, backgroundColor: '#4338ca' }, ghostButton: { backgroundColor: '#ffffff' } })" })?.accent, "#4338ca");
  assert.equal(expo({ "constants/theme.ts": "export const Colors = { light: { text: '#000000', background: '#ffffff' } }" }), null);
});

test("the widget is written in the app's colour, and keys only says what to pass", async () => {
  const dir = project("green", next({ "app/globals.css": '@import "tailwindcss";', "app/page.tsx": '<button className="bg-emerald-700 text-white">Add</button>' }));
  const keys = await run(dir, ["init", "--keys-only", "--name", "Plantpal"], { open: true });
  assert.match(keys.out, /emerald-700, like your buttons.*\n?.*appearance=\{\{ accent: "var\(--color-emerald-700\)" \}\}/);
  const { code, out } = await run(dir, ["init", "--yes", "--no-install"], { open: true });
  assert.equal(code, 0, out);
  assert.match(out, /Matched your app's main colour: var\(--color-emerald-700\)/);
  assert.match(fs.readFileSync(path.join(dir, "components/feature-requests.tsx"), "utf8"), /appearance=\{\{ accent: "var\(--color-emerald-700\)" \}\}/);
});

test("an email never becomes the id as it is", () => {
  for (const [deps, files] of [[{ "next-auth": "5" }, { "auth.ts": "export const { auth } = NextAuth({});" }], [{ "next-auth": "4" }, { "lib/auth.ts": "export const authOptions = {};" }]]) {
    const a = detectAuth(/** @type {any} */ (detectProject(project(`mail-${Object.values(deps)[0]}`, next(files, deps)))));
    assert.ok(a?.body.join("\n").includes('createHash("sha256")'));
  }
});

test("an Expo app's root goes inside the widget: where it's returned, or as a whole when it returns several things", () => {
  const add = (/** @type {string} */ code) => { const w = wrapRoot(code); return w === null ? null : addImport(w, 'import { FeatureRequests } from "@/f";'); };
  assert.equal(
    add("import { Stack } from 'expo-router'\n\nexport default function L() {\n  useEffect(() => {\n    return () => stop()\n  }, [])\n  if (!ok) {\n    return null\n  }\n  return (\n    <Theme value={{ a: 1 }}>\n      <Stack />\n    </Theme>\n  )\n}\n"),
    "import { Stack } from 'expo-router'\nimport { FeatureRequests } from '@/f'\n\nexport default function L() {\n  useEffect(() => {\n    return () => stop()\n  }, [])\n  if (!ok) {\n    return null\n  }\n  return (\n    <FeatureRequests>\n      <Theme value={{ a: 1 }}>\n        <Stack />\n      </Theme>\n    </FeatureRequests>\n  )\n}\n",
  );
  assert.equal(add('import x from "x";\nfunction App() {\n  return <Tabs a={{ b: 1 }} />;\n}\nexport default Sentry.wrap(App);\n'), 'import x from "x";\nimport { FeatureRequests } from "@/f";\nfunction App() {\n  return (\n    <FeatureRequests>\n      <Tabs a={{ b: 1 }} />\n    </FeatureRequests>\n  );\n}\nexport default Sentry.wrap(App);\n');
  const two = "() {\n  if (!user) return <Login />;\n  return <Slot />;\n}\n";
  const whole = "\nexport default function WithFeatureRequests() {\n  return (\n    <FeatureRequests>\n      <Root />\n    </FeatureRequests>\n  );\n}\n";
  assert.equal(wrapRoot(`export default function Root${two}`), `function Root${two}${whole}`);
  assert.equal(wrapRoot(`const Root = () => {\n  if (a) return <A />;\n  return <B />;\n};\n\nexport default Root;\n`), `const Root = () => {\n  if (a) return <A />;\n  return <B />;\n};\n${whole}`);
  for (const odd of [`function Root${two}\nexport default Sentry.wrap(Root);\n`, 'export { default } from "./root";\n', "module.exports = App;\n", "export default class App extends React.Component {}\n"]) assert.equal(wrapRoot(odd), null, odd);
  const done = 'export default function L() {\n  return <FeatureRequests><Stack /></FeatureRequests>;\n}\n';
  assert.equal(wrapRoot(done), done);
});

test("React code that only looks finished isn't wrapped halfway", () => {
  const moved = (/** @type {string} */ body) => `${body}\n\nexport default function WithFeatureRequests() {\n  return (\n    <FeatureRequests>\n      <App />\n    </FeatureRequests>\n  );\n}\n`;
  const goesOn = "function App() {\n  return <Nav>\n    <Main />\n  </Nav>\n}";
  assert.equal(wrapRoot(`export default ${goesOn}\n`), moved(goesOn));
  const arrow = "const App = () => (<Main />);\n\nconst Other = () => {\n  return (\n    <Thing />\n  );\n};";
  assert.equal(wrapRoot(`${arrow}\n\nexport default App;\n`), moved(arrow));
  const root = (/** @type {string} */ last, inner = "<Main />") => `export default function App() {\n  return (\n    <Nav>\n      ${inner}\n    </Nav>${last}\n  );\n}\n`;
  const inside = (/** @type {string} */ last, inner = "<Main />") => `export default function App() {\n  return (\n    <FeatureRequests>\n      <Nav>\n        ${inner}\n      </Nav>\n    </FeatureRequests>${last}\n  );\n}\n`;
  assert.equal(wrapRoot(root(" // not <Main>")), inside(" // not <Main>"));
  for (const said of ["<Text>Don't</Text><Text style={{ a: 'x' }}>{f('(')}</Text>", "<Text>{user.name}'s plants, <B>Mia</B>'s too</Text>{ready ? <Ok say='(' /> : <Spinner />}"]) assert.equal(wrapRoot(root("", said)), inside("", said));
});

test("React apps that start with a router, TanStack Start's root, or a component of any name get the widget too", async () => {
  const main = (/** @type {string} */ shown) => `import { createRoot } from 'react-dom/client'\n\ncreateRoot(document.getElementById('root')).render(${shown})\n`;
  const app = async (/** @type {string} */ name, /** @type {Record<string, unknown>} */ files, deps = {}) => {
    const dir = project(name, { "package.json": { dependencies: { react: "19", vite: "8", ...deps } }, ...files });
    return { said: (await run(dir, ["init", "--yes", "--no-install"])).out, files: snapshot(dir) };
  };
  const router = await app("vite-router", { "src/main.jsx": main("<RouterProvider router={router} />") });
  assert.match(router.files["src/main.jsx"], /import \{ FeatureRequests \} from '\.\/feature-requests'\n[\s\S]*render\(<FeatureRequests><RouterProvider router=\{router\} \/><\/FeatureRequests>\)/);
  const own = await app("vite-own-name", { "src/main.jsx": main("\n  <StrictMode>\n    <Shell />\n  </StrictMode>,\n") });
  assert.match(own.files["src/main.jsx"], /render\(\n  <FeatureRequests>\n    <StrictMode>\n      <Shell \/>\n    <\/StrictMode>\n  <\/FeatureRequests>,\n\)/);
  const start = await app("tanstack-start", { "src/routes/__root.tsx": "export const Route = createRootRoute({ shellComponent: Document })\n\nfunction Document({ children }) {\n  return (\n    <html>\n      <body>\n        {children}\n        <Scripts />\n      </body>\n    </html>\n  )\n}\n" }, { "@tanstack/react-start": "1" });
  assert.match(start.said, /Found TanStack Start/);
  assert.match(start.files["src/routes/__root.tsx"], /<FeatureRequests>\{children\}<\/FeatureRequests>\n        <Scripts \/>/);
  assert.match(start.files["src/components/feature-requests.tsx"], /import\.meta\.env\.VITE_YOUASKED_KEY \|\| "ya_pub_abc"/);
  const two = main("<Main />") + main("<Admin />");
  const unsure = await app("vite-two-roots", { "src/main.jsx": two });
  assert.equal(unsure.files["src/main.jsx"], two);
  assert.match(unsure.said, /Couldn't safely edit src\/main\.jsx/);
});

test("PHP strings, comments and scripts that mention </body> are left alone", async () => {
  const mail = '<?php\n// It\'s sent, don\'t print it\n$body = "<html><body>Hi</body></html>";\nmail($to, "Hi", $body);\n';
  const heredoc = "<?php\nfunction page() {\n  return <<<HTML\n<!doctype html>\n<body>Don't</body>\nHTML;\n}\n";
  const print = '<script>w.document.write("<body>" + bill + "</body></html>");</script>';
  const dir = project("php-strings", { "index.php": `<?php $a = '?>'; ?>\n${doc(`<!-- </body> -->\n    ${print}`)}`, "contact.php": mail, "lib.php": heredoc });
  const before = snapshot(dir);
  const { code, out } = await run(dir, ["init", "--yes"]);
  assert.equal(code, 0, out);
  assert.deepEqual(snapshot(dir), { ...before, "index.php": tagged(before["index.php"]) });
  // A tag somebody commented out isn't on the page.
  const off = project("tag-off", { "index.html": doc(`<!-- ${TAG} async></script> -->`) });
  assert.match((await run(off, ["init", "--yes"])).out, /Added one line to index\.html/);
  // No page at all, and a file that ends in the middle of its PHP.
  const none = project("php-none", { "index.php": mail, "top.php": "<!doctype html>\n<title>Shop</title>\n<?php\nshop();\n" });
  const was = snapshot(none);
  assert.match((await run(none, ["init", "--yes"])).out, /This is PHP, and I can't find any pages in it/);
  const keys = await run(none, ["init", "--yes", "--keys-only"], { env: { XDG_CONFIG_HOME: path.join(root, "home-php") } });
  assert.equal(keys.code, 0, keys.out);
  assert.match(keys.out, /\.env.*because anything in this folder can end up on your website/);
  assert.deepEqual(snapshot(none), was);
});

test("the page people see: not the error pages', an old theme's or one that gets built", async () => {
  const laravel = project("laravel-errors", { artisan: "", "resources/views/layouts/app.blade.php": doc(), "resources/views/errors/layout.blade.php": doc(), "resources/views/errors/minimal.blade.php": doc() });
  assert.match((await run(laravel, ["init", "--yes"])).out, /Added one line to resources\/views\/layouts\/app\.blade\.php/);

  const css = (/** @type {string} */ name, more = "") => `/*\nTheme Name: ${name}\n${more}*/`;
  const wp = project("wp-leftover", { "wp-config.php": "", "wp-content/themes/shop/style.css": css("Shop"), "wp-content/themes/shop/functions.php": "<?php\n", "wp-content/themes/shop/templates/index.html": "", "wp-content/themes/twentytwentyone/style.css": css("Twenty Twenty-One"), "wp-content/themes/twentytwentyone/footer.php": doc() });
  const { out } = await run(wp, ["init", "--yes"]);
  assert.match(out, /Edited wp-content\/themes\/shop\/functions\.php/);
  assert.equal(snapshot(wp)["wp-content/themes/twentytwentyone/footer.php"], doc());
  const t = (/** @type {string} */ name, parent = "") => ({ dir: `themes/${name}/`, name, parent });
  assert.equal(themeInUse([t("astra"), t("astra-child", "astra"), t("twentytwentyfive")])?.name, "astra-child");
  assert.equal(themeInUse([t("twentytwentyfour"), t("twentytwentyfive")]), null);
  assert.equal(themeInUse([t("one"), t("two")]), null);

  const hugo = project("hugo-yaml", { "config.yaml": "", "content/_index.md": "", "archetypes/default.md": "", "themes/x/layouts/baseof.html": doc(), "public/index.html": doc() });
  const said = await run(hugo, ["init", "--yes"]);
  assert.match(said.out, /Found Hugo\n[\s\S]*copy it there first/);
  assert.equal(snapshot(hugo)["themes/x/layouts/baseof.html"], doc());
  // Whatever it's built with, git leaves the result out.
  const built = project("built", { ".gitignore": "/site/\n", "main.py": "from fastapi import FastAPI", "site/index.html": doc(), "templates/home.html": doc() });
  spawnSync("git", ["init", "-q"], { cwd: built });
  assert.match((await run(built, ["init", "--yes"])).out, /Added one line to templates\/home\.html/);
  assert.equal(snapshot(built)["site/index.html"], doc());
});

test("comments and functions inside a component don't count when React code is wrapped", () => {
  const old = "// export default function App() {\n//   return <Old />;\n// }\n";
  const two = "() {\n  if (loading) {\n    return <Splash />;\n  }\n  return user ? <Home /> : <Login />;\n}\n";
  const whole = "\nexport default function WithFeatureRequests() {\n  return (\n    <FeatureRequests>\n      <App />\n    </FeatureRequests>\n  );\n}\n";
  assert.equal(wrapRoot(`${old}export default function App${two}`), `${old}function App${two}${whole}`);
  const inner = "export default function App() {\n  const renderItem = ({ item }) => {\n    return <Row item={item} />;\n  };\n  function retry() {\n    return load();\n  }\n  return (\n    <List renderItem={renderItem} onRetry={retry} title=\"a) }\" />\n  );\n}\n";
  assert.equal(wrapRoot(inner), inner.replace("    <List", "    <FeatureRequests>\n      <List").replace("\n  );\n}\n", "\n    </FeatureRequests>\n  );\n}\n"));
  assert.equal(wrapOnce("<R>\n  {/* <App /> */}\n  <RouterProvider router={r} />\n</R>", /<App\b[^<>]*\/>/g), null);
  assert.equal(wrapOnce("<R>\n  {/* <App /> */}\n  <App a=\"b\" />\n</R>", /<App\b[^<>]*\/>/g), '<R>\n  {/* <App /> */}\n  <FeatureRequests><App a="b" /></FeatureRequests>\n</R>');
  const line = 'import { F } from "./f";';
  const body = "\n\nexport default () => (\n  <Theme\n    attribute=\"class\"\n  />\n)\n";
  assert.equal(addImport(`import a from "a"\nimport "./globals.css" // Tailwind${body}`, line), `import a from "a"\nimport "./globals.css" // Tailwind\nimport { F } from "./f"${body}`);
  assert.equal(addImport('import data from "./a.json" with { type: "json" };\nconst sample = `\nimport x from "y";\n`;\n', line), 'import data from "./a.json" with { type: "json" };\nimport { F } from "./f";\nconst sample = `\nimport x from "y";\n`;\n');
});

test("Next.js: the layout with the page in it, an alias that starts at baseUrl, props.children and a blank key", async () => {
  const page = (/** @type {string} */ inside) => `export default function L(props) {\n  return (\n    <html>\n      <body>${inside}</body>\n    </html>\n  );\n}\n`;
  const dir = project("next-locale", { "package.json": { dependencies: { next: "16" } }, "tsconfig.json": { compilerOptions: { baseUrl: "src", paths: { "@/*": ["*"] } } }, ".env.local": "NEXT_PUBLIC_YOUASKED_KEY=\n", "src/app/layout.tsx": "export default ({ children }) => children;\n", "src/app/[locale]/layout.tsx": page("{props.children}"), "src/app/[locale]/(shop)/layout.tsx": "export default ({ children }) => <main>{children}</main>;\n" });
  const { code, out } = await run(dir, ["init", "--yes", "--no-install"]);
  assert.equal(code, 0, out);
  assert.equal(snapshot(dir)["src/app/[locale]/layout.tsx"], `import { FeatureRequests } from "@/components/feature-requests";\n\n${page("<FeatureRequests>{props.children}</FeatureRequests>")}`);
  assert.match(snapshot(dir)[".env.local"], /^NEXT_PUBLIC_YOUASKED_KEY=ya_pub_abc$/m);
  const groups = project("next-groups", next({ "app/(site)/layout.tsx": LAYOUT, "app/(app)/layout.tsx": LAYOUT }));
  fs.rmSync(path.join(groups, "app/layout.tsx"));
  const both = await run(groups, ["init", "--yes", "--no-install"]);
  assert.match(both.out, /This app has 2 root layouts: app\/\((app|site)\)\/layout\.tsx, app\/\((app|site)\)\/layout\.tsx/);
  assert.match(both.out, /import \{ FeatureRequests \} from "@\/components\/feature-requests"/);
});

test("a fresh clone keeps its app, and a widget somebody moved stays where it is", async () => {
  const dir = project("moved", next({ ".gitignore": ".env*.local\n" }));
  await run(dir, ["init", "--yes", "--no-install"]);
  fs.rmSync(path.join(dir, ".env.local"));
  const clone = await run(dir, ["init", "--yes", "--no-install"]);
  assert.equal(clone.code, 0, clone.out);
  assert.ok(!calls.some((c) => c.url === "/v1/signup"), clone.out);
  assert.match(snapshot(dir)[".env.local"], /^NEXT_PUBLIC_YOUASKED_KEY=ya_pub_abc$/m);
  fs.writeFileSync(path.join(dir, "app/layout.tsx"), LAYOUT.replace("{children}", "<Providers>{children}</Providers>"));
  fs.writeFileSync(path.join(dir, "app/providers.tsx"), 'import { FeatureRequests } from "@/components/feature-requests";\nexport const Providers = ({ children }) => <FeatureRequests>{children}</FeatureRequests>;\n');
  const was = snapshot(dir);
  assert.match((await run(dir, ["init", "--yes", "--no-install"])).out, /It's already in app\/providers\.tsx/);
  assert.deepEqual(snapshot(dir), was);
  const vue = project("vue-moved", { "package.json": { dependencies: { vue: "3", vite: "8" } }, "index.html": '<script type="module" src="/src/main.ts"></script>', "src/main.ts": 'import "./ask";\n', "src/ask.ts": 'import youasked from "@youasked/js";\nyouasked.init({ appKey: "ya_pub_abc" });\n' });
  assert.match((await run(vue, ["init", "--yes", "--no-install"])).out, /It's already in src\/ask\.ts/);
  assert.equal(snapshot(vue)["src/main.ts"], 'import "./ask";\n');
});

test("the secret key stays out of git and out of what gets shipped, whatever .gitignore and .env look like", async () => {
  assert.equal(isIgnored(".env/\n", ".env"), false);
  assert.equal(isIgnored(".env*\n!.env.local\n", ".env.local"), false);
  assert.equal(isIgnored("*.local\n", ".env.local"), true);
  const dir = project("ignore-folder", { ".gitignore": ".env/\n", "manage.py": "", "templates/base.html": doc() });
  spawnSync("git", ["init", "-q"], { cwd: dir });
  await run(dir, ["init", "--yes"]);
  assert.equal(spawnSync("git", ["check-ignore", ".env"], { cwd: dir, encoding: "utf8" }).stdout, ".env\n");
  // Some Python projects keep their virtual environment in a folder of that name.
  const venv = project("env-folder", { ".env/bin/python": "", "manage.py": "", "templates/base.html": doc() });
  const { code, out } = await run(venv, ["init", "--yes"]);
  assert.equal(code, 0, out);
  assert.match(snapshot(venv)[".env.local"], /^YOUASKED_SECRET_KEY=ya_sec_def$/m);
  // An extension's folder is zipped as it is.
  const ext = project("extension", { "manifest.json": '{"manifest_version": 3}', "popup.html": doc() });
  const zip = await run(ext, ["init", "--yes"], { env: { XDG_CONFIG_HOME: path.join(root, "home-extension") } });
  assert.match(zip.out, /because this folder is what goes to the store/);
  assert.deepEqual(Object.keys(snapshot(ext)).sort(), ["manifest.json", "popup.html"]);
});

test("a monorepo's package manager, and a doctor that sees when nothing uses the widget", async () => {
  const mono = project("pnpm-mono", { "pnpm-lock.yaml": "", "package.json": { workspaces: ["apps/*"] }, "apps/web/package.json": { dependencies: { next: "16" } } });
  assert.equal(detectProject(path.join(mono, "apps/web"))?.pm, "pnpm");
  const idle = project("idle", next({ "app/layout.tsx": "export default (props) => <Shell {...props} />;\n", "node_modules/@youasked/react/package.json": "{}" }, { "@youasked/react": "0.14.2" }));
  await run(idle, ["init", "--yes", "--no-install"]);
  const checked = await run(idle, ["doctor"]);
  assert.equal(checked.code, 1, checked.out);
  assert.match(checked.out, /components\/feature-requests\.tsx isn't used anywhere yet/);
  fs.writeFileSync(path.join(idle, "app/shell.tsx"), "export const Shell = () => <FeatureRequests><p /></FeatureRequests>;\n");
  assert.equal((await run(idle, ["doctor"])).code, 0);
  fs.rmSync(path.join(idle, "node_modules"), { recursive: true });
  fs.writeFileSync(path.join(idle, "package.json"), JSON.stringify({ dependencies: { next: "16" } }));
  assert.match((await run(idle, ["doctor"])).out, /@youasked\/react isn't installed/);
});

test("reads a tsconfig with comments, trailing commas and glob strings", () => {
  assert.deepEqual(parseJsonc('{ /* a */ "paths": { "@/*": ["./src/*"], }, // b\n "include": ["**/*.ts", "https://x"], }'), { paths: { "@/*": ["./src/*"] }, include: ["**/*.ts", "https://x"] });
});

test("wraps the app once, or not at all when it can't be sure", () => {
  assert.equal(wrapOnce("<a>{x}</a>", /\{x\}/g), "<a><FeatureRequests>{x}</FeatureRequests></a>");
  assert.equal(wrapOnce("<a>{x}{x}</a>", /\{x\}/g), null);
});

test("knows which tool is running it", () => {
  assert.equal(runBy({ CLAUDECODE: "1" }, false), "claude-code");
  assert.equal(runBy({ CODEX_THREAD_ID: "x" }, false), "codex");
  assert.equal(runBy({}, true), "person");
  assert.equal(runBy({}, false), "script");
});
