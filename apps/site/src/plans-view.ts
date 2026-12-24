// What the pricing UI shows. The numbers and limits come straight from the API's plans.ts, so the
// site can never disagree with what billing charges.
import { FOUNDING_SLOTS, FREE, LIFETIME_PRICES, LIFETIME_SLOTS, PLANS, PRICES, isLifetimePlan, type Interval, type Plan } from "../../api/src/plans";

export { FOUNDING_SLOTS, FREE, LIFETIME_PRICES, LIFETIME_SLOTS, PLANS, PRICES, isLifetimePlan };
export type { Interval, Plan };

/** How the pricing toggles pay: monthly, yearly, or once. */
export type Billing = Interval | "lifetime";

/** The one-time price, and how many months of the yearly plan it equals. null for Studio. */
export function lifetimeView(plan: Plan) {
  if (!isLifetimePlan(plan)) return null;
  const once = LIFETIME_PRICES[plan];
  return { once, months: Math.floor(once / (PRICES[plan].year / 12)) };
}

export const PLAN_ORDER: Plan[] = ["solo", "pro", "studio"];

export const GUARANTEE_DAYS = 14;

/** $9, $7.50. Whole dollars drop the cents. */
export const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

export const count = (n: number) => (Number.isFinite(n) ? String(n) : "Unlimited");

export function price(plan: Plan, interval: Interval, founding: boolean) {
  return founding ? PRICES[plan].founding[interval] : PRICES[plan][interval];
}

/** What a yearly price works out to per month. */
export const perMonth = (yearly: number) => yearly / 12;

/** Months saved on the yearly price, against paying the regular monthly price all year. */
export function monthsFree(plan: Plan) {
  const p = PRICES[plan];
  return Math.round((p.month * 12 - p.year) / p.month);
}

/**
 * How a plan card shows its price. Monthly: the price a month with the regular one struck through.
 * Yearly: what it works out to a month, the regular monthly price struck through, the amount
 * actually billed each year, and what that saves against paying monthly at the regular price.
 */
export function priceView(plan: Plan, interval: Interval, founding = false) {
  const now = price(plan, interval, founding);
  const list = PRICES[plan].month;
  if (interval === "month") {
    return { perMonth: now, was: founding && now < list ? list : null, billed: null as number | null, saves: 0 };
  }
  return { perMonth: now / 12, was: list, billed: now, saves: list * 12 - now };
}

/** The yearly toggle's tag, e.g. "4 months free". */
export const yearlyTag = () => `${monthsFree("solo")} months free`;

export type Feature = { label: string; sub?: string; off?: boolean };

/** Where a paid plan's button goes: Billing, with the plan and the way to pay already picked. Signing in keeps both. */
export const buyUrl = (plan: Plan, billing: Billing) => `https://app.youasked.dev/billing?plan=${plan}&pay=${isLifetimePlan(plan) || billing !== "lifetime" ? billing : "year"}`;

const people = (n: number) => (n === 1 ? "Just you" : n === 2 ? "You and 1 teammate" : `${n} people`);
const appsLabel = (n: number) => (Number.isFinite(n) ? `${n} ${n === 1 ? "app" : "apps"}` : "Unlimited apps");

/** Everything the free plan has. The paid cards list only what they add, so nothing here looks like something you pay for. */
export function freeFeatures(): Feature[] {
  return [
    { label: "1 live app", sub: "Live for everyone who uses it. Just you in the dashboard." },
    { label: "Unlimited users, requests and votes", sub: "You never pay more because more people use your app." },
    { label: "Web, iOS, Android and React Native", sub: "An ask bar, cards, buttons, a launcher or a full board, in your colours." },
    { label: "Works with your coding agent", sub: "It installs YouAsked and reads requests over MCP, and “closes YA-12” in a commit tells everyone who asked." },
    { label: "Alerts in Telegram, Slack or Discord", sub: "Each new request lands in the chat you already use." },
    { label: "Public board, roadmap and changelog" },
    { label: "API, webhooks, import and export" },
    { label: "Shows a small “Feedback by YouAsked” line", sub: "At the bottom of the sheet your users see. Paid plans can hide it." },
  ];
}

/** What a plan is built on, for the line above its list. */
export const buildsOn: Record<Plan, string> = { solo: FREE.name, pro: PLANS.solo.name, studio: PLANS.pro.name };

/** What a paid plan adds to the one before it. */
export function planFeatures(plan: Plan, lifetime = false): Feature[] {
  const p = PLANS[plan];
  const heard: Feature | null = !p.listeningApps
    ? null
    : lifetime
      ? { label: "Heard elsewhere", sub: "Not in lifetime: every Reddit and App Store scan costs us, so it stays on monthly and yearly plans.", off: true }
      : {
          label: `Heard elsewhere, for ${appsLabel(p.listeningApps)}`,
          sub: plan === "pro" ? "Finds people asking for features on Reddit and in App Store reviews, every day. You approve each one." : undefined,
        };
  return [
    { label: appsLabel(p.apps), sub: plan === "solo" ? "Each with its own board and requests." : undefined },
    { label: people(p.members), sub: plan === "solo" ? "They can sign in, reply and ship." : undefined },
    ...(plan === "solo"
      ? [
          { label: "No “Feedback by YouAsked” line", sub: "Turn it off in Settings." },
          { label: "Build prompts written by AI", sub: "A request and its conversation, written up for your coding agent." },
          { label: "An email inbox", sub: "Forward your support email here and answer it next to everything else." },
        ]
      : []),
    ...(heard ? [heard] : []),
  ];
}

/** On the roadmap and on no plan today, so it never gets a tick. */
export const NOT_YET = "Planned, not included yet: Linear sync, and your own domain for the public board.";

/** The same on every plan, free included. Listed once instead of as twelve identical table rows. */
export const EVERY_PLAN: string[] = [
  "Unlimited users, requests and votes",
  "SDKs for the web, React, React Native, iOS and Android",
  "Ask bar, cards, buttons, launcher and a full board",
  "Telegram, Slack and Discord alerts",
  "“closes YA-12” in a GitHub commit ships it",
  "MCP server and one-command setup",
  "REST API and signed webhooks",
  "Public board, roadmap and changelog",
  "Everyone who asked is told in your app",
  "“You asked, it’s live” pictures to post",
  "Duplicate matching and a weekly summary",
  "Import from Canny, Featurebase or CSV, and export",
];

/** Free, then Solo, Pro and Studio. */
export type Row = { label: string; note?: string; values: [string, string, string, string] };

/** What differs between the plans. Limits come from PLANS, and the price follows the switch at the top of the page. */
export function comparisonRows(billing: Billing): Row[] {
  type Limits = { apps: number; members: number; listeningApps: number; removeBranding: boolean };
  const each = <T,>(f: (p: Limits) => T) => [f(FREE), ...PLAN_ORDER.map((k) => f(PLANS[k]))] as [T, T, T, T];
  const paid = (v: string, free = "No"): Row["values"] => [free, v, v, v];
  const once = PLAN_ORDER.map((k) => (isLifetimePlan(k) ? money(LIFETIME_PRICES[k]) : null));
  const prices: Row =
    billing === "lifetime"
      ? { label: "Price", note: "US dollars, paid once.", values: ["$0", ...once.map((v) => v ?? "Not offered")] as Row["values"] }
      : billing === "year"
        ? { label: "Price a month", note: "US dollars, billed yearly.", values: ["$0", ...PLAN_ORDER.map((k) => money(PRICES[k].year / 12))] as Row["values"] }
        : { label: "Price a month", note: "US dollars, billed monthly.", values: ["$0", ...PLAN_ORDER.map((k) => money(PRICES[k].month))] as Row["values"] };
  return [
    prices,
    ...(billing === "lifetime" ? [] : [{ label: "Or pay once", note: "Everything in the plan except Heard elsewhere.", values: ["Free", ...once.map((v) => v ?? "No")] as Row["values"] }]),
    { label: "Live apps", values: each((p) => count(p.apps)) },
    { label: "People who can sign in", note: "Your team, not your users.", values: each((p) => String(p.members)) },
    { label: "“Feedback by YouAsked” line", note: "At the bottom of the sheet your users see.", values: each((p) => (p.removeBranding ? "Can hide" : "Shown")) },
    { label: "Build prompts", note: "A request written up for your coding agent.", values: paid("By AI", "Plain") },
    { label: "Email inbox", note: "People can email you, and it lands with your requests.", values: paid("Yes") },
    {
      label: "Heard elsewhere",
      note: "Finds people asking on Reddit and in App Store reviews.",
      values: ["No", ...PLAN_ORDER.map((k) => (PLANS[k].listeningApps && !(billing === "lifetime" && isLifetimePlan(k)) ? appsLabel(PLANS[k].listeningApps) : "No"))] as Row["values"],
    },
  ];
}
