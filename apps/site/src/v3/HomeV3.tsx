// The homepage. The hero film follows one real request through Graiden (our expense tracker), Telegram
// and a commit; the sections below run the real YouAsked components in Graiden's colours.
import { COMPARISONS } from "../Compare";
import { useEffect, useState, type ReactNode } from "react";
import { AskAbout, AskBar, FeatureBoard, FeatureCard, RequestButton, YouAsked } from "@youasked/react";
import { AGENT_PROMPT, MCP_CMD, START_URL } from "../content";
import { LANDING_FAQ } from "../faq";
import { Logo } from "../Logos";
import { FREE, GUARANTEE_DAYS, LIFETIME_PRICES, PLANS, PLAN_ORDER, buildsOn, buyUrl, freeFeatures, lifetimeView, money, planFeatures, price, priceView, yearlyTag, type Billing, type Feature } from "../plans-view";
import { CopyButton } from "../ui";
import { Film } from "./Film";
import { Wordmark } from "./Mark";
import "./v3.css";
import "./film.css";

// The widgets below wear a plain, generic look: YouAsked's cobalt on white. They take your app's look.
const LOOK = {
  accent: "#2b4bee",
  background: "#ffffff",
  foreground: "#0b0d12",
  muted: "#6e7385",
  surface: "#f3f4f8",
  border: "#e8e9ef",
  radius: 18,
  fontFamily: "Switzer, system-ui, sans-serif",
  mode: "light" as const,
};

export function Demo({ children }: { children: ReactNode }) {
  return (
    <YouAsked demo cards={false} trigger="none" appearance={LOOK} appIcon={false} nudge={false}>
      {children}
    </YouAsked>
  );
}

export function HomeV3() {
  return (
    <div className="v3">
      <SiteNav startDark />
      <main>
        <Hero />
        <Entries />
        <Details />
        <Agents />
        <PricingRow />
        <Faq />
        <Closing />
      </main>
      <SiteFooter />
    </div>
  );
}

/** Where the menu goes. Contact is the same address the terms and privacy pages give. */
export const CONTACT_EMAIL = "hello@youasked.dev";
const MENU: [label: string, href: string][] = [
  ["How it works", "/#how"],
  ["Docs", "/docs"],
  ["Pricing", "/pricing"],
  ["MCP", "/mcp"],
  ["Alternatives", "/alternatives"],
  ["Changelog", "/changelog"],
];

const FOOTER: [heading: string, links: [label: string, href: string][]][] = [
  [
    "Product",
    [
      ["How it works", "/#how"],
      ["Pricing", "/pricing"],
      ["Changelog", "/changelog"],
      ["MCP server", "/mcp"],
      ["Install with an agent", "/install"],
    ],
  ],
  [
    "Docs",
    [
      ["Quickstart", "/docs"],
      ["Next.js", "/docs/nextjs"],
      ["React", "/docs/react"],
      ["Expo and React Native", "/docs/expo"],
      ["iOS (SwiftUI)", "/docs/ios"],
      ["Android (Compose)", "/docs/android"],
      ["Any website", "/docs/web"],
      ["REST API", "/docs/api"],
    ],
  ],
  [
    "Guides",
    [
      ["TestFlight feedback API", "/guides/testflight-feedback-api"],
      ["In-app feedback in Expo", "/guides/expo-in-app-feedback"],
      ["Lovable feedback form", "/guides/lovable-feedback-form"],
      ["Apps built with AI", "/guides/feature-requests-for-vibe-coded-apps"],
      ["Close the loop with commits", "/guides/close-the-loop-with-commits"],
    ],
  ],
  ["Compare", [["All alternatives", "/alternatives"], ...COMPARISONS.map((c): [string, string] => [`vs ${c.name}`, c.href])]],
  [
    "Company",
    [
      ["Contact", `mailto:${CONTACT_EMAIL}`],
      ["Made by Aderyx", "https://aderyx.com/?utm_source=youasked&utm_medium=site"],
      ["Support", "/support"],
      ["GitHub", "https://github.com/youasked/youasked"],
      ["Privacy", "/privacy"],
      ["Terms", "/terms"],
    ],
  ],
];

/** The bar goes dark while it sits over a dark hero (marked data-dark), and light everywhere else. */
export function SiteNav({ startDark = false }: { startDark?: boolean }) {
  const [dark, setDark] = useState(startDark);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const hero = document.querySelector("[data-dark]");
    if (!hero) return;
    const on = () => setDark(hero.getBoundingClientRect().bottom > 64);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  // On a phone the home page's own button is right below, so the bar's copy of it waits until that one has gone by.
  const [twice, setTwice] = useState(startDark);
  useEffect(() => {
    const main = document.querySelector(".h5-cta .pill-primary");
    if (!main) return setTwice(false);
    const io = new IntersectionObserver(([e]) => setTwice(e.isIntersecting), { rootMargin: "-65px 0px 0px" });
    io.observe(main);
    return () => io.disconnect();
  }, []);
  // Escape closes the phone menu, and so does growing the window to the inline links.
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const wide = window.matchMedia("(min-width: 981px)");
    const grow = () => wide.matches && setOpen(false);
    window.addEventListener("keydown", key);
    wide.addEventListener("change", grow);
    return () => {
      window.removeEventListener("keydown", key);
      wide.removeEventListener("change", grow);
    };
  }, [open]);
  return (
    <header className="v3-nav" data-tone={dark ? "dark" : undefined} data-open={open || undefined} data-twice={(twice && !open) || undefined}>
      <div className="v3-wrap v3-nav-in">
        <a href="/" aria-label="YouAsked home">
          <Wordmark />
        </a>
        <nav className="v3-links" aria-label="Main">
          {MENU.map(([label, href]) => (
            <a key={label} href={href}>
              {label}
            </a>
          ))}
        </nav>
        <div className="v3-nav-cta">
          <a className="v3-quiet" href="https://app.youasked.dev">
            Sign in
          </a>
          <a className="v3-btn" href={START_URL}>
            Start free
          </a>
          <button type="button" className="v3-menu-btn" aria-expanded={open} aria-controls="v3-sheet" onClick={() => setOpen(!open)}>
            <span className="v3-burger" aria-hidden="true">
              <i />
              <i />
            </span>
            {open ? "Close" : "Menu"}
          </button>
        </div>
      </div>
      <div className="v3-sheet" id="v3-sheet" hidden={!open}>
        <nav aria-label="Menu">
          {MENU.map(([label, href]) => (
            <a key={label} href={href} onClick={() => setOpen(false)}>
              {label}
            </a>
          ))}
        </nav>
        <a className="v3-btn line v3-sheet-in" href="https://app.youasked.dev" onClick={() => setOpen(false)}>
          Sign in
        </a>
      </div>
    </header>
  );
}

/* ---------------------------------------------------------------- hero */

function Hero() {
  return (
    <section className="v4-hero" data-dark>
      <div className="v3-wrap v4-hero-in">
        <div className="v4-hero-copy">
          <h1>
            You asked.
            <br />
            It’s live.
          </h1>
          <p className="v4-lede">
            Feature requests that live inside your app. People ask and vote where they already are, you hear it on your phone, and
            when you ship, everyone who asked is told.
          </p>
          <div className="v4-cta">
            <a className="v4-btn" href={START_URL}>
              Get started
            </a>
            <CopyButton text={AGENT_PROMPT} label="Copy setup prompt" />
          </div>
          <p className="v4-note">
            Free while you build on localhost. Plans from {money(price("solo", "month", true))} a month, with a {GUARANTEE_DAYS}‑day
            money-back guarantee.
          </p>
        </div>
        <Film />
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- entry points */

function Spec({ title, code, children, wide }: { title: string; code: string; children: ReactNode; wide?: boolean }) {
  return (
    <figure className={wide ? "v3-spec wide" : "v3-spec"}>
      <div className="v3-spec-stage">{children}</div>
      <figcaption>
        <span>{title}</span>
        <code>{code}</code>
      </figcaption>
    </figure>
  );
}

export function Entries() {
  return (
    <section className="v3-section v3-rule" id="entry-points">
      <div className="v3-wrap">
        <div className="v3-head">
          <h2>Put it where people already look.</h2>
          <p>Each one is the real component, running here. They follow your colours, font and dark mode, and all open the same sheet.</p>
        </div>
        <Demo>
          <div className="v3-specs">
            <Spec title="Ask bar" code="<AskBar />">
              <div className="mini-app">
                <div className="mini-title">Good morning</div>
                <AskBar />
              </div>
            </Spec>
            <Spec title="Feature card" code="<FeatureCard />">
              <FeatureCard limit={2} />
            </Spec>
            <Spec title="Settings row and header button" code={'<RequestButton variant="row" />'}>
              <div className="mini-stack">
                <div className="mini-head">
                  <b>Settings</b>
                  <RequestButton variant="icon" />
                </div>
                <RequestButton variant="row" />
              </div>
            </Spec>
            <Spec title="Next to a feature" code={'<AskAbout topic="charts" />'}>
              <div className="v3-chart">
                <div className="bars" aria-hidden="true">
                  {[40, 64, 48, 82, 58, 90, 70].map((h, i) => (
                    <i key={i} style={{ height: `${h}%` }} />
                  ))}
                </div>
                <AskAbout topic="charts" prompt="Want more from charts?" />
              </div>
            </Spec>
          </div>
        </Demo>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- the details */

function Details() {
  return (
    <section className="v3-section v3-rule v3-tint" id="how">
      <div className="v3-wrap">
        <div className="v3-head">
          <h2>The small things that keep people asking.</h2>
          <p>Every screen here is Graiden running YouAsked. Nothing is mocked up.</p>
        </div>
        <div className="v4-details">
          <figure className="v4-detail">
            <figcaption>
              <h3>One idea, every vote</h3>
              <p>As someone types, they see what others already asked and can vote instead, so the same idea doesn’t arrive twenty ways.</p>
            </figcaption>
            <img src="/film/d-dupes.webp" alt="Graiden suggesting existing requests that match what someone is typing" width={450} height={295} loading="lazy" />
          </figure>
          <figure className="v4-detail">
            <figcaption>
              <h3>Reply from your phone</h3>
              <p>Answer in Telegram, Slack or Discord. The person who asked reads it in your app, not in an email they’ll never open.</p>
            </figcaption>
            <img src="/film/d-reply.webp" alt="A reply from the developer shown as a card inside Graiden" width={450} height={199} loading="lazy" />
          </figure>
          <figure className="v4-detail">
            <figcaption>
              <h3>Ship it from a commit</h3>
              <p>Write closes GR-14 and push. You can also tap Shipped in Telegram, or let your coding agent do it over MCP.</p>
            </figcaption>
            <pre className="v4-detail-term" aria-label="A commit that closes a request">
              <span className="p">$</span> git commit -m "Renewal reminders (closes GR-14)"{"\n"}
              <span className="p">$</span> git push{"\n"}
              <span className="ok">✓</span> <b>GR-14 shipped.</b> Telling the 3 people who asked.
            </pre>
          </figure>
          <figure className="v4-detail">
            <figcaption>
              <h3>They hear it was theirs</h3>
              <p>The next time they open your app, the people who asked see it’s live and that it came from them.</p>
            </figcaption>
            <img src="/film/d-told.webp" alt="Graiden telling someone the feature they asked for has shipped" width={450} height={304} loading="lazy" />
          </figure>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- agents */

const AGENTS = [
  ["claude", "Claude Code"],
  ["openai", "Codex"],
  ["cursor", "Cursor"],
  ["copilot", "GitHub Copilot"],
] as const;

export function Agents() {
  return (
    <section className="v3-section v3-rule" id="agents">
      <div className="v3-wrap v3-agents">
        <div className="v3-head left">
          <h2>Set up by your coding agent.</h2>
          <p>Paste one prompt into Claude Code, Codex or Cursor. It looks at your app first, proposes where people should ask, then wires it in and signs your users.</p>
          <p>
            Then let it build what people ask for. From any request, assign it to Copilot, ask @claude on GitHub or open it in Cursor, from the dashboard or straight from Telegram. The agent gets the request, the votes and what people said, and when you merge its pull request, everyone who asked is told.
          </p>
          <ul className="v3-agent-logos" aria-label="Works with">
            {AGENTS.map(([k, name]) => (
              <li key={k}>
                <Logo k={k} size={18} mono={k === "claude" ? undefined : "#0b0d12"} />
                {name}
              </li>
            ))}
          </ul>
        </div>
        <div className="v3-code">
          <div className="v3-code-bar">
            <span>Setup prompt</span>
            <CopyButton text={AGENT_PROMPT} label="Copy" />
          </div>
          <pre>{AGENT_PROMPT}</pre>
          <div className="v3-code-bar">
            <span>Let your agent ship requests</span>
            <CopyButton text={MCP_CMD} label="Copy" />
          </div>
          <pre className="one">{MCP_CMD}</pre>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- pricing */

function PlanList({ items, on }: { items: Feature[]; on?: string }) {
  return (
    <div className="v3-plan-has">
      {on && <p>Everything in {on}, plus</p>}
      <ul>
        {items.map((f) => (
          <li key={f.label} data-off={f.off || undefined}>
            <span className="feat-label">{f.label}</span>
            {f.sub && <small>{f.sub}</small>}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PricingRow() {
  const [billing, setBilling] = useState<Billing>("year");
  const lifetime = billing === "lifetime";
  return (
    <section className="v3-section v3-rule v3-tint" id="pricing">
      <div className="v3-wrap">
        <div className="v3-head">
          <h2>Free for one app. Unlimited users and votes.</h2>
          <p>
            Pay when you want more apps, a teammate or our name off: from {money(price("solo", "year", false) / 12)} a month, or {money(LIFETIME_PRICES.solo)} once. {GUARANTEE_DAYS}-day money-back guarantee.
          </p>
        </div>
        <div className="v3-toggle" role="group" aria-label="How to pay">
          <button type="button" aria-pressed={billing === "month"} onClick={() => setBilling("month")}>
            Monthly
          </button>
          <button type="button" aria-pressed={billing === "year"} onClick={() => setBilling("year")}>
            Yearly <em>{yearlyTag()}</em>
          </button>
          <button type="button" aria-pressed={lifetime} onClick={() => setBilling("lifetime")}>
            Lifetime <em>pay once</em>
          </button>
        </div>
        <div className="v3-plans">
          <div className="v3-plan">
            <h3>{FREE.name}</h3>
            <div className="amt">
              $0<span>/month</span>
            </div>
            <p className="was">
              <b>Free for good.</b> No card.
            </p>
            <a className="v3-btn" href={START_URL}>
              Start free
            </a>
            <PlanList items={freeFeatures()} />
          </div>
          {PLAN_ORDER.map((p) => {
            const v = priceView(p, lifetime ? "year" : billing);
            const life = lifetimeView(p);
            const dim = lifetime && !life;
            const plan = PLANS[p];
            return (
              <div className={`v3-plan${dim ? " dim" : ""}`} key={p}>
                <h3>{plan.name}</h3>
                <div className="amt">
                  {lifetime && life ? (
                    <>
                      {money(life.once)}
                      <span> once</span>
                    </>
                  ) : (
                    <>
                      {money(v.perMonth)}
                      <span>/month</span>
                      {v.was !== null && <s className="was-price">{money(v.was)}</s>}
                    </>
                  )}
                </div>
                <p className="was">
                  {lifetime && life ? (
                    <>
                      <b>Yours for good.</b> The price of {life.months} months on the yearly plan.
                    </>
                  ) : dim ? (
                    "Studio is monthly or yearly only."
                  ) : v.billed !== null ? (
                    <>
                      <b>{money(v.billed)} billed yearly.</b> You save {money(v.saves)}.
                    </>
                  ) : (
                    "Billed monthly. Cancel any time."
                  )}
                </p>
                <a className="v3-btn line" href={buyUrl(p, billing)}>
                  {lifetime && life ? `Buy ${plan.name} once` : `Start with ${plan.name}`}
                </a>
                <PlanList items={planFeatures(p, lifetime && Boolean(life))} on={buildsOn[p]} />
              </div>
            );
          })}
        </div>
        <p className="v3-plans-more">
          <a href="/pricing">See the plans side by side</a>
        </p>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- faq, closing, footer */

export function Faq() {
  return (
    <section className="v3-section v3-rule" id="faq">
      <div className="v3-wrap v3-faq">
        <h2>Questions</h2>
        <div>
          {LANDING_FAQ.map((f) => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function Closing() {
  return (
    <section className="v3-closing v4-dark">
      <div className="v3-wrap v3-closing-in">
        <img className="v3-object" src="/brand/mark-glass.png" alt="" width={360} height={360} loading="lazy" />
        <h2>You asked. It’s live.</h2>
        <p>Give the people who use your app a way to ask, and a reason to come back.</p>
        <div className="v3-cta center">
          <a className="v4-btn" href={START_URL}>
            Get started
          </a>
          <CopyButton text={AGENT_PROMPT} label="Copy setup prompt" />
        </div>
      </div>
    </section>
  );
}

export function SiteFooter() {
  return (
    <footer className="v3-footer">
      <div className="v3-wrap v3-footer-in">
        <div className="v3-footer-brand">
          <Wordmark />
          <p>In-app feature requests and voting for web, iOS and Android apps.</p>
        </div>
        {FOOTER.map(([heading, links]) => (
          <nav key={heading} aria-label={heading}>
            <h2>{heading}</h2>
            <ul>
              {links.map(([label, href]) => (
                <li key={href}>
                  <a href={href}>{label}</a>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
    </footer>
  );
}
