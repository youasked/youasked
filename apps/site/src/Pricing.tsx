import { CompareStrip } from "./Compare";
import { useState } from "react";
import { START_URL } from "./content";
import { FaqList } from "./Sections";
import { PRICING_FAQ } from "./faq";
import {
  EVERY_PLAN,
  FREE,
  GUARANTEE_DAYS,
  LIFETIME_PRICES,
  LIFETIME_SLOTS,
  NOT_YET,
  PLANS,
  PLAN_ORDER,
  buildsOn,
  buyUrl,
  comparisonRows,
  freeFeatures,
  lifetimeView,
  money,
  monthsFree,
  planFeatures,
  price,
  priceView,
  yearlyTag,
  type Billing,
  type Feature,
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
      <i />
      <span>
        For the first {LIFETIME_SLOTS} buyers. It doesn&rsquo;t include Heard elsewhere. If YouAsked ever shuts down, you get a year&rsquo;s notice, an export, and the server to run yourself.
      </span>
    </span>
  ) : (
    <button type="button" className="founding-chip as-link" onClick={onPick}>
      <i /> Rather pay once? Solo {money(LIFETIME_PRICES.solo)}, Pro {money(LIFETIME_PRICES.pro)}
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
        <b>New, and in beta.</b> Out since October 2026. If it can&rsquo;t be reached, your app carries on as normal, and you can export everything.
      </li>
    </ul>
  );
}

function Features({ items, on }: { items: Feature[]; on?: string }) {
  return (
    <>
      <p className="plan-on">{on ? `Everything in ${on}, plus` : "What you get"}</p>
      <ul>
        {items.map((f) => (
          <li key={f.label} data-off={f.off || undefined}>
            <Check size={18} />
            <span className="feat">
              <span className="feat-label">{f.label}</span>
              {f.sub && <small>{f.sub}</small>}
            </span>
          </li>
        ))}
      </ul>
    </>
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
      <a className="btn btn-ink plan-cta" href={START_URL}>
        Start free
      </a>
      <Features items={freeFeatures()} />
    </div>
  );
}

/** The plan cards with the Monthly/Yearly/Lifetime toggle. The page holds the choice, because the table under them follows it. */
export function Plans({ billing, setBilling }: { billing: Billing; setBilling: (v: Billing) => void }) {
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
              <a className="btn btn-line plan-cta" href={buyUrl(key, billing)}>
                {lifetime && life ? `Buy ${p.name} once` : `Start with ${p.name}`}
              </a>
              <Features items={planFeatures(key, lifetime && Boolean(life))} on={buildsOn[key]} />
            </div>
          );
        })}
      </div>
      <p className="plans-later">{NOT_YET}</p>
    </>
  );
}

/** The pricing section of the landing page. */
export function Pricing() {
  const [billing, setBilling] = useState<Billing>("year");
  return (
    <section className="section" id="pricing">
      <div className="wrap">
        <Reveal className="section-head">
          <h2 className="h2">One flat price. Unlimited users.</h2>
          <p className="lede">Your first app is free, with unlimited users. Pay when you want more apps or to hide the badge. Never per seat or per user.</p>
        </Reveal>
        <Reveal>
          <Plans billing={billing} setBilling={setBilling} />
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
  const [billing, setBilling] = useState<Billing>("year");
  const rows = comparisonRows(billing);
  const names = [FREE.name, ...PLAN_ORDER.map((k) => PLANS[k].name)];
  return (
    <>
      <PageHead
        eyebrow="Pricing"
        title="Flat plans. Unlimited users and votes."
        lede="Feature requests and voting inside your app. One live app is free. Pay for more apps and extras, never for how many people use them."
      />
      <section className="page-section">
        <div className="wrap">
          <Plans billing={billing} setBilling={setBilling} />
          <Notes />
        </div>
      </section>
      <section className="page-section" id="compare">
        <div className="wrap">
          <h2 className="h3 page-h">What changes between plans</h2>
          <div className="tbl-wrap is-plans">
            <table className="tbl tbl-plans" role="table">
              <thead role="rowgroup">
                <tr role="row">
                  <th scope="col" role="columnheader">
                    <span className="sr">Feature</span>
                  </th>
                  {names.map((name) => (
                    <th scope="col" role="columnheader" key={name}>
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody role="rowgroup">
                {rows.map((r) => (
                  <tr key={r.label} role="row">
                    <th scope="row" role="rowheader">
                      {r.label}
                      {r.note && <small>{r.note}</small>}
                    </th>
                    {r.values.map((v, i) => (
                      <td key={i} role="cell" data-v={v}>
                        {v === "Yes" ? <Check size={16} /> : v}
                        {v === "Yes" && <span className="sr">Yes</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3 className="every-h">The same on every plan, Free included</h3>
          <ul className="every">
            {EVERY_PLAN.map((x) => (
              <li key={x}>
                <Check size={18} />
                {x}
              </li>
            ))}
          </ul>
          <p className="fine">
            Prices in US dollars. Free is one live app, for good. Monthly: Solo {money(price("solo", "month", false))}, Pro {money(price("pro", "month", false))} and Studio {money(price("studio", "month", false))}.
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
