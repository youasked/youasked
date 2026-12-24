import { CompareStrip } from "./Compare";
import { useState } from "react";
import { FaqList } from "./Sections";
import { PRICING_FAQ } from "./faq";
import {
  FREE,
  GUARANTEE_DAYS,
  LIFETIME_PRICES,
  LIFETIME_SLOTS,
  PLANS,
  PLAN_ORDER,
  comparisonRows,
  lifetimeView,
  monthsFree,
  priceView,
  yearlyTag,
  money,
  freeFeatures,
  planFeatures,
  price,
  type Billing,
} from "./plans-view";
import { PageHead } from "./Page";
import { Check, Reveal } from "./ui";

function Toggle({ value, onChange }: { value: Billing; onChange: (v: Billing) => void }) {
  return (
    <div className="seg" role="group" aria-label="How to pay">
      <button type="button" aria-pressed={value === "month"} onClick={() => onChange("month")}>
        Monthly
      </button>
      <button type="button" aria-pressed={value === "year"} onClick={() => onChange("year")}>
        Yearly <span className="seg-tag">{yearlyTag()}</span>
      </button>
      <button type="button" aria-pressed={value === "lifetime"} onClick={() => onChange("lifetime")}>
        Lifetime <span className="seg-tag">pay once</span>
      </button>
    </div>
  );
}

/** One line under the toggle: the lifetime offer, in either mode. */
function LifetimeChip({ on, onPick }: { on: boolean; onPick: () => void }) {
  return on ? (
    <span className="founding-chip">
      <i /> Pay once, keep it. First {LIFETIME_SLOTS} licences. If YouAsked ever shuts down: a year&rsquo;s notice, an export, and the server to run yourself.
    </span>
  ) : (
    <button type="button" className="founding-chip as-link" onClick={onPick}>
      <i /> Rather not subscribe? Pay once: Solo {money(LIFETIME_PRICES.solo)}, Pro {money(LIFETIME_PRICES.pro)}
    </button>
  );
}

function Notes() {
  return (
    <ul className="plan-notes">
      <li>
        <b>Start free.</b> One live app is free for good, with unlimited users. No card.
      </li>
      <li>
        <b>{GUARANTEE_DAYS}-day money-back guarantee.</b> Not for you? Get a refund, no questions asked.
      </li>
      <li>
        <b>No per-user pricing.</b> Unlimited end users, votes and requests on every plan.
      </li>
    </ul>
  );
}

/** The free plan: one live app, the same in every billing mode. */
function FreeCard() {
  return (
    <div className="plan" data-plan="free">
      <div className="plan-top">
        <span className="name">{FREE.name}</span>
      </div>
      <div className="plan-amt">
        <span className="amt">
          $0<small>/month</small>
        </span>
      </div>
      <p className="plan-sub">
        <b>Free for good.</b> No card, no trial clock.
      </p>
      <a className="btn btn-ink plan-cta" href="https://app.youasked.dev">
        Start free
      </a>
      <ul>
        {freeFeatures().map((f) => (
          <li key={f.label}>
            <Check size={18} />
            <span className="feat">
              <span className="feat-label">{f.label}</span>
              <small>{f.sub}</small>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The plan cards with the Monthly/Yearly/Lifetime toggle. Shared by the landing page and /pricing. */
export function Plans() {
  const [billing, setBilling] = useState<Billing>("year");
  const lifetime = billing === "lifetime";
  return (
    <>
      <div className="plans-bar">
        <Toggle value={billing} onChange={setBilling} />
        <LifetimeChip on={lifetime} onPick={() => setBilling("lifetime")} />
      </div>
      <div className="plans">
        <FreeCard />
        {PLAN_ORDER.map((key) => {
          const p = PLANS[key];
          const life = lifetimeView(key);
          const v = priceView(key, lifetime ? "year" : billing);
          const dim = lifetime && !life;
          return (
            <div className="plan" key={key} data-plan={key} data-dim={dim || undefined}>
              <div className="plan-top">
                <span className="name">{p.name}</span>
                {lifetime && life && <span className="founding-badge">Lifetime</span>}
              </div>
              <div className="plan-amt">
                {lifetime && life ? (
                  <span className="amt">
                    {money(life.once)}
                    <small> once</small>
                  </span>
                ) : (
                  <>
                    <span className="amt">
                      {money(v.perMonth)}
                      <small>/month</small>
                    </span>
                    {v.was !== null && (
                      <span className="was">
                        {/* Read aloud or as plain text, two bare prices look like a contradiction. */}
                        <span className="sr">or </span>
                        <s>{money(v.was)}</s>
                        <span className="sr"> a month if you pay monthly.</span>
                      </span>
                    )}
                  </>
                )}
              </div>
              <p className="plan-sub">
                {lifetime && life ? (
                  <>
                    <b>Pay once, yours for good.</b> The price of {life.months} months on the yearly plan.
                  </>
                ) : dim ? (
                  "Studio is monthly or yearly only."
                ) : v.billed !== null ? (
                  <>
                    <b>{money(v.billed)} billed yearly.</b> You save {money(v.saves)} a year.
                  </>
                ) : (
                  "Billed monthly. Cancel any time."
                )}
              </p>
              <ul>
                {planFeatures(key, lifetime && Boolean(life)).map((f) => (
                  <li key={f.label} data-soon={f.soon || undefined} data-off={f.off || undefined}>
                    <Check size={18} />
                    <span className="feat">
                      <span className="feat-label">
                        {f.label}
                        {f.soon && <em className="soon-tag">Coming soon</em>}
                      </span>
                      <small>{f.sub}</small>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </>
  );
}

/** The pricing section of the landing page. */
export function Pricing() {
  return (
    <section className="section" id="pricing">
      <div className="wrap">
        <Reveal className="section-head">
          <h2 className="h2">One flat price. Unlimited users.</h2>
          <p className="lede">Your first app is free, with unlimited users. Pay when you want more apps or to hide the badge. Never per seat or per user.</p>
        </Reveal>
        <Reveal>
          <Plans />
          <Notes />
          <p className="plans-more">
            <a href="/pricing">Compare every feature and read the pricing FAQ</a>
          </p>
        </Reveal>
      </div>
    </section>
  );
}

export function PricingPage() {
  const rows = comparisonRows();
  return (
    <>
      <PageHead
        eyebrow="Pricing"
        title="Flat plans. Unlimited users and votes."
        lede="Your first app is live for free. Pay for more apps and extras, never for how many people use them."
      />
      <section className="page-section">
        <div className="wrap">
          <Plans />
          <Notes />
        </div>
      </section>
      <section className="page-section">
        <div className="wrap">
          <h2 className="h3 page-h">Compare the plans</h2>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th scope="col">
                    <span className="sr">Feature</span>
                  </th>
                  {[FREE.name, ...PLAN_ORDER.map((k) => PLANS[k].name)].map((name) => (
                    <th scope="col" key={name}>
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.label}>
                    <th scope="row">
                      {r.label}
                      {r.note && <small>{r.note}</small>}
                    </th>
                    {r.values.map((v, i) => (
                      <td key={i} data-v={v}>
                        {v === "Yes" ? <Check size={16} /> : v}
                        {v === "Yes" && <span className="sr">Yes</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="fine">
            Prices in US dollars. Free is one live app, for good. Monthly: {money(price("solo", "month", false))}, {money(price("pro", "month", false))} and {money(price("studio", "month", false))}.
            Yearly is {monthsFree("solo")} months free: {money(price("solo", "year", false))}, {money(price("pro", "year", false))} and{" "}
            {money(price("studio", "year", false))} a year. Lifetime licences are {money(LIFETIME_PRICES.solo)} for Solo and {money(LIFETIME_PRICES.pro)} for Pro, paid
            once, for the first {LIFETIME_SLOTS} buyers. They include every update to the plan&rsquo;s features, but not Heard elsewhere. See the{" "}
            <a href="/terms#lifetime">lifetime terms</a>.
          </p>
        </div>
      </section>
      <section className="page-section">
        <div className="wrap">
          <CompareStrip heading="Comparing prices with other tools?" />
        </div>
      </section>
      <section className="page-section" id="faq">
        <div className="narrow">
          <h2 className="h3 page-h">Pricing questions</h2>
          <FaqList items={PRICING_FAQ} />
        </div>
      </section>
    </>
  );
}
