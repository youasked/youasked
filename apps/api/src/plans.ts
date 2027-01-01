// Plans, prices and what each plan allows. Prices are in US dollars; the Stripe price IDs live in
// Stripe under the lookup keys from `lookupKey()` (created by scripts/stripe-setup.mjs).
import type { AppRow, Env } from "./types";

export type Plan = "solo" | "pro" | "studio";
export type Interval = "month" | "year";

export const PLANS: Record<Plan, {
  name: string;
  apps: number;
  members: number;
  /** Apps that can use Heard elsewhere (social listening). */
  listeningApps: number;
  /** Can turn off the "Feedback by YouAsked" line. */
  removeBranding: boolean;
  linear: boolean;
  customDomain: boolean;
}> = {
  solo: { name: "Solo", apps: 3, members: 2, listeningApps: 0, removeBranding: true, linear: false, customDomain: false },
  pro: { name: "Pro", apps: 10, members: 5, listeningApps: 1, removeBranding: true, linear: true, customDomain: true },
  studio: { name: "Studio", apps: Infinity, members: 15, listeningApps: 5, removeBranding: true, linear: true, customDomain: true },
};

export const PRICES: Record<Plan, Record<Interval, number> & { founding: Record<Interval, number> }> = {
  // Yearly is about a third off (four months free), and a round number a month.
  solo: { month: 9, year: 72, founding: { month: 6, year: 48 } },
  pro: { month: 18, year: 144, founding: { month: 12, year: 96 } },
  studio: { month: 39, year: 312, founding: { month: 24, year: 192 } },
};

/**
 * Founding prices are closed to new subscribers (2026-12-14: replaced by lifetime licences). Workspaces
 * that already have one keep it, which is why the prices and the code paths stay.
 */
export const FOUNDING_SLOTS = 0;

export const lookupKey = (plan: Plan, interval: Interval, founding: boolean) =>
  `youasked_${plan}_${interval}${founding ? "_founding" : ""}`;

/**
 * Lifetime licences: pay once, keep the plan. Solo and Pro only (Studio is for teams with unlimited
 * apps). They include everything in the plan except Heard elsewhere, which pays per scan and stays on
 * subscriptions. Sales close after LIFETIME_SLOTS licences.
 */
export type LifetimePlan = "solo" | "pro";
export const LIFETIME_PRICES: Record<LifetimePlan, number> = { solo: 99, pro: 199 };
export const LIFETIME_SLOTS = 150;
export const isLifetimePlan = (p: unknown): p is LifetimePlan => p === "solo" || p === "pro";
export const lifetimeLookupKey = (plan: LifetimePlan) => `youasked_${plan}_lifetime`;

/**
 * The free plan (2026-12-21): a workspace that hasn't paid gets one live app, with the "Feedback by
 * YouAsked" line on and no paid extras (AI build prompts, the email inbox, Heard elsewhere). Its
 * oldest app is the free one; any others (left over after a paid plan ends) go back to test mode.
 */
export const FREE = { name: "Free", apps: 1, members: 1, listeningApps: 0, removeBranding: false, linear: false, customDomain: false } as const;

/** Test mode is for trying it out: the first this-many people of an unpaid app can use it. */
export const TEST_MODE_USERS = 25;

/**
 * A client in development: a page on a local origin, or a React Native dev build (native fetch sends
 * no Origin, so the SDK sends x-youasked-dev: 1 when __DEV__). The header can be faked, which is why
 * test mode also caps the number of people (TEST_MODE_USERS).
 */
export function isDevClient(headers: { get(name: string): string | null }): boolean {
  const origin = headers.get("origin");
  // An HTML file opened with a double-click says "null", and so does a sandboxed preview. A page inside an Electron app
  // says "file://". The cap on people covers the rest.
  if (origin === "null" || origin === "file://") return true;
  if (origin) return isLocalOrigin(origin);
  return headers.get("x-youasked-dev") === "1";
}

/** Subscription states that keep an app live. past_due keeps working while Stripe retries the card. */
const LIVE_STATUSES = ["active", "trialing", "past_due"];

export type WorkspaceRow = {
  id: string;
  name: string;
  plan: Plan | null;
  billing_interval: Interval | null;
  subscription_status: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  founding: number;
  current_period_end: number | null;
  created_at: number;
  lifetime_plan?: string | null;
  /** One of our own (the team's, the demo, the store reviewer's): left out of our numbers. */
  ours?: number;
  lifetime_payment?: string | null;
  lifetime_at?: number | null;
};

type BillingState = Pick<WorkspaceRow, "plan" | "subscription_status"> & { lifetime_plan?: string | null };

/** A subscription that is paid up (or still being retried). */
export function subscriptionLive(ws: Pick<WorkspaceRow, "plan" | "subscription_status"> | null): boolean {
  return Boolean(ws?.plan && ws.subscription_status && LIVE_STATUSES.includes(ws.subscription_status));
}

/** Live through a subscription or a lifetime licence. */
export function isLive(ws: BillingState | null): boolean {
  return subscriptionLive(ws) || isLifetimePlan(ws?.lifetime_plan);
}

const RANK: Record<Plan, number> = { solo: 1, pro: 2, studio: 3 };

/** The plan in force: the higher of a live subscription and a lifetime licence. */
export function planOf(ws: BillingState | null): Plan | null {
  const sub = subscriptionLive(ws) ? (ws!.plan as Plan) : null;
  const life = isLifetimePlan(ws?.lifetime_plan) ? ws!.lifetime_plan : null;
  if (sub && life) return RANK[sub] >= RANK[life] ? sub : life;
  return sub ?? life ?? null;
}

/** What the plan in force allows. Heard elsewhere comes only with a subscription, never with lifetime. */
export function limitsOf(ws: BillingState | null) {
  const plan = planOf(ws);
  if (!plan) return null;
  const sub = subscriptionLive(ws) ? PLANS[ws!.plan as Plan] : null;
  return { ...PLANS[plan], listeningApps: sub ? sub.listeningApps : 0 };
}

/** Test mode: unpaid apps only answer requests from these origins. */
export function isLocalOrigin(origin: string | null | undefined): boolean {
  if (!origin) return false;
  try {
    const host = new URL(origin).hostname;
    return host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host.endsWith(".localhost") || host.endsWith(".local");
  } catch {
    return false;
  }
}

/** A page on the developer's own network, like http://192.168.1.20:3000 opened on their phone. It works like a live app; it just isn't a customer. */
export function isHomeNetwork(origin: string | null | undefined): boolean {
  if (!origin || !URL.canParse(origin)) return false;
  return /^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)[\d.]+$/.test(new URL(origin).hostname);
}

/** The free app of an unpaid workspace: its oldest app. */
export async function freeAppId(db: D1Database, workspaceId: string): Promise<string | null> {
  const row = await db.prepare("SELECT id FROM apps WHERE workspace_id = ? ORDER BY created_at, id LIMIT 1").bind(workspaceId).first<{ id: string }>();
  return row?.id ?? null;
}

/** Whether one app answers real users: a paid workspace, an always-live app, or a workspace's free app. */
export const appLive = (app: { id: string; always_live?: number | null }, paid: boolean, freeId: string | null) =>
  paid || Boolean(app.always_live) || app.id === freeId;

/**
 * The workspace an app belongs to (null when unclaimed) and what it may do. `paid` is a live
 * subscription or lifetime licence; `live` is whether this app answers real users, which the free
 * plan grants to one app per workspace.
 */
export async function entitlements(env: Env, app: Pick<AppRow, "workspace_id"> & { id?: string }) {
  const ws = app.workspace_id
    ? await env.DB.prepare("SELECT * FROM workspaces WHERE id = ?").bind(app.workspace_id).first<WorkspaceRow>()
    : null;
  const paid = isLive(ws);
  const live = paid || Boolean(ws && app.id && (await freeAppId(env.DB, ws.id)) === app.id);
  return { workspace: ws, paid, live, plan: planOf(ws), limits: limitsOf(ws) };
}

/** Whether an app may use the paid model passes (build refinement). Free and test-mode apps get the rest. */
export async function aiAllowed(env: { DB: D1Database }, app: { workspace_id: string | null; always_live?: number }): Promise<boolean> {
  if (app.always_live) return true;
  return (await entitlements(env as never, app)).paid;
}
