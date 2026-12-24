import { useEffect, useRef, useState, type ReactNode } from "react";
import { LIFETIME_PRICES, LIFETIME_SLOTS, PLANS, PRICES, isLifetimePlan } from "../../../api/src/plans";
import { api, type Interval, type Plan } from "../api";
import { mockEnabled } from "../mock";
import { Link, navigate, useRoute } from "../router";
import { useSession } from "../session";
import { Button, Icon, PageHead, shortDate, useCameBack, useFail } from "../ui";

const ORDER: Plan[] = ["solo", "pro", "studio"];
const RANK: Record<Plan, number> = { solo: 1, pro: 2, studio: 3 };
type Choice = Interval | "lifetime";
type PlanLimits = (typeof PLANS)[Plan];
const people = (n: number) => (n === 2 ? "You and 1 teammate" : `${n} people`);

/** What the free plan gives, the YouAsked line included: finding that out in your own app later would be a bad surprise. */
const FREE_LIST = [
  "1 app, with unlimited users, requests and votes",
  "Alerts in Telegram, Slack and Discord",
  "Say “closes YA-12” in a commit, and everyone who asked is told",
  "Your coding agent reads messages and drafts replies",
  "Just you, no teammates",
  "A small “Feedback by YouAsked” line under your feedback sheet",
];

/**
 * What a plan adds to the one before it. Users, votes, alerts, GitHub and MCP are free already, so listing them here
 * would make it look as if you pay for them.
 */
function features(plan: Plan, L: PlanLimits, lifetime: boolean): { label: string; sub?: string; off?: boolean }[] {
  const heard = lifetime
    ? { label: "Heard elsewhere", sub: "Not in lifetime: every Reddit and App Store scan costs us, so it stays on monthly and yearly plans.", off: true }
    : { label: `Heard elsewhere, for ${L.listeningApps === 1 ? "1 app" : `${L.listeningApps} apps`}`, sub: plan === "pro" ? "Finds people asking for features on Reddit and in App Store reviews, every day." : undefined };
  const size = [{ label: Number.isFinite(L.apps) ? `${L.apps} apps` : "Unlimited apps" }, { label: people(L.members), sub: plan === "solo" ? "They can sign in, reply and ship." : undefined }];
  if (plan === "solo")
    return [
      ...size,
      { label: "Our name off", sub: "Hides the “Feedback by YouAsked” line." },
      { label: "Email inbox", sub: "Forward your support email here and answer it next to everything else." },
      { label: "Build prompts", sub: "A request and its replies, written up for your coding agent to build." },
    ];
  return [{ label: `Everything in ${plan === "pro" ? "Solo" : "Pro"}` }, ...(L.listeningApps ? [heard] : []), ...size];
}

const BLURB: Record<Plan, string> = {
  solo: "Up to three apps, with our name off.",
  pro: "More apps, a small team, and requests from outside your app.",
  studio: "Every app you ship, with your whole team.",
};

const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

export function Billing() {
  const { ws, wid, reloadWs } = useSession();
  const { query } = useRoute();
  const w = ws!;
  const cur = w.workspace;
  const life = cur.lifetimePlan ?? null;
  const sub = cur.subscriptionPlan ?? (life ? null : cur.live ? cur.plan : null);
  const left = w.lifetimeLeft ?? 0;
  // "Start with Solo" on the website brings the plan and the way to pay with it.
  const asked = ORDER.find((p) => p === query.get("plan"));
  const pay = (["month", "year", "lifetime"] as Choice[]).find((c) => c === query.get("pay"));
  const [choice, setChoice] = useState<Choice>(cur.interval ?? (life ? "lifetime" : (pay ?? "year")));
  const [busy, setBusy] = useState<string | null>(null);
  const [justPaid, setJustPaid] = useState(query.get("checkout") === "success");
  const [canceled, setCanceled] = useState(query.get("checkout") === "canceled");
  const fail = useFail();

  // Stripe sends people back here after paying. The webhook can lag a moment, so look a few times.
  const poll = useRef<number>(undefined);
  const flag = query.get("checkout");
  useEffect(() => {
    if (flag === "canceled") {
      setCanceled(true);
      navigate("/billing", true);
      return;
    }
    if (flag !== "success") return;
    setJustPaid(true);
    navigate("/billing", true);
    let n = 0;
    reloadWs();
    window.clearInterval(poll.current);
    poll.current = window.setInterval(() => {
      if (++n > 5) return window.clearInterval(poll.current);
      reloadWs();
    }, 2000);
  }, [flag]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => window.clearInterval(poll.current), []);
  useCameBack(() => setBusy(null));

  const founding = cur.founding;
  const go = (url: string) => {
    if (mockEnabled()) {
      const u = new URL(url, location.origin);
      navigate(u.pathname + u.search);
    } else location.href = url;
  };

  const checkout = async (plan: Plan) => {
    setBusy(plan);
    try {
      const { url } = await api<{ url: string }>(`/v1/dash/workspaces/${wid}/checkout`, { method: "POST", body: { plan, interval: choice } });
      go(url);
    } catch (e) {
      fail(e);
      setBusy(null);
    }
  };
  const portal = async () => {
    setBusy("portal");
    try {
      const { url } = await api<{ url: string }>(`/v1/dash/workspaces/${wid}/portal`, { method: "POST" });
      go(url);
    } catch (e) {
      fail(e);
      setBusy(null);
    }
  };

  const lifetime = choice === "lifetime";
  /** The step up from where they are gets the filled button. */
  const have = Math.max(sub ? RANK[sub] : 0, life ? RANK[life] : 0);
  const next = asked && RANK[asked] > have ? asked : ORDER.find((p) => RANK[p] > have);
  const askedCard = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (asked && RANK[asked] > have) askedCard.current?.scrollIntoView({ block: "center" });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="page">
      <PageHead title="Billing" sub={`Plans for ${cur.name}. You never pay for users or votes.`} />

      {canceled && !cur.live && <div className="success-bar canceled" role="status">Checkout was canceled, so you weren't charged. Pick a plan whenever you're ready.</div>}
      {justPaid && cur.live && cur.plan && (
        <div className="success-bar" role="status">
          <Icon name="check" size={16} />
          <span>
            <b>{w.apps.length ? "You're all set." : "Thank you."}</b> {PLANS[cur.plan].name}
            {life === cur.plan && !sub ? " lifetime" : ""} is active{w.apps.length ? ", and your apps are live for everyone." : ". "}
            {!w.apps.length && <Link to="/new">Add your first app</Link>}
          </span>
        </div>
      )}
      {justPaid && !cur.live && (
        <div className="success-bar" role="status"><span className="spinner" /> Thanks. We're confirming your payment, this takes a few seconds.</div>
      )}

      <section className="current">
        {cur.live && cur.plan ? (
          <>
            <div>
              {life && (
                <h2>
                  {PLANS[life].name} <span className="muted">lifetime, paid once</span>
                </h2>
              )}
              {sub && (
                <h2 className={life ? "also" : undefined}>
                  {PLANS[sub].name} <span className="muted">{cur.interval === "year" ? "billed yearly" : "billed monthly"}</span>
                  {founding && <span className="badge-founding">Founding price</span>}
                </h2>
              )}
              <p className="muted">
                {sub && cur.status === "past_due" ? "Your last payment didn't go through. Update your card to keep things running. " : ""}
                {sub && cur.currentPeriodEnd ? `Renews on ${shortDate(cur.currentPeriodEnd)}. ` : ""}
                {life && !sub ? "Yours for good, with every update to your plan. " : ""}
                {life && sub && RANK[sub] <= RANK[life] ? "Your licence covers this subscription, so it ends at the period end. " : ""}
                {sub ? "Change plan below, or manage cards, invoices and cancellation in the billing portal." : "Your receipt and invoice are in the billing portal."}
              </p>
            </div>
            {cur.hasBilling !== false && (
              <Button busy={busy === "portal"} onClick={portal}><Icon name="card" size={16} /> {sub ? "Manage billing" : "Invoices"}</Button>
            )}
          </>
        ) : (
          <div>
            <h2>You're on the free plan</h2>
            <ul className="free-list">{FREE_LIST.map((x) => <li key={x}>{x}</li>)}</ul>
            <p className="muted">Free for good, no card. Pay when you have a second app or a teammate, want our name off, or want your support email in here too.</p>
          </div>
        )}
      </section>

      <div className="plans-head">
        <p className="guarantee"><Icon name="check" size={15} /> 14-day money-back guarantee{lifetime ? ", lifetime included. Email hello@youasked.dev and we refund you, no questions." : " on every plan. Cancel any time, and your first app stays on for free."}</p>
        <div className="seg" role="group" aria-label="How to pay">
          <button data-on={choice === "month" || undefined} onClick={() => setChoice("month")}>Monthly</button>
          <button data-on={choice === "year" || undefined} onClick={() => setChoice("year")}>Yearly <span className="free">{Math.round((PRICES.solo.month * 12 - PRICES.solo.year) / PRICES.solo.month)} months free</span></button>
          <button data-on={lifetime || undefined} onClick={() => setChoice("lifetime")}>Lifetime <span className="free" data-plain>pay once</span></button>
        </div>
        {lifetime && (
          <p className="founding" role="note">
            <span className="spark"><Icon name="spark" size={15} /></span>
            <span><b>Pay once, keep it.</b> {left <= 0 ? "Lifetime licences have sold out." : left > LIFETIME_SLOTS / 2 ? `Only for the first ${LIFETIME_SLOTS} people.` : `${left} of ${LIFETIME_SLOTS} left.`} If YouAsked ever shuts down, you get a year's notice, an export, and the server to run yourself.</span>
          </p>
        )}
      </div>

      <ul className="plans">
        {ORDER.map((p) => {
          const L = PLANS[p];
          const offered = isLifetimePlan(p);
          const coveredByLicence = Boolean(life && RANK[p] <= RANK[life]);
          let cta: ReactNode;
          let priceBlock: ReactNode;

          if (lifetime) {
            const once = offered ? LIFETIME_PRICES[p] : null;
            const monthsOfYearly = once ? Math.floor(once / (PRICES[p].year / 12)) : 0;
            priceBlock = once ? (
              <div className="plan-price">
                <b>{money(once)}</b>
                <span>once</span>
                <small>
                  <strong>Pay once, yours for good.</strong> The price of {monthsOfYearly} months on the yearly plan.
                </small>
              </div>
            ) : (
              <div className="plan-price">
                <b>{money(PRICES[p].year / 12)}</b>
                <span>/month</span>
                <small>Studio is monthly or yearly only.</small>
              </div>
            );
            if (!offered) cta = <span className="current-tag muted">Monthly or yearly</span>;
            else if (life === p || (life === "pro" && p === "solo")) cta = <span className="current-tag"><Icon name="check" size={15} /> {life === p ? "Your licence" : "Covered"}</span>;
            else if (life === "solo" && p === "pro") cta = <span className="current-tag muted">Email hello@youasked.dev to upgrade for {money(LIFETIME_PRICES.pro - LIFETIME_PRICES.solo)}</span>;
            else if (left <= 0) cta = <span className="current-tag muted">Sold out</span>;
            else
              cta = (
                <Button kind={p === next ? "primary" : "default"} busy={busy === p} onClick={() => checkout(p)}>
                  Buy {L.name} lifetime
                </Button>
              );
          } else {
            const interval = choice as Interval;
            const price = PRICES[p];
            const now = founding && sub === p ? price.founding[interval] : price[interval];
            const isCurrent = sub === p && cur.interval === interval;
            const sameButOtherInterval = sub === p && !isCurrent;
            priceBlock = (
              <div className="plan-price">
                <b>{money(interval === "year" ? now / 12 : now)}</b>
                <span>/month</span>
                {price.month > (interval === "year" ? now / 12 : now) && <s>{money(price.month)}</s>}
                {interval === "year" ? (
                  <small>
                    <strong>{money(now)} billed yearly.</strong> <span>You save {money(price.month * 12 - now)} a year.</span>
                  </small>
                ) : (
                  <small>Billed monthly. Cancel any time.</small>
                )}
              </div>
            );
            if (isCurrent) cta = <span className="current-tag"><Icon name="check" size={15} /> Your plan</span>;
            else if (coveredByLicence) cta = <span className="current-tag"><Icon name="check" size={15} /> Covered by your licence</span>;
            else
              cta = (
                <Button kind={p === next ? "primary" : "default"} busy={busy === p} onClick={() => (sub ? portal() : checkout(p))}>
                  {sameButOtherInterval ? `Switch to ${interval === "year" ? "yearly" : "monthly"}` : sub ? `Switch to ${L.name}` : `Choose ${L.name}`}
                </Button>
              );
          }

          const isMine = lifetime ? life === p : sub === p && cur.interval === choice;
          return (
            <li key={p} ref={p === asked ? askedCard : undefined} data-current={isMine || undefined} data-dim={(lifetime && !offered) || undefined}>
              <div className="plan-name">
                <h3>{L.name}</h3>
                <p className="muted">{BLURB[p]}</p>
              </div>
              {priceBlock}
              <div className="plan-cta">{cta}</div>
              <ul className="plan-feats">
                {features(p, L, lifetime && offered).map((f) => (
                  <li key={f.label} data-off={f.off || undefined}>
                    <b>{f.label}</b>
                    {f.sub && <small>{f.sub}</small>}
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>

      <p className="plans-later">Prices are in US dollars. At checkout you can pay in your own currency instead.</p>
      <p className="plans-later">Not included yet: Linear sync, and your own domain for the public board. Both are planned for Pro and Studio.</p>
    </div>
  );
}
