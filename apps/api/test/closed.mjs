// The Closed status, against `wrangler dev --local` (port 18733). Run by test/run.sh.
// Closed = handled, nothing to build (answered, a question, spam): off the board and the needs-reply list.
const API = "http://localhost:18733";
let failures = 0;
const ok = (cond, label, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  closed: ${label}${!cond && extra ? "  -> " + extra : ""}`);
  if (!cond) failures++;
};
const j = async (res) => ({ status: res.status, body: await res.json().catch(() => ({})) });

const app = (await fetch(`${API}/v1/apps`, { method: "POST", headers: { authorization: "Bearer test-admin", "content-type": "application/json" }, body: JSON.stringify({ name: "Shut" }) }).then(j)).body;
const admin = (method, path, body) =>
  fetch(`${API}/v1/admin${path}`, { method, headers: { authorization: `Bearer ${app.secretKey}`, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }).then(j);
const person = (device) => (method, path, body) =>
  fetch(`${API}/v1${path}`, {
    method,
    headers: { "x-youasked-key": app.publicKey, "x-youasked-anon": device, origin: "http://localhost:3000", ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  }).then(j);
const maya = person(`maya-closed-${Date.now()}`);
const tom = person(`tom-closed-${Date.now()}`);
const row = async (id) => (await admin("GET", "/requests?status=all")).body.requests.find((x) => x.id === id);

const spam = (await maya("POST", "/requests", { title: "How do I change my email address?", body: "Can not find it in settings" })).body.request;
ok((await row(spam.id))?.needsReply === true, "a new request waits on a reply");

let res = await admin("PATCH", `/requests/${spam.id}`, { status: "closed" });
ok(res.status === 200 && res.body.request.status === "closed", "the team can close a request", JSON.stringify(res.body));
let r = await row(spam.id);
ok(r?.status === "closed" && r.closedAt && r.needsReply === false, "closing takes it off the needs-reply list", JSON.stringify(r));
ok(!(await tom("GET", "/requests?status=all")).body.requests.some((x) => x.id === spam.id), "other people don't see it in the widget");
ok(!(await tom("GET", "/requests?status=closed")).body.requests.some((x) => x.id === spam.id), "not even when asking for closed ones");
ok((await maya("GET", "/requests?status=all")).body.requests.some((x) => x.id === spam.id && x.status === "closed"), "its author still sees it, marked Closed");
ok(!(await tom("GET", "/requests?status=active")).body.requests.some((x) => x.id === spam.id), "it isn't active");

// The person writing again puts it back on the list; closing again takes it off.
await maya("POST", `/requests/${spam.id}/comments`, { body: "Hello? Are you there?" });
r = await row(spam.id);
ok(r?.status === "closed" && !r.closedAt && r.needsReply === true, "the person writing again puts it back on the needs-reply list", JSON.stringify(r));
await admin("PATCH", `/requests/${spam.id}`, { status: "closed" });
ok((await row(spam.id))?.needsReply === false, "picking Closed again takes it off");

// Reopening clears the close.
await admin("PATCH", `/requests/${spam.id}`, { status: "open" });
r = await row(spam.id);
ok(r?.status === "open" && !r.closedAt && r.needsReply === true, "moving back to Open opens it again", JSON.stringify(r));
ok((await tom("GET", "/requests?status=all")).body.requests.some((x) => x.id === spam.id), "and it's back on the board");

// Editing a closed request without changing status doesn't touch its close.
await admin("PATCH", `/requests/${spam.id}`, { status: "closed" });
await admin("PATCH", `/requests/${spam.id}`, { title: "Change email (answered)" });
r = await row(spam.id);
ok(r?.status === "closed" && r.closedAt, "editing the title keeps it closed", JSON.stringify(r));

console.log(failures ? `\n${failures} closed check(s) failed` : "\nAll closed checks passed");
process.exit(failures ? 1 : 0);
