// Runs the real command in throwaway projects, against a stand-in for the YouAsked API. From packages/cli: npm test
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { runBy } from "../src/api.js";
import { detectAuth } from "../src/auth.js";
import { parseJsonc, wrapOnce } from "../src/init.js";
import { detectProject } from "../src/project.js";

const BIN = fileURLToPath(new URL("../bin/youasked.js", import.meta.url));
const root = fs.mkdtempSync(path.join(os.tmpdir(), "youasked-cli-"));

/** @type {{ method: string, url: string, headers: any, body: any }[]} */
let calls = [];
const server = http.createServer(async (req, res) => {
  let text = "";
  for await (const c of req) text += c;
  calls.push({ method: req.method, url: req.url, headers: req.headers, body: text ? JSON.parse(text) : null });
  const send = (status, body) => (res.writeHead(status, { "content-type": "application/json" }), res.end(JSON.stringify(body)));
  if (req.url === "/v1/signup") return send(201, { publicKey: "ya_pub_abc", secretKey: "ya_sec_def", dashboardUrl: "https://app.youasked.dev", claimUrl: "https://app.youasked.dev/claim?token=claim_xyz" });
  if (req.url === "/v1/config") return send(200, { mode: "test" });
  if (req.url === "/v1/admin/app") return send(200, { name: "Plantpal" });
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

/** Runs `youasked …`. stdin stays open and silent when `open` is set, as some agents leave it. */
function run(cwd, args, { open = false } = {}) {
  calls = [];
  return new Promise((resolve) => {
    const env = { ...process.env, YOUASKED_API_URL: api, NO_COLOR: "1" };
    const p = spawn(process.execPath, [BIN, ...args], { cwd, env, stdio: [open ? "pipe" : "ignore", "pipe", "pipe"] });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    p.on("close", (code) => (p.stdin?.destroy(), resolve({ code, out })));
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
  assert.deepEqual(Object.keys(calls[0].body).sort(), ["agent", "kind", "name"]);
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
  assert.ok(route.includes('import { createClient } from "@/lib/supabase/server";'));
  assert.ok(!route.includes("export const dynamic"), "Cache Components refuses it");
  assert.ok(route.includes("private, no-store"));
  const second = await run(dir, ["init", "--yes", "--no-install"]);
  assert.equal(second.code, 0, second.out);
  assert.ok(!calls.some((c) => c.url === "/v1/signup"), "no second app");
  assert.deepEqual(snapshot(dir), now);
});

test("doctor --send goes the whole way round and cleans up", async () => {
  const { out } = await run(path.join(root, "full"), ["doctor", "--send"]);
  assert.ok(out.includes("reached your inbox and was removed again"), out);
  assert.ok(out.includes("claim?token=claim_xyz"));
  const sent = calls.find((c) => c.url === "/v1/requests");
  assert.equal(sent.body.private, true);
  assert.equal(sent.headers["x-youasked-anon"], "youasked-doctor");
  assert.deepEqual(calls.filter((c) => c.url.includes("req_1")).map((c) => c.method), ["GET", "DELETE"]);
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

test("an email never becomes the id as it is", () => {
  for (const [deps, files] of [[{ "next-auth": "5" }, { "auth.ts": "export const { auth } = NextAuth({});" }], [{ "next-auth": "4" }, { "lib/auth.ts": "export const authOptions = {};" }]]) {
    const a = detectAuth(/** @type {any} */ (detectProject(project(`mail-${Object.values(deps)[0]}`, next(files, deps)))));
    assert.ok(a?.body.join("\n").includes('createHash("sha256")'));
  }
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
