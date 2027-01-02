// More than 100 of everything, against `wrangler dev --local` (port 18733). Run by test/run.sh.
// D1 allows 100 values in one query, so a list of ids has to go in as one value.
const API = "http://localhost:18733";
let failures = 0;
const ok = (cond, label, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  many: ${label}${!cond && extra ? "  -> " + extra : ""}`);
  if (!cond) failures++;
};
const j = async (res) => ({ status: res.status, body: await res.json().catch(() => ({})) });
const tiny = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));

const app = (await fetch(`${API}/v1/apps`, { method: "POST", headers: { authorization: "Bearer test-admin", "content-type": "application/json" }, body: JSON.stringify({ name: "Busy" }) }).then(j)).body;
const auth = { authorization: `Bearer ${app.secretKey}` };
const admin = (method, path, body) =>
  fetch(`${API}/v1/admin${path}`, { method, headers: { ...auth, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }).then(j);
const device = `maya-many-${Date.now()}`;
const widget = { "x-youasked-key": app.publicKey, "x-youasked-anon": device, origin: "http://localhost:3000" };
const person = (method, path, body) =>
  fetch(`${API}/v1${path}`, { method, headers: { ...widget, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }).then(j);

// One request with a picture, then 130 more from a file.
const shot = (await fetch(`${API}/v1/uploads`, { method: "POST", headers: { ...widget, "content-type": "image/png" }, body: tiny }).then(j)).body;
const first = (await person("POST", "/requests", { title: "The chart is cut off", body: "See the picture", attachments: [shot.id] })).body.request;
const form = new FormData();
form.set("source", "csv");
form.set("file", new File(["title,votes\n" + Array.from({ length: 130 }, (_, i) => `Idea number ${i + 1},${i}`).join("\n")], "ideas.csv", { type: "text/csv" }));
const brought = await fetch(`${API}/v1/admin/import`, { method: "POST", headers: auth, body: form }).then(j);
ok(brought.status === 200 && brought.body.imported === 130, "130 requests can be brought in from a file", `${brought.status} ${JSON.stringify(brought.body)}`);

for (const q of ["", "?status=all", "?status=open"]) {
  const list = await admin("GET", `/requests${q}`);
  ok(list.status === 200 && list.body.requests?.length === 131, `the team's list opens with 131 requests (${q || "as it comes"})`, `${list.status} ${list.body.requests?.length}`);
  const pics = (list.body.requests ?? []).filter((r) => r.attachments.length);
  ok(pics.length === 1 && pics[0].id === first.id, "and the picture is on the right one", JSON.stringify(pics.map((p) => p.title)));
}
ok((await person("GET", "/requests?status=all")).status === 200, "the list in the app opens too");

// One conversation with 120 replies, the last with a picture.
let bad = 0;
for (let i = 0; i < 119; i++) if ((await admin("POST", `/requests/${first.id}/comments`, { body: `Reply ${i + 1}` })).status !== 200) bad++;
const up = (await fetch(`${API}/v1/admin/uploads`, { method: "POST", headers: { ...auth, "content-type": "image/png" }, body: tiny }).then(j)).body;
if ((await admin("POST", `/requests/${first.id}/comments`, { body: "Like this", attachments: [up.id] })).status !== 200) bad++;
ok(bad === 0, "120 replies can be sent", `${bad} refused`);
for (const [who, get] of [["the team", admin], ["the person", person]]) {
  const t = await get("GET", `/requests/${first.id}`);
  const said = t.body.comments ?? [];
  ok(t.status === 200 && said.length === 120, `${who} can open a conversation with 120 replies`, `${t.status} ${said.length}`);
  ok(said.filter((c) => c.attachments?.length).length === 1 && said.at(-1)?.attachments?.length === 1, "and the picture is on the last one");
}

console.log(failures ? `\n${failures} many check(s) failed` : "\nAll many checks passed");
process.exit(failures ? 1 : 0);
