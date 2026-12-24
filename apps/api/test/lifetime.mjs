// Lifetime licences end to end, against its own `wrangler dev --local` (port 18777) with Stripe stood in
// by test/mock.mjs. Run by test/lifetime.sh: checkout, the signed webhook, limits, the cap on
// stepping down, ending a covered subscription, and refunds.
import "./fresh.mjs";
import { createHmac } from "node:crypto";

const API = "http://localhost:18777";
const MOCK = "http://127.0.0.1:19712";
const HOOK_SECRET = "whsec_lifetime_test";
let failures = 0;
const ok = (cond, label, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  lifetime: ${label}${!cond && extra ? "  -> " + extra : ""}`);
  if (!cond) failures++;
};
const j = async (res) => ({ status: res.status, body: await res.json().catch(() => ({})) });

// Sign in with the reviewer password login (the only form login), which makes the account.
const login = await fetch(`${API}/v1/auth/password`, {
  method: "POST",
  redirect: "manual",
  headers: { "content-type": "application/x-www-form-urlencoded", cookie: "ya_ref=badge-acme" },
  body: new URLSearchParams({ email: process.env.LOGIN_EMAIL, password: process.env.LOGIN_PASSWORD, next: "/" }),
});
const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0];
ok(cookie.startsWith("ya_session="), "signed in", String(login.status));
const dash = (method, path, body) =>
  fetch(`${API}/v1/dash${path}`, {
    method,
    headers: { cookie, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  }).then(j);

let me = await dash("GET", "/me");
ok(me.body.account?.heardFrom === null && typeof me.body.account?.createdAt === "number", "a new account hasn't said where it heard about us", JSON.stringify(me.body.account));
let heard = await dash("PATCH", "/me", { heardFrom: "Hacker News" });
me = await dash("GET", "/me");
ok(heard.status === 200 && me.body.account?.heardFrom === "Hacker News", "how they heard is saved", JSON.stringify(me.body.account));
let wid = me.body.workspaces?.[0]?.id;
if (!wid) wid = (await dash("POST", "/workspaces", { name: "Lifetime test" })).body.workspace?.id;
ok(Boolean(wid), "has a workspace", JSON.stringify(me.body));
const ws = () => dash("GET", `/workspaces/${wid}`).then((r) => r.body);
const calls = () => fetch(`${MOCK}/_calls`).then((r) => r.json());
const reset = () => fetch(`${MOCK}/_reset`, { method: "POST" });

async function hook(type, object) {
  const raw = JSON.stringify({ type, livemode: false, data: { object } });
  const t = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", HOOK_SECRET).update(`${t}.${raw}`).digest("hex");
  return fetch(`${API}/v1/hooks/stripe`, { method: "POST", headers: { "stripe-signature": `t=${t},v1=${sig}`, "content-type": "application/json" }, body: raw }).then(j);
}
const session = (plan, extra = {}) => ({
  id: `cs_${plan}_${Date.now()}`,
  object: "checkout.session",
  mode: "payment",
  client_reference_id: wid,
  customer: "cus_life",
  payment_status: "paid",
  payment_intent: `pi_${plan}`,
  amount_total: plan === "pro" ? 19900 : 9900,
  metadata: { workspace_id: wid, lifetime_plan: plan },
  ...extra,
});

// ---------------------------------------------------------------- before buying
let w = await ws();
let r;
ok(w.workspace?.live === false && w.lifetimeLeft === 150, "starts in test mode with 150 licences left", JSON.stringify({ live: w.workspace?.live, left: w.lifetimeLeft }));

// ---------------------------------------------------------------- the free plan
// The first app is live for everyone; a second one needs a plan; paid extras stay paid.
const pubGet = (key, origin) => fetch(`${API}/v1/config`, { headers: { "x-youasked-key": key, origin } }).then(j);
const first = await dash("POST", `/workspaces/${wid}/apps`, { name: "Free app" });
ok(first.status === 201 && first.body.app?.live === true, "free plan: the first app is live", JSON.stringify(first));
r = await pubGet(first.body.app.publicKey, "https://free-app.example");
ok(r.status === 200, "free plan: the first app answers a real domain", JSON.stringify(r));
r = await dash("POST", `/workspaces/${wid}/apps`, { name: "Second app" });
ok(r.status === 402 && r.body.error === "app_limit_reached_free_plan", "free plan: a second app needs a plan", JSON.stringify(r));
const adminPatch = (body) =>
  fetch(`${API}/v1/admin/app`, { method: "PATCH", headers: { authorization: `Bearer ${first.body.app.secretKey}`, "content-type": "application/json" }, body: JSON.stringify(body) }).then(j);
r = await adminPatch({ watermark: false });
ok(r.status === 402, "free plan: the YouAsked line stays", JSON.stringify(r));
r = await adminPatch({ emailInbox: true });
ok(r.status === 402, "free plan: no email inbox", JSON.stringify(r));
w = await ws();
ok(w.workspace.live === false && w.apps?.[0]?.live === true && w.limits?.apps === 1, "free plan: workspace unpaid, app live, 1 app allowed", JSON.stringify({ ws: w.workspace?.live, apps: w.apps, limits: w.limits }));

r = await dash("POST", `/workspaces/${wid}/checkout`, { plan: "studio", interval: "lifetime" });
ok(r.status === 400 && r.body.error === "lifetime_not_offered", "no Studio lifetime", JSON.stringify(r));

await reset();
r = await dash("POST", `/workspaces/${wid}/checkout`, { plan: "pro", interval: "lifetime" });
ok(r.status === 200 && r.body.url?.startsWith("https://checkout.stripe.test/"), "Pro lifetime checkout opens", JSON.stringify(r));
const made = (await calls()).find((c) => c.kind === "stripe" && c.route === "/checkout/sessions");
ok(made?.form.mode === "payment" && made.form["line_items[0][price]"] === "price_youasked_pro_lifetime", "one-time payment for the lifetime price", JSON.stringify(made?.form));
ok(made?.form["metadata[lifetime_plan]"] === "pro" && made.form["payment_intent_data[metadata][workspace_id]"] === wid, "the payment carries the workspace and plan");

// ---------------------------------------------------------------- the webhook
const attempt = made.form["metadata[checkout_attempt]"];
ok(Boolean(attempt), "checkout has a reservation");
const booked = session("pro");
booked.metadata.checkout_attempt = attempt;
r = await hook("checkout.session.completed", { ...booked, payment_status: "unpaid" });
w = await ws();
ok(r.status === 200 && w.workspace.live === false, "an unpaid (pending bank) session changes nothing");

r = await hook("checkout.session.async_payment_succeeded", booked);
w = await ws();
ok(w.workspace.live === true && w.workspace.plan === "pro" && w.workspace.lifetimePlan === "pro", "paid: Pro lifetime is live", JSON.stringify(w.workspace));
r = await dash("POST", `/workspaces/${wid}/apps`, { name: "Second app" });
ok(r.status === 201 && r.body.app?.live === true, "paid: a second app is live straight away", JSON.stringify(r));
r = await adminPatch({ watermark: false });
ok(r.status === 200, "paid: the YouAsked line can come off", JSON.stringify(r));
ok(w.workspace.interval === null && w.workspace.currentPeriodEnd === null, "no interval or renewal date on a licence");
ok(w.limits.apps === 10 && w.limits.members === 5 && w.limits.removeBranding === true, "Pro limits apply", JSON.stringify(w.limits));
ok(w.limits.listeningApps === 0, "Heard elsewhere is not part of a licence");
ok(w.lifetimeLeft === 149, "one licence fewer for sale", String(w.lifetimeLeft));

r = await hook("checkout.session.completed", session("pro"));
ok((await ws()).lifetimeLeft === 149, "the same payment twice is applied once");

r = await hook("checkout.session.completed", session("solo", { payment_intent: "pi_stray_solo" }));
w = await ws();
ok(w.workspace.lifetimePlan === "pro" && w.lifetimeLeft === 149, "a second payment never changes the licence there");

me = await dash("GET", "/me");
ok(me.body.workspaces.find((x) => x.id === wid)?.plan === "pro" && me.body.workspaces.find((x) => x.id === wid)?.live === true, "workspace list shows Pro, live");

// ---------------------------------------------------------------- buying again
r = await dash("POST", `/workspaces/${wid}/checkout`, { plan: "pro", interval: "lifetime" });
ok(r.status === 409 && r.body.error === "already_lifetime", "can't buy Pro lifetime twice", JSON.stringify(r));
r = await dash("POST", `/workspaces/${wid}/checkout`, { plan: "solo", interval: "lifetime" });
ok(r.status === 409 && r.body.error === "already_lifetime", "can't buy Solo lifetime on top of Pro", JSON.stringify(r));
r = await dash("POST", `/workspaces/${wid}/checkout`, { plan: "solo", interval: "month" });
ok(r.status === 409 && r.body.error === "already_lifetime", "no Solo subscription on top of a licence", JSON.stringify(r));
r = await dash("POST", `/workspaces/${wid}/checkout`, { plan: "studio", interval: "month" });
ok(r.status === 200, "Studio subscription is still a step up", JSON.stringify(r));

// ---------------------------------------------------------------- refunds
await hook("charge.refunded", { object: "charge", payment_intent: "pi_stray_solo", amount: 9900, amount_refunded: 9900, refunded: true });
ok((await ws()).workspace.lifetimePlan === "pro", "refunding some other payment leaves the licence");
await hook("charge.refunded", { object: "charge", payment_intent: "pi_pro", amount: 19900, amount_refunded: 5000, refunded: false });
ok((await ws()).workspace.lifetimePlan === "pro", "a partial refund leaves the licence");
await hook("charge.refunded", { object: "charge", payment_intent: "pi_pro", amount: 19900, amount_refunded: 19900, refunded: true });
w = await ws();
ok(w.workspace.lifetimePlan === null && w.workspace.live === false && w.lifetimeLeft === 150, "a full refund switches it off and frees the licence", JSON.stringify(w.workspace));

// ---------------------------------------------------------------- a subscriber buys lifetime
await fetch(`${MOCK}/_sub`, { method: "POST", body: JSON.stringify({ workspace_id: wid }) });
await hook("customer.subscription.updated", { id: "sub_solo", object: "subscription", customer: "cus_sub", status: "active", metadata: { workspace_id: wid } });
w = await ws();
ok(w.workspace.live && w.workspace.subscriptionPlan === "solo" && w.workspace.interval === "month", "Solo monthly subscription is live", JSON.stringify(w.workspace));
ok(w.limits.listeningApps === 0 && w.limits.apps === 3 && w.limits.removeBranding === true, "Solo subscription limits");

await reset();
r = await hook("checkout.session.completed", session("pro", { payment_intent: "pi_pro_2" }));
w = await ws();
ok(w.workspace.plan === "pro" && w.limits.apps === 10, "the licence outranks the cheaper subscription", JSON.stringify(w.workspace));
ok(w.limits.listeningApps === 0, "Heard elsewhere follows the subscription (Solo has none)");
const cancel = (await calls()).find((c) => c.kind === "stripe" && c.method === "POST" && c.route === "/subscriptions/sub_solo");
ok(cancel?.form.cancel_at_period_end === "true", "the covered subscription is set to end at the period end", JSON.stringify(cancel));

// ---------------------------------------------------------------- Solo holders upgrade by email
await hook("charge.refunded", { object: "charge", payment_intent: "pi_pro_2", amount: 19900, amount_refunded: 19900, refunded: true });
await hook("checkout.session.completed", session("solo", { payment_intent: "pi_solo" }));
w = await ws();
ok(w.workspace.lifetimePlan === "solo", "Solo lifetime", JSON.stringify(w.workspace));
r = await dash("POST", `/workspaces/${wid}/checkout`, { plan: "pro", interval: "lifetime" });
ok(r.status === 409 && r.body.error === "lifetime_upgrade_by_email", "Solo to Pro goes by email, for the difference", JSON.stringify(r));

// ---------------------------------------------------------------- signature
const bad = await fetch(`${API}/v1/hooks/stripe`, { method: "POST", headers: { "stripe-signature": "t=1,v1=00" }, body: JSON.stringify({ type: "checkout.session.completed", data: { object: session("pro") } }) });
ok(bad.status === 400, "unsigned events are refused");

console.log(failures ? `\n${failures} lifetime check(s) failed` : "\nlifetime: all passed");
process.exit(failures ? 1 : 0);
