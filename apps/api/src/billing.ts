// Stripe billing through plain fetch (the SDK isn't needed on Workers). Prices are found by their
// lookup_key (see plans.ts and scripts/stripe-setup.mjs), never by hard-coded IDs.
import { alert } from "./alert";
import { count } from "./counts";
import { Hono } from "hono";
import { dashboardBase, fail, type AuthVars } from "./auth";
import { FOUNDING_SLOTS, LIFETIME_SLOTS, PLANS, isLifetimePlan, lifetimeLookupKey, lookupKey, subscriptionLive, type Interval, type LifetimePlan, type Plan, type WorkspaceRow } from "./plans";
import type { Env } from "./types";

const STRIPE_DEFAULT = "https://api.stripe.com/v1";

/** Stripe wants form encoding with brackets for nesting: a[b][0]=c. */
export function encodeForm(value: Record<string, unknown>, prefix = "", out: string[] = []): string {
  for (const [key, v] of Object.entries(value)) {
    if (v === undefined || v === null) continue;
    const name = prefix ? `${prefix}[${key}]` : key;
    if (Array.isArray(v)) v.forEach((item, i) => (typeof item === "object" ? encodeForm(item as Record<string, unknown>, `${name}[${i}]`, out) : out.push(`${encodeURIComponent(`${name}[${i}]`)}=${encodeURIComponent(String(item))}`)));
    else if (typeof v === "object") encodeForm(v as Record<string, unknown>, name, out);
    else out.push(`${encodeURIComponent(name)}=${encodeURIComponent(String(v))}`);
  }
  return out.join("&");
}

async function stripe<T>(env: Env, method: "GET" | "POST", path: string, form?: Record<string, unknown>, key?: string): Promise<T> {
  if (!env.STRIPE_SECRET_KEY) fail(503, "billing_unavailable");
  const query = method === "GET" && form ? `?${encodeForm(form)}` : "";
  const res = await fetch(`${env.STRIPE_API ?? STRIPE_DEFAULT}${path}${query}`, {
    method,
    headers: {
      ...(key ? { "Idempotency-Key": key } : {}),
      authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      ...(method === "POST" ? { "content-type": "application/x-www-form-urlencoded" } : {}),
    },
    body: method === "POST" && form ? encodeForm(form) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) {
    console.error(`[stripe] ${method} ${path} -> ${res.status} ${data.error?.message ?? ""}`);
    fail(502, "stripe_error");
  }
  return data;
}

// ---------------------------------------------------------------- dashboard routes

type Ctx = { Bindings: Env; Variables: AuthVars };
export const billing = new Hono<Ctx>();

async function ownerWorkspace(c: import("hono").Context<Ctx>) {
  const wid = c.req.param("wid") ?? "";
  const row = await c.env.DB.prepare(
    "SELECT w.*, m.role AS role FROM workspaces w JOIN members m ON m.workspace_id = w.id WHERE w.id = ? AND m.account_id = ?",
  )
    .bind(wid, c.get("account").id)
    .first<WorkspaceRow & { role: string }>();
  if (!row) fail(404, "not_found");
  if (row.role !== "owner" && row.role !== "admin") fail(403, "forbidden");
  return row;
}

billing.post("/workspaces/:wid/checkout", async (c) => {
  if (!c.env.STRIPE_SECRET_KEY) fail(503, "billing_unavailable");
  const ws = await ownerWorkspace(c);
  const body = await c.req.json<{ plan?: string; interval?: string }>().catch(() => ({}) as { plan?: string; interval?: string });
  if (!body.plan || !(Object.hasOwn(PLANS, body.plan))) fail(400, "bad_plan");
  if (body.interval === "lifetime") return lifetimeCheckout(c, ws, body.plan);
  if (body.interval !== "month" && body.interval !== "year") fail(400, "bad_interval");
  const plan = body.plan as Plan;
  const interval: Interval = body.interval;
  // Changing plans while subscribed happens in the billing portal.
  if (subscriptionLive(ws) && ws.stripe_subscription_id) fail(409, "already_subscribed");
  // A lifetime licence already covers its own plan and the ones below it; only Studio is a step up.
  if (isLifetimePlan(ws.lifetime_plan) && plan !== "studio") fail(409, "already_lifetime");

  const resumed = await pendingUrl(c.env, ws, plan, interval);
  if (resumed) return c.json({ url: resumed });
  const founding = await foundingAvailable(c.env.DB, ws);
  let price = await priceByLookup(c.env, lookupKey(plan, interval, founding));
  if (!price && founding) {
    // Founding prices not created in Stripe yet: fall back to the regular price rather than failing.
    price = await priceByLookup(c.env, lookupKey(plan, interval, false));
  }
  if (!price) fail(503, "prices_not_set_up");

  const customer = await customerFor(c, ws);
  const back = `${dashboardBase(c.env)}/billing?workspace=${encodeURIComponent(ws.id)}`;
  const url = await checkoutUrl(c.env, ws, plan, interval, {
    mode: "subscription",
    customer,
    client_reference_id: ws.id,
    line_items: [{ price: price.id, quantity: 1 }],
    allow_promotion_codes: true,
    success_url: `${back}&checkout=success`,
    cancel_url: `${back}&checkout=canceled`,
    subscription_data: { metadata: { workspace_id: ws.id, founding: price.founding ? "1" : "0" } },
  });
  started(c, ws, plan, interval);
  return c.json({ url });
});

/** A daily total of checkouts opened. A page reopened on the same checkout doesn't count twice. */
function started(c: import("hono").Context<Ctx>, ws: WorkspaceRow, plan: Plan, interval: string) {
  if (!ws.ours) c.executionCtx.waitUntil(count(c.env, "checkout", `${plan}-${interval}`));
}

async function customerFor(c: import("hono").Context<Ctx>, ws: WorkspaceRow): Promise<string> {
  if (ws.stripe_customer_id) return ws.stripe_customer_id;
  const made = await stripe<{ id: string }>(c.env, "POST", "/customers", {
    email: c.get("account").email,
    name: ws.name,
    metadata: { workspace_id: ws.id },
  }, "youasked-customer-" + ws.id);
  const saved = await c.env.DB.prepare(
    "UPDATE workspaces SET stripe_customer_id = COALESCE(stripe_customer_id, ?) WHERE id = ? RETURNING stripe_customer_id",
  ).bind(made.id, ws.id).first<{ stripe_customer_id: string }>();
  if (!saved?.stripe_customer_id) fail(409, "checkout_changed");
  return saved.stripe_customer_id;
}

/** A one-time Checkout payment for a lifetime licence. The webhook turns it on once Stripe says it's paid. */
async function lifetimeCheckout(c: import("hono").Context<Ctx>, ws: WorkspaceRow, plan: string) {
  if (!isLifetimePlan(plan)) fail(400, "lifetime_not_offered");
  if (ws.lifetime_plan === plan || ws.lifetime_plan === "pro") fail(409, "already_lifetime");
  // Solo to Pro is done by hand for the difference, so nobody pays the full Pro price twice.
  if (ws.lifetime_plan) fail(409, "lifetime_upgrade_by_email");
  if ((await lifetimeLeft(c.env.DB)) <= 0) fail(409, "lifetime_sold_out");
  const resumed = await pendingUrl(c.env, ws, plan, "lifetime");
  if (resumed) return c.json({ url: resumed });
  const price = await priceByLookup(c.env, lifetimeLookupKey(plan));
  if (!price) fail(503, "prices_not_set_up");
  const customer = await customerFor(c, ws);
  const back = `${dashboardBase(c.env)}/billing?workspace=${encodeURIComponent(ws.id)}`;
  const metadata = { workspace_id: ws.id, lifetime_plan: plan };
  const url = await checkoutUrl(c.env, ws, plan, "lifetime", {
    mode: "payment",
    customer,
    client_reference_id: ws.id,
    line_items: [{ price: price.id, quantity: 1 }],
    allow_promotion_codes: true,
    invoice_creation: { enabled: true },
    success_url: `${back}&checkout=success`,
    cancel_url: `${back}&checkout=canceled`,
    metadata,
    payment_intent_data: { metadata },
  });
  started(c, ws, plan, "lifetime");
  return c.json({ url });
}

type CheckoutInterval = Interval | "lifetime";
type Pending = { attempt: string; plan: Plan; interval: CheckoutInterval; form: string; expires_at: number; session_id: string | null };
type Checkout = { id: string; url: string; status: "open" | "expired" | "complete"; subscription?: string; metadata?: { checkout_attempt?: string } };

async function pendingUrl(env: Env, ws: WorkspaceRow, plan: Plan, interval: CheckoutInterval) {
  const row = await env.DB.prepare("SELECT * FROM pending_checkouts WHERE workspace_id = ?").bind(ws.id).first<Pending>();
  if (row) return resumeCheckout(env, ws, plan, interval, row);
}

/** Our name, icon and colours at the top of Stripe's page, so it's clear who is being paid. */
const BRANDING = {
  display_name: "YouAsked",
  icon: { type: "url", url: "https://youasked.dev/brand/connector-icon-512.png" },
  button_color: "#2b4bee",
  border_style: "rounded",
  font_family: "inter",
};

/** Store the exact parameters before contacting Stripe. Both checkout modes compete for one row. */
async function checkoutUrl(env: Env, ws: WorkspaceRow, plan: Plan, interval: CheckoutInterval,
  form: Record<string, unknown> & { metadata?: Record<string, string> }): Promise<string> {
  const db = env.DB;
  const expires = Math.floor(Date.now() / 1000) + 2 * 3600;
  const attempt = crypto.randomUUID();
  const request = { ...form, branding_settings: BRANDING, metadata: { ...form.metadata, checkout_attempt: attempt }, expires_at: expires };
  // Recheck eligibility at insert time. A webhook may have changed either entitlement during price lookup.
  await db.prepare(`INSERT INTO pending_checkouts(workspace_id,attempt,plan,interval,form,expires_at)
    SELECT id, ?, ?, ?, ?, ? FROM workspaces WHERE id = ?
    AND stripe_subscription_id IS ? AND subscription_status IS ? AND plan IS ? AND lifetime_plan IS ?
    ON CONFLICT(workspace_id) DO NOTHING`)
    .bind(attempt, plan, interval, JSON.stringify(request), expires, ws.id,
      ws.stripe_subscription_id, ws.subscription_status, ws.plan, ws.lifetime_plan ?? null).run();
  const row = await db.prepare("SELECT * FROM pending_checkouts WHERE workspace_id = ?").bind(ws.id).first<Pending>();
  // A competing first click on a different plan won. Don't expire its URL on the losing request.
  if (!row || row.plan !== plan || row.interval !== interval) fail(409, "checkout_changed");
  const url = await resumeCheckout(env, ws, plan, interval, row);
  if (!url) fail(409, "checkout_changed");
  return url;
}

async function resumeCheckout(env: Env, ws: WorkspaceRow, plan: Plan, interval: CheckoutInterval, row: Pending) {
  const db = env.DB;
  const wid = ws.id;
  let session: Checkout | undefined;
  if (row.session_id) {
    session = await stripe<Checkout>(env, "GET", "/checkout/sessions/" + row.session_id);
  } else if (row.expires_at - Date.now() / 1000 > 35 * 60) {
    session = await stripe<Checkout>(env, "POST", "/checkout/sessions", JSON.parse(row.form), row.attempt);
    const saved = await db.prepare("UPDATE pending_checkouts SET session_id = ? WHERE workspace_id = ? AND attempt = ?")
      .bind(session.id, wid, row.attempt).run();
    if (!saved.meta.changes) fail(409, "checkout_changed");
    // Idempotent creates replay the original snapshot, even after the customer finishes paying.
    session = await stripe<Checkout>(env, "GET", "/checkout/sessions/" + session.id);
  } else {
    // Too close to expiry to replay the create. Recover an ambiguous response using Stripe's durable history.
    session = await recoverSession(env, row);
    // A request whose response was lost could still appear at the provider.
    if (!session && Date.now() / 1000 < row.expires_at) fail(503, "checkout_pending");
  }

  if (session?.status === "complete") {
    if (!session.subscription) fail(409, "checkout_pending");
    const sub = await stripe<StripeSub>(env, "GET", "/subscriptions/" + session.subscription);
    // The existing lifetime flow allows a subscriber to buy a licence once the subscription has synced.
    const synced = interval === "lifetime" && ws.stripe_subscription_id === session.subscription && subscriptionLive(ws);
    if (!synced && sub.status !== "canceled" && sub.status !== "incomplete_expired") fail(409, "already_subscribed");
  } else if (session?.status === "open") {
    if (row.plan === plan && row.interval === interval) {
      if (!session.url) fail(502, "checkout_pending");
      return session.url;
    }
    session = await stripe<Checkout>(env, "POST", "/checkout/sessions/" + session.id + "/expire");
    if (session.status !== "expired") fail(409, "checkout_pending");
  } else if (session && session.status !== "expired") fail(502, "checkout_pending");

  await db.prepare("DELETE FROM pending_checkouts WHERE workspace_id = ? AND attempt = ?").bind(wid, row.attempt).run();
  // A concurrent plan change or webhook may have won. Reserve again against the current workspace state.
  return undefined;
}

async function recoverSession(env: Env, row: Pending): Promise<Checkout | undefined> {
  let cursor: string | undefined;
  const { customer, metadata } = JSON.parse(row.form) as { customer: string; metadata: { checkout_attempt: string } };
  do {
    const page = await stripe<{ data: Checkout[]; has_more: boolean }>(env, "GET", "/checkout/sessions", {
      customer, created: { gte: row.expires_at - 2 * 3600, lte: row.expires_at }, limit: 100, starting_after: cursor,
    });
    const hit = page.data.find(session => session.metadata?.checkout_attempt === metadata.checkout_attempt);
    if (hit) return hit;
    cursor = page.has_more ? page.data.at(-1)?.id : undefined;
    if (page.has_more && !cursor) fail(502, "invalid_stripe_page");
  } while (cursor);
}

/** Lifetime licences still for sale. */
export async function lifetimeLeft(db: D1Database): Promise<number> {
  const n = await db.prepare("SELECT COUNT(*) AS n FROM workspaces WHERE lifetime_plan IS NOT NULL").first<{ n: number }>();
  return Math.max(0, LIFETIME_SLOTS - (n?.n ?? 0));
}

billing.post("/workspaces/:wid/portal", async (c) => {
  if (!c.env.STRIPE_SECRET_KEY) fail(503, "billing_unavailable");
  const ws = await ownerWorkspace(c);
  if (!ws.stripe_customer_id) fail(409, "no_billing_yet");
  const session = await stripe<{ url: string }>(c.env, "POST", "/billing_portal/sessions", {
    customer: ws.stripe_customer_id,
    return_url: `${dashboardBase(c.env)}/billing?workspace=${encodeURIComponent(ws.id)}`,
  });
  return c.json({ url: session.url });
});

/** Founding if this workspace already is, or while founding slots remain. */
export async function foundingAvailable(db: D1Database, ws: Pick<WorkspaceRow, "founding">): Promise<boolean> {
  if (ws.founding) return true;
  return (await foundingLeft(db)) > 0;
}

export async function foundingLeft(db: D1Database): Promise<number> {
  const n = await db.prepare("SELECT COUNT(*) AS n FROM workspaces WHERE founding = 1").first<{ n: number }>();
  return Math.max(0, FOUNDING_SLOTS - (n?.n ?? 0));
}

async function priceByLookup(env: Env, key: string): Promise<{ id: string; founding: boolean } | null> {
  const list = await stripe<{ data: { id: string; lookup_key: string }[] }>(env, "GET", "/prices", { lookup_keys: [key], active: true });
  const hit = list.data[0];
  return hit ? { id: hit.id, founding: hit.lookup_key.endsWith("_founding") } : null;
}

// ---------------------------------------------------------------- webhook

export const stripeHook = new Hono<{ Bindings: Env }>();

/** Stripe-Signature: t=timestamp,v1=hex(HMAC-SHA256(secret, `${t}.${body}`)). Five minutes of slack. */
export async function verifyStripeSignature(secret: string, header: string | undefined, body: string, nowSeconds = Math.floor(Date.now() / 1000)): Promise<boolean> {
  if (!header) return false;
  const parts = header.split(",").map((p) => p.trim().split("="));
  const t = parts.find(([k]) => k === "t")?.[1];
  const signatures = parts.filter(([k]) => k === "v1").map(([, v]) => v);
  if (!t || !signatures.length || Math.abs(nowSeconds - Number(t)) > 300) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${body}`)));
  return signatures.some((sig) => {
    if (!/^[0-9a-f]{64}$/.test(sig)) return false;
    const given = Uint8Array.from(sig.match(/../g)!, (h) => parseInt(h, 16));
    return crypto.subtle.timingSafeEqual(expected, given);
  });
}

type StripeSub = {
  id: string;
  customer: string;
  status: string;
  metadata?: Record<string, string>;
  current_period_end?: number;
  items?: { data: { current_period_end?: number; price?: { lookup_key?: string | null; recurring?: { interval?: string } } }[] };
};

const KEY_RE = /^youasked_(solo|pro|studio)_(month|year)(_founding)?$/;

/** Copies a subscription's state onto its workspace. Safe to run twice, and in any order. */
async function applySubscription(env: Env, sub: StripeSub): Promise<void> {
  const db = env.DB;
  const ws =
    (sub.metadata?.workspace_id
      ? await db.prepare("SELECT * FROM workspaces WHERE id = ?").bind(sub.metadata.workspace_id).first<WorkspaceRow>()
      : null) ??
    (await db.prepare("SELECT * FROM workspaces WHERE stripe_customer_id = ?").bind(sub.customer).first<WorkspaceRow>());
  if (!ws) {
    console.warn(`[stripe] subscription ${sub.id} matches no workspace`);
    return;
  }

  const item = sub.items?.data[0];
  const match = KEY_RE.exec(item?.price?.lookup_key ?? "");
  const plan = match?.[1] ?? ws.plan;
  const interval = match?.[2] ?? (item?.price?.recurring?.interval === "year" ? "year" : item?.price?.recurring?.interval === "month" ? "month" : ws.billing_interval);
  const foundingNow = Boolean(match?.[3]) || sub.metadata?.founding === "1";
  const periodEnd = item?.current_period_end ?? sub.current_period_end;
  const status = sub.status;

  // Check at write time in case the workspace resubscribed while Stripe was responding.
  const update = await db
    .prepare(
      `UPDATE workspaces SET plan = ?, billing_interval = ?, subscription_status = ?, stripe_customer_id = COALESCE(stripe_customer_id, ?),
         stripe_subscription_id = ?, current_period_end = COALESCE(?, current_period_end),
         founding = CASE WHEN founding = 1 OR ? = 1 THEN 1 ELSE 0 END
       WHERE id = ? AND (? <> 'canceled' OR stripe_subscription_id IS NULL OR stripe_subscription_id = ?)`,
    )
    .bind(plan, interval, status, sub.customer, sub.id, periodEnd ? periodEnd * 1000 : null, foundingNow ? 1 : 0, ws.id, status, sub.id)
    .run();
  if (!update.meta.changes) return;

  // Tell the developer about money moving. Compared with what was stored, so the duplicate events
  // Stripe sends (checkout completed, subscription created) only produce one message.
  const paying = (st: string | null | undefined) => st === "active" || st === "trialing";
  const what = `${plan ?? "?"} ${interval === "year" ? "yearly" : "monthly"}${foundingNow ? " (founding)" : ""}`;
  const who = `"${ws.name ?? ws.id}"`;
  const wasPaying = paying(ws.subscription_status) && ws.stripe_subscription_id === sub.id;
  const cancelling = Boolean((sub as { cancel_at_period_end?: boolean }).cancel_at_period_end);
  let note: string | null = null;
  if (paying(status) && !wasPaying) note = `New subscription: ${what} for ${who}.`;
  else if (paying(status) && (ws.plan !== plan || ws.billing_interval !== interval)) note = `${who} changed plan to ${what}.`;
  else if ((status === "past_due" || status === "unpaid") && ws.subscription_status !== status) note = `Payment failed for ${who} (${what}). Stripe will retry.`;
  else if (status === "canceled" && ws.subscription_status !== "canceled") note = `${who} cancelled (${what}).`;
  if (cancelling && status !== "canceled") note = note ?? `${who} will cancel at the end of the period (${what}).`;
  if (note) await alert(env, `sub:${sub.id}:${status}:${plan}:${interval}:${cancelling}`, note, 60_000);
}

type LifetimeSession = {
  id: string;
  client_reference_id?: string | null;
  customer?: string | null;
  payment_status?: string;
  payment_intent?: string | null;
  amount_total?: number | null;
  metadata?: Record<string, string>;
};

const RANK: Record<Plan, number> = { solo: 1, pro: 2, studio: 3 };
const dollars = (cents: number) => `$${Number.isInteger(cents / 100) ? cents / 100 : (cents / 100).toFixed(2)}`;

/** Turns a lifetime licence on once its payment has gone through. Safe to run twice. */
async function applyLifetime(env: Env, session: LifetimeSession): Promise<void> {
  const plan = session.metadata?.lifetime_plan;
  const wid = session.metadata?.workspace_id ?? session.client_reference_id;
  if (!isLifetimePlan(plan) || !wid) return;
  // Bank debits finish later; async_payment_succeeded brings those back here as "paid".
  if (session.payment_status !== "paid" && session.payment_status !== "no_payment_required") return;
  const ws = await env.DB.prepare("SELECT * FROM workspaces WHERE id = ?").bind(wid).first<WorkspaceRow>();
  if (!ws) {
    console.warn(`[stripe] lifetime checkout ${session.id} matches no workspace`);
    return;
  }
  const payment = session.payment_intent ?? session.id;
  if (ws.lifetime_payment === payment) return;
  // A second payment (two checkout tabs, say) never changes the licence already there: flag it for a refund.
  if (ws.lifetime_plan) {
    const amount = session.amount_total != null ? ` of ${dollars(session.amount_total)}` : "";
    await alert(env, `lifetime-extra:${payment}`, `"${ws.name ?? ws.id}" already has a ${ws.lifetime_plan} lifetime licence but paid again${amount} (${payment}). Refund it in Stripe.`, 60_000);
    return;
  }
  const keep: LifetimePlan = plan;
  await env.DB.prepare(
    "UPDATE workspaces SET lifetime_plan = ?, lifetime_payment = ?, lifetime_at = ?, stripe_customer_id = COALESCE(stripe_customer_id, ?) WHERE id = ?",
  )
    .bind(keep, payment, Date.now(), session.customer ?? null, ws.id)
    .run();

  // A subscription the licence now covers would keep charging for nothing, so it ends at the period end.
  let ended = "";
  if (subscriptionLive(ws) && ws.stripe_subscription_id && RANK[ws.plan as Plan] <= RANK[keep] && env.STRIPE_SECRET_KEY) {
    const done = await stripe(env, "POST", `/subscriptions/${ws.stripe_subscription_id}`, { cancel_at_period_end: true }).then(() => true, () => false);
    ended = done ? " Their subscription will end at the period end." : " Their subscription couldn't be set to end: cancel it in Stripe.";
  }
  const amount = session.amount_total != null ? ` (${dollars(session.amount_total)})` : "";
  await alert(env, `lifetime:${payment}`, `New lifetime licence: ${PLANS[keep].name}${amount} for "${ws.name ?? ws.id}".${ended}`, 60_000);
}

type RefundedCharge = { payment_intent?: string | null; amount?: number; amount_refunded?: number; refunded?: boolean };

/** A fully refunded licence payment (the 14-day guarantee) takes the licence away again. */
async function refundLifetime(env: Env, charge: RefundedCharge): Promise<void> {
  if (!charge.payment_intent) return;
  const full = charge.refunded === true || (charge.amount != null && charge.amount_refunded != null && charge.amount_refunded >= charge.amount);
  if (!full) return;
  const ws = await env.DB.prepare("SELECT * FROM workspaces WHERE lifetime_payment = ?").bind(charge.payment_intent).first<WorkspaceRow>();
  if (!ws) return;
  await env.DB.prepare("UPDATE workspaces SET lifetime_plan = NULL, lifetime_payment = NULL, lifetime_at = NULL WHERE id = ?").bind(ws.id).run();
  await alert(env, `lifetime-refund:${charge.payment_intent}`, `Lifetime licence refunded for "${ws.name ?? ws.id}". It's switched off.`, 60_000);
}

stripeHook.post("/stripe", async (c) => {
  if (!c.env.STRIPE_WEBHOOK_SECRET) fail(503, "billing_unavailable");
  const raw = await c.req.text();
  if (!(await verifyStripeSignature(c.env.STRIPE_WEBHOOK_SECRET, c.req.header("stripe-signature"), raw))) {
    c.executionCtx.waitUntil(alert(c.env, "stripe:signature", "A Stripe webhook failed its signature check. If this keeps happening, the webhook secret on the Worker doesn't match Stripe's.", 60 * 60_000));
    fail(400, "bad_signature");
  }

  const event = JSON.parse(raw) as { type: string; livemode?: boolean; data: { object: Record<string, unknown> } };
  const obj = event.data.object;
  // A live API only acts on live events, so a test-mode payment can never turn on a real plan.
  if (c.env.STRIPE_SECRET_KEY?.startsWith("sk_live_") && event.livemode === false) return c.json({ received: true, ignored: "test_event" });

  if ((event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") && obj.mode === "payment") {
    await applyLifetime(c.env, obj as unknown as LifetimeSession);
  } else if (event.type === "charge.refunded") {
    await refundLifetime(c.env, obj as unknown as RefundedCharge);
  } else if (event.type === "checkout.session.completed") {
    const wid = obj.client_reference_id as string | null;
    const customer = obj.customer as string | null;
    if (wid && customer) {
      await c.env.DB.prepare("UPDATE workspaces SET stripe_customer_id = COALESCE(stripe_customer_id, ?) WHERE id = ?").bind(customer, wid).run();
    }
    // The subscription events carry the details; fetching here covers the case where they arrive late.
    if (typeof obj.subscription === "string") {
      const sub = await stripe<StripeSub>(c.env, "GET", `/subscriptions/${obj.subscription}`);
      if (wid) sub.metadata = { ...sub.metadata, workspace_id: wid };
      await applySubscription(c.env, sub);
    }
  } else if (event.type.startsWith("customer.subscription.")) {
    // Events can arrive late or out of order, so read the subscription as it is now rather than
    // trusting the event's copy. A cancelled one still reads back, with status "canceled".
    if (typeof obj.id !== "string") fail(400, "missing_subscription_id");
    const sub = await stripe<StripeSub>(c.env, "GET", `/subscriptions/${obj.id}`);
    await applySubscription(c.env, sub);
  }
  // A completed bank payment can be pending. Only a terminal result releases its own reservation.
  if (obj.mode === "payment" && (event.type === "checkout.session.async_payment_failed" ||
      ((event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") &&
        (obj.payment_status === "paid" || obj.payment_status === "no_payment_required")))) {
    const session = obj as unknown as LifetimeSession;
    if (session.metadata?.checkout_attempt && session.metadata.workspace_id) {
      await c.env.DB.prepare("DELETE FROM pending_checkouts WHERE workspace_id = ? AND attempt = ?")
        .bind(session.metadata.workspace_id, session.metadata.checkout_attempt).run();
    }
  }
  return c.json({ received: true });
});
