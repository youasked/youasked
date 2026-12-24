// Checks for the 18 Dec 2026 security fixes, against the local worker that security.sh starts.
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";

const API = process.env.API ?? "http://localhost:18766";
const STATE = process.env.STATE;
const DASH = "https://app.youasked.dev";
const SESSION = "e2e0".repeat(16); // the seeded signed-in session (mcp-e2e.mjs seed)
const b64u = (b) => b.toString("base64url");

let failures = 0;
const ok = (cond, label, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}${!cond && extra ? "  -> " + extra : ""}`);
  if (!cond) failures++;
};
// sql() blocks this whole process, and on a busy machine the server hangs up on the idle connection meanwhile. A fresh
// connection for every call means none can go stale, so a dropped one is a real failure. No retry: that could hide one.
const plainFetch = globalThis.fetch;
globalThis.fetch = (url, init = {}) => plainFetch(url, { ...init, headers: { ...Object.fromEntries(new Headers(init.headers)), connection: "close" } });
const sql = (command) =>
  JSON.parse(
    execFileSync("npx", ["wrangler", "d1", "execute", "youasked", "--local", "--config", "test/wrangler.test.jsonc", "--persist-to", STATE, "--json", "--command", command], {
      stdio: ["ignore", "pipe", "ignore"],
    }).toString(),
  )[0].results;

// ------------------------------------------------------------ M2: security headers
console.log("== headers");
{
  const root = await fetch(`${API}/`);
  ok(root.headers.get("strict-transport-security") === "max-age=31536000", "HSTS on API responses", root.headers.get("strict-transport-security"));
  ok(root.headers.get("x-content-type-options") === "nosniff", "nosniff on API responses");
  ok(!root.headers.get("x-frame-options"), "no X-Frame-Options on non-HTML responses");
  const admin = await fetch(`${API}/admin`);
  ok(admin.headers.get("x-frame-options") === "DENY", "API HTML pages can't be framed (X-Frame-Options)");
  ok(admin.headers.get("content-security-policy") === "frame-ancestors 'none'", "API HTML pages can't be framed (CSP)");
  const pre = await fetch(`${API}/v1/requests`, {
    method: "OPTIONS",
    headers: { origin: "https://customer.example", "access-control-request-method": "POST", "access-control-request-headers": "content-type,x-youasked-key" },
  });
  ok(pre.headers.get("access-control-allow-origin") === "https://customer.example", "widget CORS preflight unchanged", pre.headers.get("access-control-allow-origin"));
  ok(!pre.headers.get("x-frame-options") && !pre.headers.get("cross-origin-resource-policy"), "widget routes get no framing or CORP headers");
  const redirect = await fetch(`${API}/favicon.ico`, { redirect: "manual" });
  ok(redirect.status === 301 && redirect.headers.get("strict-transport-security"), "redirects keep working with headers added");
}

// ------------------------------------------------------------ L2: reviewer password (PBKDF2)
console.log("== reviewer password");
{
  const signIn = (password) =>
    fetch(`${API}/v1/auth/password`, {
      method: "POST",
      redirect: "manual",
      headers: { "content-type": "application/x-www-form-urlencoded", origin: DASH },
      body: new URLSearchParams({ email: "reviewer@example.com", password, next: "/" }),
    });
  const wrong = await signIn("not-the-password");
  ok(wrong.status === 302 && (wrong.headers.get("location") ?? "").includes("error=wrong_password"), "a wrong password is refused");
  const right = await signIn("security-test-password");
  ok(right.status === 302 && !(right.headers.get("location") ?? "").includes("error=") && /ya_session=/.test(right.headers.get("set-cookie") ?? ""), "the right password signs in (PBKDF2 hash)", right.headers.get("location"));
}

// ------------------------------------------------------------ L4: CLI sign-up cap
console.log("== CLI sign-up");
let capApp;
{
  const signup = (name) => fetch(`${API}/v1/signup`, { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.9" }, body: JSON.stringify({ name }) });
  const first = await signup("Cap test");
  ok(first.status === 201, "npx youasked init still creates an app", String(first.status));
  capApp = sql("SELECT id FROM apps WHERE name = 'Cap test'")[0]?.id;
  sql(
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 1000) INSERT INTO signups (id, app_id, ip, email, created_at) SELECT 'sgn_bot' || i, 'app_none', 'bot-' || i, NULL, ${Date.now()} FROM n`,
  );
  const capped = await signup("One too many");
  ok(capped.status === 429 && (await capped.json()).error === "too_many_apps", "past 1,000 sign-ups a day from everyone, new ones get too_many_apps");
}

// ------------------------------------------------------------ M5: MCP consent shows where access goes
console.log("== MCP consent");
{
  const consentFor = async (name, redirect) => {
    const reg = await fetch(`${API}/oauth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ client_name: name, redirect_uris: [redirect] }),
    }).then((r) => r.json());
    const ch = b64u(createHash("sha256").update(b64u(randomBytes(32))).digest());
    const res = await fetch(
      `${API}/oauth/authorize?response_type=code&client_id=${reg.client_id}&redirect_uri=${encodeURIComponent(redirect)}&code_challenge=${ch}&code_challenge_method=S256&state=s&resource=${encodeURIComponent(API + "/mcp")}`,
      { redirect: "manual" },
    );
    const reqId = new URL(res.headers.get("location") ?? "", DASH).searchParams.get("req");
    const body = await fetch(`${API}/v1/dash/oauth/requests/${reqId}`, { headers: { cookie: `ya_session=${SESSION}` } }).then((r) => r.json());
    return { reqId, client: body.client };
  };
  const fake = await consentFor("Claude", "https://evil.example/cb");
  ok(fake.client?.name === "An unverified app" && fake.client.claimedName === "Claude" && fake.client.trust === "unverified" && fake.client.returnsTo === "evil.example", "a stranger's site calling itself Claude is shown as unverified", JSON.stringify(fake.client));
  const claude = await consentFor("Claude", "https://claude.ai/api/mcp/auth_callback");
  ok(claude.client?.name === "Claude" && claude.client.trust === "known" && claude.client.returnsTo === "claude.ai", "Claude itself is shown as Claude", JSON.stringify(claude.client));
  const chatgpt = await consentFor("ChatGPT", "https://chatgpt.com/connector_platform_oauth_redirect");
  ok(chatgpt.client?.name === "ChatGPT" && chatgpt.client.trust === "known", "ChatGPT is shown as ChatGPT", JSON.stringify(chatgpt.client));
  const tool = await consentFor("Acme notes", "https://notes.example/cb");
  ok(tool.client?.name === "Acme notes" && tool.client.trust === "unverified" && !tool.client.claimedName, "another website keeps its name, marked unverified", JSON.stringify(tool.client));
  const local = await consentFor("Claude Code", "http://localhost:33418/callback");
  ok(local.client?.name === "Claude Code" && local.client.trust === "local" && local.client.returnsTo === "this computer", "a local client keeps its name", JSON.stringify(local.client));
  const decision = await fetch(`${API}/v1/dash/oauth/requests/${fake.reqId}/decision`, {
    method: "POST",
    headers: { cookie: `ya_session=${SESSION}`, origin: DASH, "content-type": "application/json" },
    body: JSON.stringify({ allow: false }),
  }).then((r) => r.json());
  ok(typeof decision.redirect === "string" && decision.redirect.startsWith("https://evil.example/cb?") && decision.redirect.includes("error=access_denied"), "declining still sends the person back as before");
}

// ------------------------------------------------------------ L5: Telegram bot tokens encrypted at rest
console.log("== Telegram bot tokens");
{
  const plain = "7000:" + "A".repeat(35);
  const cfg = JSON.stringify({ botToken: plain, botUsername: "own_700_bot", secret: "", linkCode: null, chatId: "123", chatTitle: "Team", interactive: false });
  sql(`INSERT INTO integrations (id, app_id, kind, config, created_at) VALUES ('int_sealtest', '${capApp}', 'telegram', '${cfg}', ${Date.now()})`);
  await fetch(`${API}/__scheduled?cron=${encodeURIComponent("*/10 * * * *")}`);
  let stored = "";
  for (let i = 0; i < 20 && !stored.startsWith("v1."); i++) {
    await new Promise((r) => setTimeout(r, 250));
    stored = JSON.parse(sql("SELECT config FROM integrations WHERE id = 'int_sealtest'")[0].config).botToken;
  }
  ok(stored.startsWith("v1.") && !stored.includes(plain.slice(5)), "the 10-minute job encrypts a bot token saved in plain text");
  const after = JSON.parse(sql("SELECT config FROM integrations WHERE id = 'int_sealtest'")[0].config);
  ok(after.chatId === "123" && after.botUsername === "own_700_bot" && after.interactive === false, "the rest of the integration is untouched");
  await fetch(`${API}/__scheduled?cron=${encodeURIComponent("*/10 * * * *")}`);
  await new Promise((r) => setTimeout(r, 500));
  ok(JSON.parse(sql("SELECT config FROM integrations WHERE id = 'int_sealtest'")[0].config).botToken === stored, "running it again changes nothing");
}

console.log(failures ? `\n${failures} security check(s) failed` : "\nAll security checks passed");
if (failures) process.exit(1);
