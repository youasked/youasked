// What a search while someone types leaves behind (nothing), and who sees the page a request came from (the team only).
// Against `wrangler dev --local` (port 18733, database in /tmp/ya-state). Run by test/run.sh.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
const API = "http://localhost:18733", STATE = process.env.STATE ?? "/tmp/ya-state";
let failures = 0;
const ok = (cond, label, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  leaves: ${label}${!cond && extra ? "  -> " + extra : ""}`);
  if (!cond) failures++;
};
const json = { "content-type": "application/json" };
const j = async (res) => { const text = await res.text(); let body = {}; try { body = JSON.parse(text); } catch {} return { status: res.status, text, body, kept: res.headers.get("cache-control") }; };
const signup = (body) => fetch(`${API}/v1/signup`, { method: "POST", headers: { ...json, "cf-connecting-ip": "203.0.113.78" }, body: JSON.stringify(body) }).then(j);
const person = (app, device, ip = "203.0.113.79") => (method, path, body) =>
  fetch(`${API}/v1${path}`, { method, headers: { "x-youasked-key": app.publicKey, "x-youasked-anon": device, "cf-connecting-ip": ip, origin: "http://localhost:3000", ...(body ? json : {}) }, body: body ? JSON.stringify(body) : undefined }).then(j);
const team = (app) => (path) => fetch(`${API}/v1/admin${path}`, { headers: { authorization: `Bearer ${app.secretKey}` } }).then(j);
/**
 * Whether the words are anywhere in what we store: the database, its journal and the pictures. Wrangler on a developer's
 * computer also keeps a log of every call with its address, in "observability". That's the one wrangler.jsonc turns off for real.
 */
const kept = (words) => readdirSync(STATE, { recursive: true, withFileTypes: true }).some((f) => f.isFile() && !/observability/.test(f.parentPath) && readFileSync(join(f.parentPath, f.name)).includes(words));

const app = (await signup({ name: "Leaves", privateMode: false })).body;
const stamp = Date.now();
const maya = person(app, `maya-device-${stamp}`), tom = person(app, `tom-device-${stamp}`);
const page = `/orders/${stamp}`;
const made = await maya("POST", "/requests", { title: "Export charts to a spreadsheet", body: "For my accountant.", context: { path: `${page}?email=maya@example.com&reset=abc#token=xyz`, topic: "charts" } });
ok(made.status === 201, "a request with a page on it", made.text);
const id = made.body.request.id;

// ---------------------------------------------------------------- the search
const ip = `198.51.100.${stamp % 250}`, device = `only-typing-${stamp}`;
const typing = person(app, device, ip);
const typed = `export charts quilt${stamp}`;
const found = await typing("POST", "/requests/similar", { q: typed });
ok(found.status === 200 && found.body.requests?.[0]?.id === id, "typed text sent in the body finds the request", found.text);
const old = await typing("GET", `/requests/similar?q=${encodeURIComponent(typed)}`);
ok(old.status === 200 && old.body.requests?.[0]?.id === id, "widgets that still use the address keep working", old.text);
ok(found.kept === "no-store" && old.kept === "no-store", "the answers aren't kept by a browser or anything in between", `${found.kept}, ${old.kept}`);
for (const bad of [{}, { q: 7 }, { q: ["a"] }, { q: "ab" }]) { const r = await typing("POST", "/requests/similar", bad); ok(r.status === 200 && r.body.requests?.length === 0, `nothing to look for: ${JSON.stringify(bad)}`, r.text); }
ok(kept("Export charts to a spreadsheet"), "(a request somebody sent is in the database, so looking there works)");
ok(!kept(`quilt${stamp}`), "what was typed is nowhere in the database");
ok(!kept(device), "nor who was typing");
ok(!kept(`similar:${ip}`), "nor the network it came from");
const only = (await signup({ name: "Leaves only you", privateMode: true })).body;
await person(only, `sam-device-${stamp}`)("POST", "/requests", { title: "Export charts to a spreadsheet" });
const inPrivate = person(only, device, ip);
ok((await inPrivate("POST", "/requests/similar", { q: typed })).text === '{"requests":[]}' && (await inPrivate("GET", "/requests/similar?q=export%20charts")).text === '{"requests":[]}', "with only you there is never anything to find");
// 300 an hour from one network, still without a row.
const many = await Promise.all(Array.from({ length: 305 }, () => typing("POST", "/requests/similar", { q: "export charts" }).then((r) => r.status)));
ok(many.includes(429) && !kept(`similar:${ip}`), "someone hammering it is told to slow down, and that leaves no row either", [...new Set(many)].join());
// Cloudflare would write every address and caller down for us unless it's told not to.
const settings = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8").replace(/^\s*\/\/.*$/gm, "");
ok(/"redact_query_string":\s*true/.test(settings) && /"invocation_logs":\s*false/.test(settings), "our logs leave out calls and everything after ? in an address");

// ---------------------------------------------------------------- the page
for (const [who, p] of [["someone else", tom], ["the person who wrote it", maya]]) {
  const seen = (await Promise.all(["/requests?status=all", "/requests?status=all&sort=new", `/requests/${id}`, "/me/requests", "/config"].map((x) => p("GET", x)))).map((r) => r.text).join() + (await p("POST", "/requests/similar", { q: "export charts" })).text;
  ok(seen.includes(id) && !seen.includes(page), `the page isn't in anything ${who} can load`, seen.slice(Math.max(0, seen.indexOf(page) - 80), seen.indexOf(page) + 60));
}
ok(!made.text.includes(page) && made.body.request.context?.topic === "charts", "nor in the answer to sending it, which still has the topic", made.text);
const forTeam = (await team(app)("/requests?status=all")).text;
ok(forTeam.includes(`"path":"${page}"`), "the team does see it", forTeam.slice(0, 300));
ok(!kept("reset=abc") && !kept("token=xyz"), "what came after ? and # was never saved");
process.exit(failures ? 1 : 0);
