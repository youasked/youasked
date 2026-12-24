// The homepage. A shader-lit hero with the glass mark and one generic product card that plays the
// whole loop (ask, vote, ship, tell); then the real components, the agent setup, pricing and FAQ.
// No app names and no phone mockups: the product is the card, and the components below are live.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AskAbout, AskBar, FeatureCard, RequestButton } from "@youasked/react";
import { AGENT_PROMPT, START_URL } from "../content";
import { GUARANTEE_DAYS, money, price } from "../plans-view";
import { CompareStrip } from "../Compare";
import { CopyButton } from "../ui";
import { Agents, Demo, Faq, PricingRow, SiteFooter, SiteNav } from "../v3/HomeV3";
import { CARDS, Phone, type Card, type Sent } from "./Phone";
import { Platforms, WorksWith } from "./Platforms";
import { Shader } from "./Shader";
import { Showcase } from "./Showcase";
import "../v3/v3.css";
import "./v5.css";
import { MessageCard } from "./MessageCard";

export function HomeV5() {
  return (
    <div className="v3 v5">
      <SiteNav startDark />
      <main>
        <Hero />
        <Try />
        <Platforms />
        <MakeItYours />
        <Places />
        <Agents />
        <PricingRow />
        <section className="v3-section v3-rule">
          <div className="v3-wrap">
            <CompareStrip />
          </div>
        </section>
        <Faq />
        <Closing />
      </main>
      <SiteFooter />
    </div>
  );
}

function Hero() {
  return (
    <section className="h5" data-dark>
      <div className="h5-sky" aria-hidden="true">
        <Shader className="h5-shader" />
      </div>
      <div className="h5-in">
        <img className="h5-mark" src="/brand/mark-glass-504.webp" alt="" width={168} height={183} />
        <p className="h5-kicker">In-app feature requests and voting for React, React Native, SwiftUI and Compose apps</p>
        <h1>
          You asked.
          <br />
          It’s live.
        </h1>
        <p className="h5-lede">
          Feature requests that live inside your app. People ask and vote where they already are, you hear it on your phone, and
          everyone who asked is told when you ship.
        </p>
        <div className="h5-cta">
          <a className="pill pill-primary" href={START_URL}>
            <span>Get started</span>
          </a>
          <CopyButton text={AGENT_PROMPT} label="Copy setup prompt" />
        </div>
        <p className="h5-note">
          Your first app is free, with unlimited users. Paid plans from {money(price("solo", "year", false) / 12)} a month billed yearly.
        </p>
        <WorksWith />
        <div className="h5-show" id="how">
          <Showcase />
        </div>
      </div>
    </section>
  );
}

/** The real sheet on a phone, live, with a few things to try and the in-app cards on demand. */
function Try() {
  const [open, setOpen] = useState(true);
  const [card, setCard] = useState<Sent | null>(null);
  const n = useRef(0);
  const root = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const later = (ms: number, then: () => void) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(then, ms);
  };
  const up = () => {
    clearTimeout(timer.current);
    setCard(null);
    setOpen(true);
  };
  /** A card lands on the app, never on the open sheet, so the sheet goes down first. */
  const show = (kind: Card) => {
    setCard(null);
    setOpen(false);
    later(open ? 420 : 40, () => setCard({ kind, n: ++n.current }));
  };
  // The first time the phone comes into view it plays the start of the story: your app, a message from you, the sheet.
  useEffect(() => {
    const el = root.current;
    if (!el || !("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let seen = false;
    const io = new IntersectionObserver(
      ([e]) => {
        const inView = e.intersectionRatio >= 0.45;
        if (!seen && !inView) setOpen(false);
        if (seen && inView) {
          io.disconnect();
          later(600, () => setCard({ kind: "nudge", n: ++n.current, stay: 4400 }));
        }
        if (!seen && inView) io.disconnect();
        seen = true;
      },
      { threshold: [0, 0.45] },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      clearTimeout(timer.current);
    };
  }, []);
  return (
    <section className="v3-section t5" id="try">
      <div className="v3-wrap t5-in">
        <div className="t5-copy">
          <h2>Try it. It’s the real thing.</h2>
          <p>This is the actual YouAsked sheet, the one the people who use your app would see, running here in demo mode. Nothing you do in it is saved.</p>
          <ul className="t5-list">
            <li>
              <b>It asks for you</b>
              <span>Every so often a small card says “Got an idea?”, so people don’t have to go looking. You choose how often.</span>
            </li>
            <li>
              <b>Type “dark mode”</b>
              <span>It finds the request that already exists, so you vote instead of asking twice.</span>
            </li>
            <li>
              <b>Get told in the app</b>
              <span>When you reply or ship, a card shows up the next time they open your app. Pass us their email address and they get an email too.</span>
            </li>
          </ul>
          <p className="t5-dash">
            <a href="https://app.youasked.dev/?mock=1">See your side: the dashboard, with sample data</a>. No sign-up.
          </p>
        </div>
        <div className="t5-phone" ref={root}>
          <Phone
            open={open}
            onOpen={up}
            card={card}
            onClose={(byHand) => {
              setCard(null);
              later(byHand ? 900 : 120, up);
            }}
          />
        </div>
        <div className="t5-send">
          <span>Send one to the phone</span>
          <div className="t5-send-row">
            {(["nudge", "shipped", "reply"] as Card[]).map((k) => (
              <button key={k} type="button" className={card?.kind === k ? "on" : undefined} onClick={() => show(k)}>
                {CARDS[k].label}
              </button>
            ))}
          </div>
          <p>Your name and photo show on the web. iOS and Android get a plainer card, and React Native doesn’t have the message yet.</p>
        </div>
      </div>
    </section>
  );
}

const ACCENTS = [
  { name: "Cobalt", value: "#2b4bee" },
  { name: "Violet", value: "#6c4cf6" },
  { name: "Coral", value: "#f0533f" },
  { name: "Emerald", value: "#0e9f6e" },
  { name: "Amber", value: "#d97f06" },
  { name: "Ink", value: "#15171c" },
];
const FONTS = [
  { name: "Switzer", value: "Switzer, system-ui, sans-serif", code: "Switzer, sans-serif" },
  { name: "System", value: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif", code: "system-ui" },
  { name: "Serif", value: "Fraunces, Georgia, serif", code: "Fraunces, serif" },
  { name: "Mono", value: '"JetBrains Mono", ui-monospace, monospace', code: "JetBrains Mono, monospace" },
];
const BUTTONS = [
  { name: "Pill", value: "pill" as const },
  { name: "Rounded", value: 12 },
  { name: "Square", value: 4 },
];
const DARK = { background: "#11141f", foreground: "#f3f5fb", surface: "#1c2131", border: "#272d40", muted: "#8e94aa" };
const LIGHT = { background: "#ffffff", foreground: "#0b0d12", surface: "#f3f4f8", border: "#e8e9ef", muted: "#6e7385" };

/** Theme the real sheet live: colours, corners, button shape, font and dark mode, and the one prop it takes. */
function MakeItYours() {
  const [accent, setAccent] = useState(ACCENTS[1].value);
  const [mode, setMode] = useState<"light" | "dark">("light");
  const [radius, setRadius] = useState(18);
  const [button, setButton] = useState<(typeof BUTTONS)[number]>(BUTTONS[0]);
  const [font, setFont] = useState(FONTS[0]);
  const look = { ...(mode === "dark" ? DARK : LIGHT), accent, mode, radius, buttonRadius: button.value, fontFamily: font.value };
  const q = (v: string | number) => (typeof v === "number" ? String(v) : `"${v}"`);
  return (
    <section className="v3-section m5" id="theming">
      <div className="v3-wrap m5-in">
        <div className="t5-phone m5-phone">
          <Phone look={look} />
        </div>
        <div className="m5-head">
          <h2>It looks like your app, because it’s yours.</h2>
          <p>
            It picks up shadcn/ui and Bootstrap themes on its own, and setup finds your button colour everywhere else. The rest is one prop: corners, button shape, font and dark mode. The same prop works on the web and in React Native.
          </p>
        </div>
        <div className="m5-controls">
            <div className="m5-group">
              <span className="m5-label">Accent</span>
              <div className="m5-swatches">
                {ACCENTS.map((a) => (
                  <button key={a.value} type="button" className="m5-swatch" style={{ background: a.value }} aria-label={a.name} aria-pressed={accent === a.value} onClick={() => setAccent(a.value)} />
                ))}
              </div>
            </div>
            <div className="m5-group">
              <span className="m5-label">Mode</span>
              <Seg options={["light", "dark"]} value={mode} label={(v) => (v === "light" ? "Light" : "Dark")} onChange={(v) => setMode(v as "light" | "dark")} />
            </div>
            <div className="m5-group">
              <label className="m5-label" htmlFor="m5-radius">
                Card corners <b>{radius}px</b>
              </label>
              <input id="m5-radius" className="m5-range" type="range" min={0} max={28} value={radius} onChange={(e) => setRadius(Number(e.target.value))} style={{ ["--p" as string]: `${(radius / 28) * 100}%` }} />
            </div>
            <div className="m5-group">
              <span className="m5-label">Buttons</span>
              <Seg options={BUTTONS.map((b) => b.name)} value={button.name} label={(v) => v} onChange={(v) => setButton(BUTTONS.find((b) => b.name === v)!)} />
            </div>
            <div className="m5-group m5-wide">
              <span className="m5-label">Font</span>
              <Seg options={FONTS.map((f) => f.name)} value={font.name} label={(v) => v} onChange={(v) => setFont(FONTS.find((f) => f.name === v)!)} />
            </div>
          </div>
        <pre className="m5-code" aria-label="The code for this look">
            <span className="k">{"<YouAsked"}</span> appearance={"{{"}
            {"\n  "}accent: <span className="s">{q(accent)}</span>,
            {"\n  "}mode: <span className="s">{q(mode)}</span>,
            {"\n  "}radius: <span className="n">{radius}</span>,
            {"\n  "}buttonRadius: <span className={typeof button.value === "number" ? "n" : "s"}>{q(button.value)}</span>,
            {"\n  "}fontFamily: <span className="s">{q(font.code)}</span>,
            {"\n"}
            {"}}"} <span className="k">{"/>"}</span>
          </pre>
      </div>
    </section>
  );
}

function Seg({ options, value, label, onChange }: { options: string[]; value: string; label: (v: string) => string; onChange: (v: string) => void }) {
  return (
    <div className="m5-seg" role="radiogroup">
      {options.map((o) => (
        <button key={o} type="button" role="radio" aria-checked={o === value} onClick={() => onChange(o)}>
          {label(o)}
        </button>
      ))}
    </div>
  );
}

/** The real components, each on its own tile, with the one line of code that puts it there. */
function Places() {
  return (
    <section className="v3-section p5" id="entry-points">
      <div className="v3-wrap">
        <div className="v3-head">
          <h2>Put it where people already look.</h2>
          <p>These are the real components, running on this page. In your app they take your colours, your font and your dark mode.</p>
        </div>
        <Demo>
          <div className="p5-grid">
            <Tile title="A chat-style bar" code="<AskBar />">
              <AskBar />
            </Tile>
            <Tile title="A card of top ideas" code="<FeatureCard />" tall>
              <FeatureCard limit={2} />
            </Tile>
            <Tile title="A row in your settings" code={'<RequestButton variant="row" />'}>
              <div className="p5-surface">
                <RequestButton variant="row" />
              </div>
            </Tile>
            <Tile title="Next to any feature" code={'<AskAbout topic="charts" />'}>
              <div className="p5-surface p5-chart">
                <div className="bars" aria-hidden="true">
                  {[38, 62, 46, 80, 56, 92, 70].map((h, i) => (
                    <i key={i} style={{ height: `${h}%` }} />
                  ))}
                </div>
                <AskAbout topic="charts" prompt="Want more from charts?" />
              </div>
            </Tile>
            <Tile title="An occasional prompt, on your terms" code="<YouAsked nudge={…} />" wide>
              <NudgeConfig />
            </Tile>
          </div>
        </Demo>
      </div>
    </section>
  );
}

// Each setting rolls through a few of its options, one setting at a time, starting from the defaults.
const ROLL = {
  everyDays: [7, 14, 30, 1, 3],
  activeSeconds: [30, 60, 120, 10],
  skipVisits: [1, 2, 4, 0],
  position: ["bottom", "top"] as const,
  message: [
    "Hey! Got an idea for the app, or something not working? Tell me here.",
    "Hi, I’m Sam. What would make this better for you?",
    "Anything missing? I read every message myself.",
    "Stuck on something? I’m around, just reply.",
  ],
};
type RollKey = keyof typeof ROLL;
const ORDER: RollKey[] = ["everyDays", "activeSeconds", "skipVisits", "position", "message"];
const TICK = 2400;

const days = (n: number) => (n === 1 ? "day" : n === 7 ? "week" : n === 14 ? "2 weeks" : n === 30 ? "month" : `${n} days`);
const secs = (n: number) => (n < 60 ? `${n} seconds` : n === 60 ? "a minute" : "2 minutes");
// skipVisits n means it can first show on visit n + 1.
const visit = (n: number) => ["first", "second", "third", "fourth", "fifth"][n] ?? `${n + 1}th`;

/** The prompt's settings rolling through their options, with the preview and the code following along. */
function NudgeConfig() {
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const el = root.current;
    if (still || !el || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!visible || paused) return;
    const t = setInterval(() => setStep((n) => n + 1), TICK);
    return () => clearInterval(t);
  }, [visible, paused]);

  // How many times each setting has moved on after `step` ticks.
  const at = (k: RollKey) => {
    const i = ORDER.indexOf(k);
    return step > i ? Math.floor((step - 1 - i) / ORDER.length) + 1 : 0;
  };
  const val = <K extends RollKey>(k: K) => ROLL[k][at(k) % ROLL[k].length] as (typeof ROLL)[K][number];
  const hot: RollKey | null = step > 0 ? ORDER[(step - 1) % ORDER.length] : null;
  const everyDays = val("everyDays") as number;
  const activeSeconds = val("activeSeconds") as number;
  const skipVisits = val("skipVisits") as number;
  const position = val("position") as "bottom" | "top";
  const message = val("message") as string;
  const tok = (k: RollKey, text: string) => (
    <span className={hot === k ? "nc-tok hot" : "nc-tok"}>
      <span key={text}>{text}</span>
    </span>
  );
  const line = (k: RollKey) => (hot === k ? "hot" : undefined);

  return (
    <div className="nc" ref={root} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="nc-stage" data-pos={position} aria-hidden="true">
        <div className="nc-skel">
          <i />
          <i />
          <i />
          <i />
        </div>
        <MessageCard className="nc-card" text={message} />
      </div>
      <div className="nc-panel">
        <p className="nc-sentence" aria-live="off">
          Show it at most once every {tok("everyDays", days(everyDays))}, after {tok("activeSeconds", secs(activeSeconds))} of use, from their{" "}
          {tok("skipVisits", visit(skipVisits))} visit, at the {tok("position", position)} of the screen.
        </p>
        <p className="nc-sentence nc-headline">Saying {tok("message", `“${message}”`)}</p>
        <p className="nc-note">
          It comes from you: your photo, your name, your words, and a welcome note when the chat opens. It steps back each time someone closes it, and stays away from people who opened the chat recently. Set all of it in your dashboard, with a live preview, without a release.
        </p>
        <pre className="m5-code nc-code" aria-label="The nudge prop for these settings">
          <span className="k">{"<YouAsked"}</span> nudge={"{{"}
          {"\n"}
          <span className={line("everyDays")}>
            {"  "}everyDays: <span className="n">{everyDays}</span>,
          </span>
          {"\n"}
          <span className={line("activeSeconds")}>
            {"  "}activeSeconds: <span className="n">{activeSeconds}</span>,
          </span>
          {"\n"}
          <span className={line("skipVisits")}>
            {"  "}skipVisits: <span className="n">{skipVisits}</span>,
          </span>
          {"\n"}
          <span className={line("position")}>
            {"  "}position: <span className="s">"{position}"</span>,
          </span>
          {"\n"}
          <span className={line("message")}>
            {"  "}message: <span className="s">"{message}"</span>,
          </span>
          {"\n"}
          {"}}"} <span className="k">{"/>"}</span>
        </pre>
      </div>
    </div>
  );
}

function Tile({ title, code, tall, wide, children }: { title: string; code: string; tall?: boolean; wide?: boolean; children: ReactNode }) {
  return (
    <figure className={["p5-tile", tall && "tall", wide && "wide"].filter(Boolean).join(" ")}>
      <div className="p5-stage">{children}</div>
      <figcaption>
        <b>{title}</b>
        <code>{code}</code>
      </figcaption>
    </figure>
  );
}

function Closing() {
  return (
    <section className="c5" aria-labelledby="c5-title">
      <div className="h5-sky" aria-hidden="true">
        <Shader className="h5-shader" />
      </div>
      <div className="c5-in">
        <img className="c5-mark" src="/brand/mark-glass-504.webp" alt="" width={132} height={144} loading="lazy" />
        <h2 id="c5-title">Give them a way to ask, and a reason to come back.</h2>
        <div className="h5-cta">
          <a className="pill pill-primary" href={START_URL}>
            <span>Get started</span>
          </a>
          <CopyButton text={AGENT_PROMPT} label="Copy setup prompt" />
        </div>
      </div>
    </section>
  );
}
