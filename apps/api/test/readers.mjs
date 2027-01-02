// Who can read what people write, and the promise behind "Only you": what someone wrote then never becomes public when
// the maker switches to "Everyone" later. Against `wrangler dev --local` (port 18733). Run by test/run.sh.
const API = "http://localhost:18733";
let failures = 0;
const ok = (cond, label, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  readers: ${label}${!cond && extra ? "  -> " + extra : ""}`);
  if (!cond) failures++;
};
const j = async (res) => ({ status: res.status, body: await res.json().catch(() => ({})) });
const json = { "content-type": "application/json" };
const signup = (body) => fetch(`${API}/v1/signup`, { method: "POST", headers: { ...json, "cf-connecting-ip": "203.0.113.77" }, body: JSON.stringify(body) }).then(j);
const adminOf = (app) => (method, path, body) =>
  fetch(`${API}/v1/admin${path}`, { method, headers: { authorization: `Bearer ${app.secretKey}`, ...(body ? json : {}) }, body: body ? JSON.stringify(body) : undefined }).then(j);
const personOf = (app, name) => {
  const device = `${name}-device-${Date.now()}`;
  return (method, path, body) =>
    fetch(`${API}/v1${path}`, { method, headers: { "x-youasked-key": app.publicKey, "x-youasked-anon": device, origin: "http://localhost:3000", ...(body ? json : {}) }, body: body ? JSON.stringify(body) : undefined }).then(j);
};

// ---------------------------------------------------------------- a new app
const quiet = (await signup({ name: "Left out" })).body;
ok(quiet.privateMode === true && (await adminOf(quiet)("GET", "/app")).body.privateMode === true, "a new app where nobody chose is only you", JSON.stringify(quiet));
ok((await personOf(quiet, "x")("GET", "/config")).body.private === true, "and the widget knows it");
ok((await signup({ name: "Said so", privateMode: true })).body.privateMode === true, "only you, when asked for");
ok((await signup({ name: "Odd", privateMode: "no" })).body.privateMode === true, "anything unclear stays private");

const app = (await signup({ name: "Everyone", privateMode: false })).body;
const admin = adminOf(app);
ok(app.privateMode === false && (await admin("GET", "/app")).body.privateMode === false, "everyone, when asked for");

// ---------------------------------------------------------------- everyone, then only you, then everyone again
const slug = `readers-${Date.now() % 1000000}`;
await admin("PATCH", "/app", { slug, publicBoard: true });
const [maya, tom, sam] = ["maya", "tom", "sam"].map((n) => personOf(app, n));
const old = (await maya("POST", "/requests", { title: "Calendar view", body: "A month at a time." })).body.request;
await tom("POST", `/requests/${old.id}/vote`);
await tom("POST", `/requests/${old.id}/comments`, { body: "Said to everyone" });

await admin("PATCH", "/app", { privateMode: true });
// Maya goes on about her older request, and writes a new one. The widget tells her only the team can see it.
await maya("POST", `/requests/${old.id}/comments`, { body: "SECRET follow-up, my order is 4417" });
const team = await admin("POST", `/requests/${old.id}/comments`, { body: "SECRET answer about your order" });
ok(team.body.notified === 1, "the team's answer reaches Maya only, not Tom who wrote there before", JSON.stringify(team.body));
ok(!JSON.stringify((await tom("GET", "/config")).body).includes("SECRET"), "Tom isn't shown it in a notice");
const secret = (await maya("POST", "/requests", { title: "SECRET refund for order 4417", body: "SECRET my card was charged twice" })).body.request;
await maya("POST", `/requests/${secret.id}/comments`, { body: "SECRET it's the blue card" });
// A fix for the older one, and she's still stuck.
await admin("PATCH", `/requests/${old.id}`, { status: "shipped", bug: true });
const stuck = await maya("POST", `/requests/${old.id}/outcome`, { working: false, note: "SECRET still wrong for 4417" });
ok(stuck.status === 200, "still stuck, said in private", JSON.stringify(stuck.body));
const during = (await maya("GET", `/requests/${old.id}`)).body;
ok(during.comments.filter((c) => c.body.includes("SECRET")).length === 3, "Maya reads her own conversation", JSON.stringify(during.comments?.map((c) => c.body)));

await admin("PATCH", "/app", { privateMode: false });
ok((await sam("GET", "/config")).body.private === false, "the maker switches to everyone");
await admin("PATCH", `/requests/${old.id}`, { status: "planned" });

// Every way in that isn't Maya or the team.
for (const [who, p] of [["Tom", tom], ["a newcomer", sam]]) {
  const seen = [];
  for (const path of ["/config", "/requests?status=all", "/requests?status=all&sort=new", "/requests?status=shipped", `/requests/${old.id}`, `/requests/${secret.id}`, "/me/requests", "/requests/similar?q=refund%20order%204417", "/requests/similar?q=SECRET%20card%20charged%20twice"]) {
    const r = await p("GET", path);
    if (JSON.stringify(r.body).includes("SECRET") || JSON.stringify(r.body).includes("4417")) seen.push(path);
  }
  ok(seen.length === 0, `${who} can't read any of it, anywhere in the app`, seen.join(", "));
}
const toTom = (await tom("GET", `/requests/${old.id}`)).body;
ok(toTom.request.title === "Calendar view" && toTom.comments.length === 1 && toTom.comments[0].body === "Said to everyone", "the older request is everyone's again, with only what was said to everyone", JSON.stringify(toTom.comments));
ok(toTom.request.comments === 1 && (await tom("GET", "/requests?status=all")).body.requests.find((r) => r.id === old.id)?.comments === 1, "and the number of comments matches", String(toTom.request.comments));
ok((await sam("POST", `/requests/${secret.id}/vote`)).status === 404 && (await sam("POST", `/requests/${secret.id}/comments`, { body: "hi" })).status === 404, "nobody can vote on hers or write in it");
const pages = [];
for (const path of [`/${slug}`, `/${slug}/requests`, `/${slug}/requests?status=open`, `/${slug}/requests?status=shipped`, `/${slug}/requests?status=planned`, `/${slug}/shipped/${secret.number}`, `/${slug}/shipped/${old.number}`])
  if (/SECRET|4417/.test(await (await fetch(`${API}/v1/public/apps${path}`)).text())) pages.push(path);
ok(pages.length === 0, "nor on the public board or a share page", pages.join(", "));
ok((await admin("PATCH", `/requests/${secret.id}`, { private: false })).body.error === "cant_make_public", "not even the maker can make it public");
// Shipping it later doesn't publish it either.
await admin("PATCH", `/requests/${secret.id}`, { status: "shipped", shipNote: "SECRET refunded" });
ok(!JSON.stringify((await sam("GET", "/config")).body).includes("SECRET") && !JSON.stringify((await sam("GET", "/requests?status=shipped")).body).includes("SECRET"), "shipping it tells Maya and nobody else");
ok((await fetch(`${API}/v1/public/apps/${slug}/shipped/${secret.number}`)).status === 404, "and it gets no share page");

const mine = (await maya("GET", `/requests/${old.id}`)).body;
ok(mine.comments.length === 4 && mine.request.comments === 4, "Maya still has all of it", JSON.stringify(mine.comments?.map((c) => c.body)));
ok((await admin("GET", `/requests/${old.id}`)).body.comments.length === 4, "and so does the team");
await maya("POST", `/requests/${old.id}/comments`, { body: "Said to everyone again" });
ok((await tom("GET", `/requests/${old.id}`)).body.comments.at(-1).body === "Said to everyone again", "what she writes from now on is for everyone, like the rest");

console.log(failures ? `\n${failures} readers check(s) failed` : "\nAll readers checks passed");
process.exit(failures ? 1 : 0);
