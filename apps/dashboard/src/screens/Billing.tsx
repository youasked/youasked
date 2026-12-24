import { useEffect, useRef, useState, type ReactNode } from "react";
import { LIFETIME_PRICES, LIFETIME_SLOTS, PLANS, PRICES, isLifetimePlan } from "../../../api/src/plans";
import { api, type Interval, type Plan } from "../api";
import { mockEnabled } from "../mock";
import { navigate, useRoute } from "../router";
import { useSession } from "../session";
import { Button, Icon, PageHead, shortDate, useFail } from "../ui";

const ORDER: Plan[] = ["solo", "pro", "studio"];
const RANK: Record<Plan, number> = { solo: 1, pro: 2, studio: 3 };
type Choice = Interval | "lifetime";
type PlanLimits = (typeof PLANS)[Plan];
const unit = (n: number, one: string, many: string) => `${Number.isFinite(n) ? n : "Unlimited"} ${n === 1 ? one : many}`;

/**
 * What a plan adds to the free one. Users, votes, alerts, GitHub and MCP are free already, so listing them here
 * would make it look as if you pay for them.
 */
function features(plan: Plan, L: PlanLimits, lifetime: boolean): { label: string; sub?: string; off?: boolean }[] {
  return [
    { label: unit(L.apps, "live app", "live apps"), sub: plan === "solo" ? "Each with its own requests, board and keys. Free has one." : undefined },
    { label: unit(L.members, "team member", "team members"), sub: plan === "solo" ? "Someone else can sign in, reply and ship." : undefined },
    ...(plan === "solo"
      ? [
          { label: "No “Feedback by YouAsked” line", sub: "The small credit under your feedback sheet. Turn it off in Settings." },
          { label: "Email inbox", sub: "Forward your support email here and answer it next to everything else." },
          { label: "AI build prompts", sub: "Turns a request and its replies into a brief for your coding agent." },
        ]
      : [{ label: `Everything else in ${plan === "pro" ? "Solo" : "Pro"}` }]),
    ...(L.listeningApps
      ? [
          lifetime
            ? { label: "Heard elsewhere", sub: "Not in lifetime: it pays for every Reddit and App Store scan, so it stays on monthly and yearly plans.", off: true }
            : { label: `Finds requests outside your app, for ${unit(L.listeningApps, "app", "apps")}`, sub: plan === "pro" ? "Reads Reddit and App Store reviews every day and brings you the feature asks." : undefined },
        ]
      : []),
  ];
}

const BLURB: Record<Plan, string> = {
  solo: "Up to three apps, no badge.",
  pro: "A few apps and a small team.",
  studio: "Every app you ship, with your team.",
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
  const [choice, setChoice] = useState<Choice>(cur.interval ?? (life ? "lifetime" : "year"));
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

  return (
    <div className="page">
      <PageHead title="Billing" sub={`Plans for ${cur.name}. You never pay for users or votes.`} />

      {canceled && !cur.live && <div className="success-bar canceled" role="status">Checkout was canceled, so you weren't charged. Pick a plan whenever you're ready.</div>}
      {justPaid && cur.live && cur.plan && (
        <div className="success-bar" role="status">
          <Icon name="check" size={16} /> <b>You're all set.</b> {PLANS[cur.plan].name}
          {life === cur.plan && !sub ? " lifetime" : ""} is active, and your apps are live for everyone.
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
            <p className="muted">One live app, unlimited users, every alert, GitHub and your coding agent. It stays free. Here's what a paid plan adds.</p>
          </div>
        )}
      </section>

      <div className="plans-head">
        <div className="seg" role="group" aria-label="How to pay">
          <button data-on={choice === "month" || undefined} onClick={() => setChoice("month")}>Monthly</button>
          <button data-on={choice === "year" || undefined} onClick={() => setChoice("year")}>Yearly <span className="free">{Math.round((PRICES.solo.month * 12 - PRICES.solo.year) / PRICES.solo.month)} months free</span></button>
          <button data-on={lifetime || undefined} onClick={() => setChoice("lifetime")}>Lifetime <span className="free">pay once</span></button>
        </div>
        {lifetime && (
          <p className="founding" role="note">
            <span className="spark"><Icon name="spark" size={15} /></span>
            <b>Pay once, keep it.</b> {left > 0 ? `${left} of ${LIFETIME_SLOTS} lifetime licences left.` : "Lifetime licences have sold out."} If YouAsked ever shuts down, you get a year's notice, an export, and the server to run yourself.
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
                <Button kind={p === "pro" ? "primary" : "default"} busy={busy === p} onClick={() => checkout(p)}>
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
                    <strong>{money(now)} billed yearly.</strong> You save {money(price.month * 12 - now)} a year.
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
                <Button kind={p === "pro" ? "primary" : "default"} busy={busy === p} onClick={() => (sub ? portal() : checkout(p))}>
                  {sameButOtherInterval ? `Switch to ${interval === "year" ? "yearly" : "monthly"}` : sub ? `Switch to ${L.name}` : `Choose ${L.name}`}
                </Button>
              );
          }

          const isMine = lifetime ? life === p : sub === p && cur.interval === choice;
          return (
            <li key={p} data-current={isMine || undefined} data-feature={p === "pro" || undefined} data-dim={(lifetime && !offered) || undefined}>
              <div className="plan-name">
                <h3>{L.name}</h3>
                <p className="muted">{BLURB[p]}</p>
              </div>
              {priceBlock}
              <ul className="plan-feats">
                {features(p, L, lifetime && offered).map((f) => (
                  <li key={f.label} data-off={f.off || undefined}>
                    <b>{f.label}</b>
                    {f.sub && <small>{f.sub}</small>}
                  </li>
                ))}
              </ul>
              <div className="plan-cta">{cta}</div>
            </li>
          );
        })}
      </ul>

      <p className="plans-later">Linear sync and your own domain for the board are planned for Pro and Studio. They aren't ready, so don't pick a plan for them yet.</p>
      <p className="guarantee">
        <Icon name="check" size={15} /> 14-day money-back guarantee, lifetime included. Not for you? Email us within 14 days and we refund you, no questions.
      </p>
    </div>
  );
}
