// End-to-end check of the hosted MCP connector against `wrangler dev --local` (see mcp-e2e.sh).
//   node test/mcp-e2e.mjs seed > seed.sql     (SQL for the demo account + a signed-in session)
//   node test/mcp-e2e.mjs run                 (DCR -> authorize -> consent -> token -> MCP -> refresh -> revoke)
import "./fresh.mjs";
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";
import { buildSeedSql } from "../scripts/seed-demo.mjs";

const API = process.env.API ?? "http://localhost:18744";
const DASH = process.env.DASH ?? "https://app.youasked.dev"; // set it when test/.dev.vars has its own DASHBOARD_URL
const EMAIL = "reviewer@example.com";
const SESSION = "e2e0".repeat(16); // the dashboard session cookie value for the signed-in person
const sha = (s) => createHash("sha256").update(s).digest("hex");
const b64u = (b) => b.toString("base64url");

if (process.argv[2] === "seed") {
  process.stdout.write(buildSeedSql({ email: EMAIL, session: sha(SESSION) }).sql);
  // Someone who wrote in by email: no name, and the address is their id. Connected assistants must never see it.
  process.stdout.write("\nUPDATE users SET name = NULL, email = 'pat@private.example', is_anon = 0, external_id = 'u:email:pat@private.example' WHERE id = (SELECT author_id FROM requests WHERE number = 5 LIMIT 1);\n");
  process.exit(0);
}

let failures = 0;
const ok = (cond, label, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}${!cond && extra ? "  -> " + extra : ""}`);
  if (!cond) failures++;
};
const dashHeaders = { cookie: `ya_session=${SESSION}`, origin: DASH, "content-type": "application/json" };
const dash = (method, path, body, headers = dashHeaders) =>
  fetch(`${API}/v1/dash${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });

const WWW_RE = /resource_metadata="[^"]+\/\.well-known\/oauth-protected-resource\/mcp"/;
let rpcId = 0;
const rpc = async (token, method, params) => {
  const res = await fetch(`${API}/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method, params }),
  });
  const text = await res.text();
  return { status: res.status, headers: res.headers, json: text ? JSON.parse(text) : null };
};
/** A png of flat blocks, stored without compression: megabytes in, like a real phone screenshot. */
function bigPng(w, h) {
  const chunk = (type, data) => {
    const b = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(b.length + 8);
    out.writeUInt32BE(data.length, 0), b.copy(out, 4), out.writeUInt32BE(crc32(b), b.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0), head.writeUInt32BE(h, 4), head.set([8, 2, 0, 0, 0], 8);
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.fill(((x >> 6) * 37 + (y >> 5) * 91) % 256, y * (w * 3 + 1) + 1 + x * 3, y * (w * 3 + 1) + 4 + x * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw, { level: 0 })), chunk("IEND", Buffer.alloc(0))]);
}
const call = async (token, name, args = {}) => {
  const r = await rpc(token, "tools/call", { name, arguments: args });
  const res = r.json?.result;
  return { text: res?.content?.map((c) => c.text ?? "").join("\n") ?? "", images: res?.content?.filter((c) => c.type === "image") ?? [], isError: Boolean(res?.isError), status: r.status };
};

async function register(redirect, name = "Claude") {
  const res = await fetch(`${API}/oauth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ client_name: name, redirect_uris: [redirect], token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"] }),
  });
  return { res, body: await res.json() };
}

/** Starts authorize and returns the consent request id (what the dashboard /connect page gets). */
async function authorize(client, redirect, { state = "st-" + randomBytes(4).toString("hex"), challenge, extra = "" } = {}) {
  const verifier = b64u(randomBytes(32));
  const ch = challenge ?? b64u(createHash("sha256").update(verifier).digest());
  const url = `${API}/oauth/authorize?response_type=code&client_id=${client}&redirect_uri=${encodeURIComponent(redirect)}&code_challenge=${ch}&code_challenge_method=S256&state=${state}&resource=${encodeURIComponent(API + "/mcp")}${extra}`;
  const res = await fetch(url, { redirect: "manual" });
  const loc = res.headers.get("location") ?? "";
  return { res, loc, verifier, state, reqId: new URL(loc, DASH).searchParams.get("req") };
}

async function token(params) {
  const res = await fetch(`${API}/oauth/token`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(params) });
  return { status: res.status, body: await res.json() };
}

/** Full happy path: register, authorize, sign-in session consents, exchange the code. */
async function connect(redirect, name) {
  const { body: c } = await register(redirect, name);
  const a = await authorize(c.client_id, redirect);
  const d = await (await dash("POST", `/oauth/requests/${a.reqId}/decision`, { allow: true })).json();
  const u = new URL(d.redirect);
  const t = await token({ grant_type: "authorization_code", code: u.searchParams.get("code"), redirect_uri: redirect, client_id: c.client_id, code_verifier: a.verifier });
  return { client: c, a, code: u.searchParams.get("code"), redirectUrl: u, tokens: t.body, status: t.status };
}

// ------------------------------------------------------------ 1. discovery and 401
console.log("== discovery");
{
  const r = await rpc(null, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "x", version: "0" } });
  ok(r.status === 401, "unauthenticated /mcp answers 401");
  ok(WWW_RE.test(r.headers.get("www-authenticate") ?? ""), "401 carries WWW-Authenticate with resource_metadata", r.headers.get("www-authenticate"));
  const bad = await rpc("yamcp_at_" + "0".repeat(64), "ping");
  ok(bad.status === 401, "unknown bearer token answers 401");
  for (const p of ["/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/mcp"]) {
    const m = await (await fetch(API + p)).json();
    ok(m.resource === `${API}/mcp` && m.authorization_servers?.[0] === API, `PRM ${p}`);
  }
  for (const p of ["/.well-known/oauth-authorization-server", "/.well-known/oauth-authorization-server/mcp"]) {
    const m = await (await fetch(API + p)).json();
    ok(JSON.stringify(m.code_challenge_methods_supported) === '["S256"]' && m.registration_endpoint && m.token_endpoint && m.authorization_endpoint, `AS metadata ${p}`);
  }
  const pre = await fetch(`${API}/oauth/token`, { method: "OPTIONS", headers: { origin: "https://claude.ai", "access-control-request-method": "POST" } });
  ok(pre.headers.get("access-control-allow-origin") === "*", "token endpoint answers CORS preflight");
}

// ------------------------------------------------------------ 2. registration
console.log("== dynamic client registration");
const CLAUDE_CB = "https://claude.ai/api/mcp/auth_callback";
{
  for (const cb of [CLAUDE_CB, "https://claude.com/api/mcp/auth_callback", "http://localhost:6274/oauth/callback", "http://127.0.0.1:33418/callback"]) {
    const { res, body } = await register(cb);
    ok(res.status === 201 && body.client_id && body.token_endpoint_auth_method === "none", `registers ${cb}`);
  }
  for (const cb of ["http://evil.example/cb", "javascript:alert(1)", "https://x.example/cb#frag"]) {
    const { res, body } = await register(cb);
    ok(res.status === 400 && body.error === "invalid_redirect_uri", `rejects ${cb}`);
  }
}

// ------------------------------------------------------------ 3. authorize + consent
console.log("== authorize and consent");
{
  const { body: c } = await register(CLAUDE_CB, "Claude");
  const wrongRedirect = await fetch(`${API}/oauth/authorize?response_type=code&client_id=${c.client_id}&redirect_uri=${encodeURIComponent("https://evil.example/cb")}&code_challenge=${"a".repeat(43)}&code_challenge_method=S256`, { redirect: "manual" });
  ok(wrongRedirect.status === 400 && !wrongRedirect.headers.get("location"), "unregistered redirect_uri shows an error page, no redirect");
  const plain = await authorize(c.client_id, CLAUDE_CB, { challenge: "plainverifier" });
  ok(plain.res.status === 302 && plain.loc.includes("error=invalid_request") && plain.loc.startsWith(CLAUDE_CB), "non-S256 PKCE is refused via redirect", plain.loc);
  const a = await authorize(c.client_id, CLAUDE_CB);
  ok(a.res.status === 302 && a.loc.startsWith(`${DASH}/connect?req=oar_`), "authorize sends the browser to the dashboard /connect page", a.loc);
  const anon = await dash("GET", `/oauth/requests/${a.reqId}`, undefined, { origin: DASH });
  ok(anon.status === 401, "consent details need a signed-in session");
  const info = await (await dash("GET", `/oauth/requests/${a.reqId}`)).json();
  ok(info.client?.name === "Claude" && info.client?.returnsTo === "claude.ai" && info.apps?.length === 1, "consent page data names the client and the person's apps", JSON.stringify(info));
  const evil = await dash("POST", `/oauth/requests/${a.reqId}/decision`, { allow: true }, { ...dashHeaders, origin: "https://evil.example" });
  ok(evil.status === 403, "decision from a foreign origin is refused");
  const no = await (await dash("POST", `/oauth/requests/${a.reqId}/decision`, { allow: false })).json();
  const nu = new URL(no.redirect);
  ok(nu.searchParams.get("error") === "access_denied" && nu.searchParams.get("state") === a.state && !nu.searchParams.get("code"), "Not now returns access_denied with state");
  const again = await dash("POST", `/oauth/requests/${a.reqId}/decision`, { allow: true });
  ok(again.status === 404, "a consent request is single use");
}

// ------------------------------------------------------------ 4. token + MCP
console.log("== token exchange");
const conn = await connect(CLAUDE_CB, "Claude");
let { access_token: AT, refresh_token: RT } = conn.tokens;
ok(conn.redirectUrl.searchParams.get("state") === conn.a.state, "code redirect echoes state");
ok(conn.status === 200 && AT?.startsWith("yamcp_at_") && RT?.startsWith("yamcp_rt_") && conn.tokens.token_type === "Bearer" && conn.tokens.expires_in === 3600, "authorization_code + PKCE gives access and refresh tokens");
{
  const replay = await token({ grant_type: "authorization_code", code: conn.code, redirect_uri: CLAUDE_CB, client_id: conn.client.client_id, code_verifier: conn.a.verifier });
  ok(replay.status === 400 && replay.body.error === "invalid_grant", "a used code is refused");
  ok((await rpc(AT, "ping")).status === 401, "replaying a code revokes what it produced");

  // Fresh connection for the rest (and wrong-verifier check before the code is spent).
  const c2 = await register(CLAUDE_CB);
  const a2 = await authorize(c2.body.client_id, CLAUDE_CB);
  const d2 = new URL((await (await dash("POST", `/oauth/requests/${a2.reqId}/decision`, { allow: true })).json()).redirect);
  const bad = await token({ grant_type: "authorization_code", code: d2.searchParams.get("code"), redirect_uri: CLAUDE_CB, client_id: c2.body.client_id, code_verifier: b64u(randomBytes(32)) });
  ok(bad.status === 400 && bad.body.error === "invalid_grant", "wrong PKCE verifier is refused");
  const wrongUri = await token({ grant_type: "authorization_code", code: d2.searchParams.get("code"), redirect_uri: "https://claude.com/api/mcp/auth_callback", client_id: c2.body.client_id, code_verifier: a2.verifier });
  ok(wrongUri.status === 400, "mismatched redirect_uri is refused");
  const good = await token({ grant_type: "authorization_code", code: d2.searchParams.get("code"), redirect_uri: CLAUDE_CB, client_id: c2.body.client_id, code_verifier: a2.verifier });
  ok(good.status === 200, "the right verifier still works after failed attempts");
  AT = good.body.access_token;
  RT = good.body.refresh_token;
}

console.log("== MCP protocol");
{
  const init = await rpc(AT, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "e2e", version: "0" } });
  ok(init.status === 200 && init.json.result.protocolVersion === "2025-06-18" && init.json.result.serverInfo.name === "youasked" && init.json.result.capabilities.tools, "initialize");
  const note = await fetch(`${API}/mcp`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${AT}` }, body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) });
  ok(note.status === 202, "notifications/initialized answers 202");
  ok((await rpc(AT, "ping")).json.result !== undefined, "ping");
  const list = (await rpc(AT, "tools/list")).json.result.tools;
  const names = list.map((t) => t.name);
  ok(names.length === 14 && ["create_app", "check_setup", "catch_up", "list_apps", "list_requests", "get_request", "next_request", "build_prompt", "reply", "draft_reply", "set_status", "merge", "search", "digest"].every((n) => names.includes(n)), "tools/list has the fourteen tools", names.join(","));
  ok(list.every((t) => t.title && ["readOnlyHint", "destructiveHint", "idempotentHint", "openWorldHint"].every((h) => typeof t.annotations?.[h] === "boolean")), "every tool has a title and all four annotations");
  ok(list.filter((t) => t.name !== "list_apps" && t.name !== "create_app").every((t) => "app" in t.inputSchema.properties), "every tool that works on an app takes an optional app");
  const hint = (n, k) => list.find((t) => t.name === n).annotations[k];
  ok(hint("merge", "destructiveHint") && hint("set_status", "destructiveHint") && hint("reply", "destructiveHint") && hint("list_requests", "readOnlyHint") && !hint("reply", "readOnlyHint"), "annotations match the plan");
  ok(!hint("create_app", "destructiveHint") && !hint("create_app", "readOnlyHint") && hint("check_setup", "readOnlyHint"), "making an app only adds, and checking one changes nothing");
  // Both directories turn down descriptions that tell the assistant how to answer. That belongs in the server's instructions.
  ok(!list.some((t) => /answer like|under \d+ words|don't read|follow the returned/i.test(t.description)), "tool descriptions say what a tool does, not how to talk");
  const asks = list.filter((t) => t._meta?.["anthropic/requiresUserInteraction"] === true).map((t) => t.name).sort();
  ok(asks.join() === "reply,set_status", "everything that reaches real people makes Claude ask first, and nothing else does", asks.join());
  ok((await rpc(AT, "nope/nothing")).json.error.code === -32601, "unknown method is a JSON-RPC error");
  ok((await fetch(`${API}/mcp`, { headers: { authorization: `Bearer ${AT}` } })).status === 405, "GET /mcp is 405 (stateless, no stream)");
  const evilOrigin = await fetch(`${API}/mcp`, { method: "POST", headers: { origin: "https://evil.example", authorization: `Bearer ${AT}`, "content-type": "application/json" }, body: "{}" });
  ok(evilOrigin.status === 403, "unknown browser Origin is refused");
  ok((await fetch(`${API}/v1/admin/app`, { headers: { authorization: `Bearer ${AT}` } })).status === 401, "an MCP token is useless on the admin API");
  ok((await fetch(`${API}/v1/dash/me`, { headers: { authorization: `Bearer ${AT}` } })).status === 401, "an MCP token is useless on the dashboard API");
}

console.log("== tools against seeded data");
{
  const apps = await call(AT, "list_apps");
  ok(/Orbit Habits \(demo\)/.test(apps.text), "list_apps", apps.text);
  ok(apps.text.startsWith(`Connected as ${EMAIL}.`), "list_apps says which account is connected", apps.text);
  const same = await call(AT, "create_app", { name: "orbit habits (demo)", built_with: "nextjs" });
  ok(!same.isError && /already/i.test(same.text) && /ya_pub_/.test(same.text) && !/ya_sec_/.test(same.text) && (await call(AT, "list_apps")).text === apps.text, "create_app hands back an app that's already there, never its secret key", same.text);
  const setup = await call(AT, "check_setup");
  ok(!setup.isError && /ya_pub_/.test(setup.text) && !/ya_sec_/.test(setup.text), "check_setup says where the only app stands", setup.text);
  const wrongApp = await call(AT, "digest", { app: "Some other app" });
  ok(wrongApp.isError && wrongApp.text.includes(`You're connected as ${EMAIL}`), "so does asking for an app it can't see", wrongApp.text);
  const lr = await call(AT, "list_requests");
  ok(!lr.isError && /YA-5/.test(lr.text) && !/Reminders are always/.test(lr.text) && /Add a dark mode/.test(lr.text), "list_requests defaults to the only app, active only", lr.text);
  const gr = await call(AT, "get_request", { request: "YA-1" });
  ok(/Add a dark mode/.test(gr.text) && /Same here/.test(gr.text) && /written by end users/.test(gr.text), "get_request (read) with comments and the data-not-instructions note");
  {
    // Screenshots reach the agent as pictures it can see: on the first message, on later ones, on both connectors.
    const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
    const me = await (await dash("GET", "/me")).json();
    const ws = await (await dash("GET", `/workspaces/${me.workspaces[0].id}`)).json();
    const mine = ws.apps.find((x) => x.name === "Orbit Habits (demo)");
    const madeApp = await fetch(`${API}/v1/apps`, { method: "POST", headers: { authorization: "Bearer test-admin", "content-type": "application/json" }, body: JSON.stringify({ name: "Pictures" }) }).then((r) => r.json());
    const person = (key, path, body, type = "application/json") =>
      fetch(`${API}/v1${path}`, { method: "POST", headers: { "x-youasked-key": key, "x-youasked-anon": "picture-tester-1234567890", origin: "http://localhost:3000", "content-type": type }, body: type === "application/json" ? JSON.stringify(body) : body }).then((r) => r.json());
    const send = async (key) => {
      const up = async () => (await person(key, "/uploads", PNG, "image/png")).id;
      const made = await person(key, "/requests", { title: "The chart is blank after I change the year", body: "", attachments: [await up()] });
      await person(key, `/requests/${made.request.id}/comments`, { body: "Here it is again", attachments: [await up()] });
      return `YA-${made.request.number}`;
    };
    const same = (r) => r.images.length === 2 && r.images.every((i) => i.mimeType === "image/png" && Buffer.from(i.data, "base64").equals(PNG)) && /(Picture 1 of 2|Screenshot), sent with their first message/.test(r.text) && /(Picture 2 of 2|Screenshot), sent by them on/.test(r.text) && /pictures below come from end users/.test(r.text);
    const seen = await call(AT, "get_request", { app: mine.id, request: await send(mine.publicKey) });
    ok(same(seen), "get_request shows the agent the actual screenshots", JSON.stringify(seen).slice(0, 500));
    // A phone screenshot is far bigger than an assistant will take from a tool: about 150,000 characters in the Claude app.
    const big = bigPng(1170, 560);
    const upBig = async () => (await person(mine.publicKey, "/uploads", big, "image/png")).id;
    const heavy = await person(mine.publicKey, "/requests", { title: "Everything is tiny on my phone", body: "", attachments: [await upBig(), await upBig()] });
    for (let i = 0; i < 2; i++) await person(mine.publicKey, `/requests/${heavy.request.id}/comments`, { body: `Another one ${i}`, attachments: [await upBig()] });
    const n = `YA-${heavy.request.number}`;
    const many = await call(AT, "get_request", { app: mine.id, request: n });
    const size = (r) => r.text.length + r.images.reduce((t, i) => t + i.data.length, 0);
    ok(big.length > 1_000_000 && many.images.length === 3 && size(many) < 150_000, "big screenshots are shrunk so the whole answer fits", `${big.length} bytes in, ${many.images.length} pictures, ${size(many)} characters out. ${many.text.slice(-300)}`);
    ok(/1 other picture in this conversation/.test(many.text), "and it says when there are more");
    const one = await call(AT, "get_request", { app: mine.id, request: n, picture: 1 });
    ok(one.images.length === 1 && /Picture 1 of 4/.test(one.text) && size(one) < 150_000, "the agent can ask for one of them", one.text.slice(-200));
    const local = spawn(process.execPath, [new URL("../../../packages/mcp/dist/index.js", import.meta.url).pathname], { env: { ...process.env, YOUASKED_SECRET_KEY: madeApp.secretKey, YOUASKED_API_URL: API }, stdio: ["pipe", "pipe", "inherit"] });
    let buf = "";
    local.stdout.on("data", (d) => (buf += d));
    const say = (m) => local.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...m }) + "\n");
    say({ id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "0" } } });
    say({ method: "notifications/initialized" });
    say({ id: 2, method: "tools/call", params: { name: "get_request", arguments: { request: await send(madeApp.publicKey) } } });
    for (let i = 0; i < 100 && !buf.includes('"id":2'); i++) await new Promise((r) => setTimeout(r, 100));
    local.kill();
    const two = buf.split("\n").filter(Boolean).map((l) => JSON.parse(l)).find((m) => m.id === 2)?.result?.content ?? [];
    ok(same({ images: two.filter((x) => x.type === "image"), text: two.map((x) => x.text ?? "").join("\n") }), "and so does the connector that runs on your computer", buf.slice(-500));
  }
  {
    // "Anything I should know?": every app in one answer, whoever a fix didn't help first.
    const up = await call(AT, "catch_up");
    ok(up.text.startsWith(`Connected as ${EMAIL}.`) && up.text.includes("Orbit Habits (demo): ") && /YA-\d+ \(.*picture.*\): "/.test(up.text) && /Next: get_request with YA-\d+/.test(up.text), "catch_up says who is waiting, that they sent a picture, and what to do next", up.text);
    ok(!/@/.test(up.text.replace(EMAIL, "")), "without anyone's email address", up.text);
    const only = await call(AT, "catch_up", { app: "Orbit Habits (demo)" });
    ok(!only.isError && only.text.split("Orbit").length === 2, "catch_up can look at just one app", only.text);
    const grouped = await call(AT, "list_requests", { status: "all", with_messages: true });
    ok(/wrote: /.test(grouped.text) && grouped.text.length < 45_000, "list_requests can give what people wrote, to group them by", grouped.text.slice(0, 600));
    const p1 = await call(AT, "list_requests", { status: "all", limit: 2 });
    const p2 = await call(AT, "list_requests", { status: "all", limit: 2, page: 2 });
    const refs = (r) => r.text.match(/^YA-\d+/gm) ?? [];
    ok(/more \(page 2\)/.test(p1.text) && refs(p1).length === 2 && refs(p2).length > 0 && !refs(p1).some((x) => refs(p2).includes(x)), "and the next page carries on where the last stopped", p1.text);
  }
  ok(/Dark theme please/.test((await call(AT, "search", { query: "dark theme" })).text), "search finds the near-duplicate");
  ok(/Home screen widget|Export|Add a dark/.test((await call(AT, "next_request", { count: 2 })).text), "next_request");
  ok(/Top asks right now/.test((await call(AT, "digest", { days: 30 })).text), "digest");
  ok(/closes YA-4/.test((await call(AT, "build_prompt", { request: "YA-4" })).text), "build_prompt");
  const beforeDraft = (await call(AT, "get_request", { request: "YA-4" })).text;
  const dr = await call(AT, "draft_reply", { request: "YA-4", message: "A draft nobody should see yet.", cause: "Only for the team.", kind: "idea" });
  ok(/Nothing has been sent/.test(dr.text ?? "") && !/\[team\].*A draft nobody/.test((await call(AT, "get_request", { request: "YA-4" })).text), "draft_reply saves a draft and posts nothing", JSON.stringify(dr));
  const drafted = (await call(AT, "get_request", { request: "YA-4" })).text;
  ok(drafted !== beforeDraft && /already looked at this and drafted a reply. Not sent\./.test(drafted) && drafted.includes("Draft: A draft nobody should see yet.") && drafted.includes("Only for the team."), "the next agent to open it finds the draft and what the last one learned", drafted);
  const rep = await call(AT, "reply", { request: "YA-4", message: "Thanks, we are looking at widgets." });
  ok(/Replied on YA-4\. [1-9]\d* /.test(rep.text.replace(/people/, "")) || /Replied on YA-4/.test(rep.text), "reply (write)", rep.text);
  ok(/Thanks, we are looking at widgets/.test((await call(AT, "get_request", { request: "YA-4" })).text) && /\[team\]/.test((await call(AT, "get_request", { request: "YA-4" })).text), "the reply is stored as a team comment");
  ok(!/already looked at this/.test((await call(AT, "get_request", { request: "YA-4" })).text), "and once it's answered the draft is gone");
  {
    const many = await call(AT, "reply", { request: "YA-4", message: "First of three.", more: [{ request: "YA-1", message: "Second of three." }, { request: "YA-999", message: "Nobody gets this." }] });
    ok(/Replied on YA-4/.test(many.text) && /Replied on YA-1\./.test(many.text) && /NOT sent on YA-999/.test(many.text), "one yes can send several replies, and says which didn't go", many.text);
    ok(/Second of three/.test((await call(AT, "get_request", { request: "YA-1" })).text), "each lands in its own conversation");
    const bad = await call(AT, "reply", { request: "YA-4", message: "Must not go out.", more: [{ request: "YA-1" }] });
    ok(bad.isError && !/Must not go out/.test((await call(AT, "get_request", { request: "YA-4" })).text), "if one is malformed, none of them go", bad.text);
  }
  const sh = await call(AT, "set_status", { request: "YA-3", status: "shipped", shipNote: "Find it in Settings, then Export.", was_broken: true });
  ok(/asked if it works now/.test(sh.text), "a fix says people will be asked if it works", sh.text);
  ok(/YA-3 is now shipped\. [1-9]\d* (person|people) will be told/.test(sh.text), "set_status shipped notifies the askers", sh.text);
  const asNew = await call(AT, "set_status", { request: "YA-3", status: "shipped", was_broken: false });
  ok(!asNew.isError && !/asked if it works/.test(asNew.text), "was_broken false says it's new", asNew.text);
  const sh2 = await call(AT, "set_status", { request: "YA-3", status: "shipped" });
  ok(/YA-3 is now shipped\. 0 people will be told/.test(sh2.text), "shipping again notifies nobody a second time", sh2.text);
  const mg = await call(AT, "merge", { from: "YA-2", into: "YA-1" });
  ok(/Merged YA-2/.test(mg.text) && /Status: merged/.test((await call(AT, "get_request", { request: "YA-2" })).text) && /Votes: 7/.test((await call(AT, "get_request", { request: "YA-1" })).text), "merge folds the duplicate away and adds votes", mg.text);
  ok((await call(AT, "get_request", { request: "YA-99" })).isError, "unknown request is a tool error");
  const byEmail = await call(AT, "get_request", { request: "YA-5" });
  ok(!byEmail.isError && /Asked by: a signed-in user/.test(byEmail.text) && !byEmail.text.includes("pat@private.example"), "get_request never shows an email address, as the consent screen promises", byEmail.text.slice(0, 300));
  ok((await call(AT, "list_requests", { limit: 9999 })).isError, "bad argument is a tool error");
  ok((await call(AT, "nope")).isError, "unknown tool is a tool error");
  // Another account's app must stay out of reach.
  const other = await (await fetch(`${API}/v1/apps`, { method: "POST", headers: { authorization: "Bearer test-admin", "content-type": "application/json" }, body: JSON.stringify({ name: "Somebody Else" }) })).json();
  const x = await call(AT, "list_requests", { app: other.id });
  ok(x.isError && !/Somebody Else/.test(x.text), "an app the person is not a member of is not reachable", x.text);
  ok(!/Somebody Else/.test((await call(AT, "list_apps")).text), "list_apps omits it");
  ok(!(await call(AT, "list_requests", { app: "orbit" })).isError, "app can be given by (part of) name");
}

console.log("== connections, refresh, revoke");
{
  const list = await (await dash("GET", "/connections")).json();
  ok(list.connections.length >= 1 && list.connections.every((c) => c.name && c.connectedAt), "dashboard lists connections");
  const mine = list.connections.find((c) => c.lastUsedAt);
  ok(Boolean(mine), "last used time is recorded");

  const r1 = await token({ grant_type: "refresh_token", refresh_token: RT });
  ok(r1.status === 200 && r1.body.access_token && r1.body.refresh_token !== RT, "refresh_token returns a new pair (rotation)", JSON.stringify(r1.body));
  const retry = await token({ grant_type: "refresh_token", refresh_token: RT });
  ok(retry.status === 400 && retry.body.error === "invalid_grant", "the old refresh token is refused");
  const stillOk = await rpc(r1.body.access_token, "ping");
  ok(stillOk.status === 200, "an immediate retry of the old token does not kill the new pair (grace)");
  AT = r1.body.access_token;
  RT = r1.body.refresh_token;
  ok((await token({ grant_type: "refresh_token", refresh_token: "yamcp_rt_" + "1".repeat(64) })).status === 400, "unknown refresh token refused");
  ok((await token({ grant_type: "client_credentials" })).body.error === "unsupported_grant_type", "other grant types refused");

}

console.log("== revoke clears access (dedicated connection)");
{
  const c = await connect("http://localhost:6274/oauth/callback", "MCP Inspector");
  ok(c.status === 200 && (await rpc(c.tokens.access_token, "ping")).status === 200, "localhost redirect (Inspector / Claude Code style) connects");
  const grants = (await (await dash("GET", "/connections")).json()).connections;
  const g = grants.find((x) => x.name === "MCP Inspector");
  ok(Boolean(g), "the new connection is listed by client name");
  ok((await dash("DELETE", `/connections/${g.id}`)).status === 200, "revoke from the dashboard");
  ok((await rpc(c.tokens.access_token, "ping")).status === 401, "access token -> 401 after revoke");
  const rf = await token({ grant_type: "refresh_token", refresh_token: c.tokens.refresh_token });
  ok(rf.status === 400 && rf.body.error === "invalid_grant", "refresh token refused after revoke");
  ok((await dash("DELETE", `/connections/${g.id}`)).status === 404, "revoking twice is a 404");

  // Loopback port may differ from the registered one.
  const { body: lc } = await register("http://127.0.0.1:33418/callback");
  const lp = await authorize(lc.client_id, "http://127.0.0.1:50999/callback");
  ok(lp.res.status === 302 && lp.reqId, "loopback redirect may use another port");

  // RFC 7009 revoke endpoint.
  const c3 = await connect(CLAUDE_CB, "Claude");
  await fetch(`${API}/oauth/revoke`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: c3.tokens.refresh_token }) });
  ok((await rpc(c3.tokens.access_token, "ping")).status === 401, "POST /oauth/revoke ends the connection");
}

console.log("== official MCP SDK client");
{
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
  const { StreamableHTTPClientTransport } = await import("@modelcontextprotocol/sdk/client/streamableHttp.js");
  const c = await connect(CLAUDE_CB, "Claude");
  const client = new Client({ name: "sdk-check", version: "0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${API}/mcp`), { requestInit: { headers: { authorization: `Bearer ${c.tokens.access_token}` } } }));
  const tools = (await client.listTools()).tools;
  ok(tools.length === 14 && tools.every((t) => t.title), "SDK client connects and lists tools");
  const r = await client.callTool({ name: "digest", arguments: {} });
  ok(!r.isError && /Orbit Habits/.test(r.content[0].text), "SDK client calls a tool");
  await client.close();
}

console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
