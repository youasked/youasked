// Bundle with esbuild, run with node --test from apps/api.
// Connecting an assistant while signed out: the request has to survive the trip to Google or GitHub and back.
import assert from "node:assert/strict";
import { createHash, timingSafeEqual } from "node:crypto";
import { test, type TestContext } from "node:test";
import { Hono } from "hono";
import auth from "../src/auth";
import { createDash } from "../src/dash";
import { oauth } from "../src/mcp-oauth";
import { d1 } from "./d1";

// Workers exposes timingSafeEqual on SubtleCrypto.
Object.assign(crypto.subtle, { timingSafeEqual });

const DASH = "https://app.youasked.dev";
const API = "https://api.youasked.dev";
const BACK = "https://chatgpt.com/connector_platform_oauth_redirect";
const VERIFIER = "v".repeat(50);
const CHALLENGE = createHash("sha256").update(VERIFIER).digest("base64url");

/** The API with a browser in front of it, which keeps cookies by path and name as a real one does. */
function world(t: TestContext) {
  const { db, DB } = d1();
  t.after(() => db.close());
  const env = {
    DASHBOARD_URL: DASH, API_URL: API, GOOGLE_CLIENT_ID: "g", GOOGLE_CLIENT_SECRET: "gs", GITHUB_CLIENT_ID: "h", GITHUB_CLIENT_SECRET: "hs",
    DB,
  } as any;

  const provider = { up: true, verified: true };
  t.mock.method(globalThis, "fetch", async (url: string | URL) => {
    const u = String(url);
    if (!provider.up) return new Response("no", { status: 500 });
    if (u === "https://oauth2.googleapis.com/token") {
      const claims = { sub: "1", email: "mei@example.com", email_verified: provider.verified, name: "Mei Lin" };
      return Response.json({ id_token: `x.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.y` });
    }
    if (u === "https://github.com/login/oauth/access_token") return Response.json({ access_token: "t" });
    if (u === "https://api.github.com/user") return Response.json({ id: 7, login: "mei", name: "Mei Lin" });
    if (u === "https://api.github.com/user/emails") return Response.json([{ email: "mei@example.com", primary: true, verified: provider.verified }]);
    throw new Error(`unexpected call to ${u}`);
  });

  const app = new Hono<any>();
  app.onError((err, c) => ("getResponse" in err ? (err as any).getResponse() : (console.error(err), c.json({ error: String(err) }, 500))));
  app.route("/v1/auth", auth);
  app.route("/v1/dash", createDash(() => new Response("no")));
  app.route("/", oauth);
  let jar: { name: string; value: string; path: string }[] = [];
  const later: Promise<unknown>[] = [];
  const go = async (path: string, init: RequestInit = {}) => {
    const url = new URL(path, API);
    const cookie = jar.filter((k) => url.pathname.startsWith(k.path)).map((k) => `${k.name}=${k.value}`).join("; ");
    const r = await app.request(url.toString(), { ...init, headers: { "user-agent": "Mozilla/5.0 (iPhone)", "content-type": "application/json", cookie, ...init.headers } }, env, { waitUntil: (p: Promise<unknown>) => void later.push(p), passThroughOnException() {} } as any);
    for (const line of r.headers.getSetCookie()) {
      const [, name, value, rest] = /^([^=]+)=([^;]*)(.*)$/.exec(line)!;
      const p = /path=([^;]+)/i.exec(rest)?.[1] ?? "/";
      jar = jar.filter((k) => !(k.name === name && k.path === p));
      if (!/max-age=0/i.test(rest)) jar.push({ name, value, path: p });
    }
    await Promise.all(later.splice(0));
    return r;
  };
  const to = (r: Response) => new URL(r.headers.get("location")!);

  /** An assistant sends someone to us. Gives the page they land on, as the dashboard would pass it to sign-in. */
  const arrive = async () => {
    const client = (await (await go("/oauth/register", { method: "POST", body: JSON.stringify({ client_name: "ChatGPT", redirect_uris: [BACK] }) })).json()) as { client_id: string };
    const q = new URLSearchParams({ client_id: client.client_id, redirect_uri: BACK, response_type: "code", code_challenge: CHALLENGE, code_challenge_method: "S256", state: "their state", resource: `${API}/mcp` });
    const r = await go(`/oauth/authorize?${q}`);
    assert.equal(r.status, 302);
    const at = to(r);
    assert.equal(at.origin + at.pathname, `${DASH}/connect`);
    assert.match(at.search, /^\?req=oar_\w+$/);
    return { clientId: client.client_id, page: at.pathname + at.search };
  };
  const start = async (who: string, page: string) => to(await go(`/v1/auth/${who}/start?next=${encodeURIComponent(page)}`));
  const steps = () => db.prepare("SELECT what, who, n FROM counts WHERE step = 'connect' ORDER BY rowid").all().map((r: any) => `${r.what} ${r.who} ${r.n}`);
  return { db, env, provider, go, to, arrive, start, steps, forget: () => (jar = []) };
}

for (const who of ["google", "github"]) {
  test(`${who}: signed out, through ${who}, to Allow, to a working connection`, async (t) => {
    const w = world(t);
    const { clientId, page } = await w.arrive();
    const there = await w.start(who, page);
    assert.match(there.hostname, who === "google" ? /^accounts\.google\.com$/ : /^github\.com$/);
    assert.equal(there.searchParams.get("redirect_uri"), `${API}/v1/auth/${who}/callback`);

    const back = await w.go(`/v1/auth/${who}/callback?code=c&state=${there.searchParams.get("state")}`);
    assert.equal(back.headers.get("location"), DASH + page, "they land on Allow, with the whole request in the address");

    const id = page.split("req=")[1];
    const seen = (await (await w.go(`/v1/dash/oauth/requests/${id}`)).json()) as any;
    assert.equal(seen.client.name, "ChatGPT");
    assert.equal(seen.account.email, "mei@example.com");
    const yes = (await (await w.go(`/v1/dash/oauth/requests/${id}/decision`, { method: "POST", body: JSON.stringify({ allow: true }) })).json()) as { redirect: string };
    const done = new URL(yes.redirect);
    assert.equal(done.origin + done.pathname, BACK);
    assert.equal(done.searchParams.get("state"), "their state");

    const token = await w.go("/oauth/token", { method: "POST", body: JSON.stringify({ grant_type: "authorization_code", code: done.searchParams.get("code"), code_verifier: VERIFIER, client_id: clientId, redirect_uri: BACK }) });
    assert.equal(token.status, 200);
    assert.match(((await token.json()) as any).access_token, /^yamcp_at_/);
    assert.deepEqual(w.steps(), ["asked chatgpt 1", "shown chatgpt 1", "allowed chatgpt 1"]);
  });
}

test("when it goes wrong they keep their place, so a second try still ends on Allow", async (t) => {
  const w = world(t);
  const { page } = await w.arrive();
  const login = (error: string, next = page) => `${DASH}/login?error=${error}${next === "/" ? "" : `&next=${encodeURIComponent(next)}`}`;
  const failing = async (query: string) => {
    const state = (await w.start("google", page)).searchParams.get("state");
    return (await w.go(`/v1/auth/google/callback?${query.replace("STATE", state!)}`)).headers.get("location");
  };
  assert.equal(await failing("error=access_denied&state=STATE"), login("denied"), "cancelled on Google's page");
  assert.equal(await failing("code=c&state=another"), login("bad_state"), "two tabs");
  w.provider.verified = false;
  assert.equal(await failing("code=c&state=STATE"), login("email_unverified"));
  w.provider.up = false;
  assert.equal(await failing("code=c&state=STATE"), login("provider_error"));
  assert.equal((await w.go(`/v1/auth/email/verify?token=${"a".repeat(64)}&next=${encodeURIComponent(page)}`)).headers.get("location"), login("link_expired"));
  assert.equal(w.db.prepare("SELECT COUNT(*) AS n FROM sessions").get()!.n, 0, "none of that signed anyone in");

  w.provider.up = w.provider.verified = true;
  assert.equal(await failing("code=c&state=STATE"), DASH + page, "and the second try works");

  const state = (await w.start("google", page)).searchParams.get("state");
  w.forget();
  assert.equal((await w.go(`/v1/auth/google/callback?code=c&state=${state}`)).headers.get("location"), login("bad_state", "/"), "a different browser has no cookie, so nobody is signed in");
});

test("nobody can be sent anywhere but our dashboard", async (t) => {
  const w = world(t);
  for (const next of ["//evil.example/x", "https://evil.example", "/\\evil.example", "connect", ""]) {
    const state = (await w.start("google", next)).searchParams.get("state");
    assert.equal((await w.go(`/v1/auth/google/callback?code=c&state=${state}`)).headers.get("location"), `${DASH}/`);
  }
});

test("a longer address comes back whole", async (t) => {
  const w = world(t);
  const next = "/billing?plan=solo&every=year&from=a%20b%26c&x=100%25";
  const state = (await w.start("github", next)).searchParams.get("state");
  assert.equal((await w.go(`/v1/auth/github/callback?code=c&state=${state}`)).headers.get("location"), DASH + next);
});

test("directories and our own team don't count as people connecting", async (t) => {
  const w = world(t);
  const { page } = await w.arrive();
  assert.deepEqual(w.steps(), ["asked chatgpt 1"]);
  const client = w.db.prepare("SELECT id FROM oauth_clients").get()!.id;
  const q = new URLSearchParams({ client_id: String(client), redirect_uri: BACK, response_type: "code", code_challenge: CHALLENGE, code_challenge_method: "S256" });
  await w.go(`/oauth/authorize?${q}`, { headers: { "user-agent": "Mozilla/5.0 (compatible; Rotto connector check)" } });
  await w.go(`/oauth/authorize?${q}`, { headers: { cookie: "ya_team=1" } });
  assert.deepEqual(w.steps(), ["asked chatgpt 1", "asked robot 1"]);
  assert.ok(page);
});
