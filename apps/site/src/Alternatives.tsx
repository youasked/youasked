import type { ReactNode } from "react";
import { COMPARISONS } from "./Compare";
import { FaqList } from "./Sections";
import type { Faq } from "./faq";
import { Callout, PageHead, Prose } from "./Page";
import { GUARANTEE_DAYS, LIFETIME_PRICES, PLANS, money, price } from "./plans-view";

/** When the competitor facts on these pages were read on the vendors' own sites. */
export const CHECKED = "24 December 2026";
export const CHECKED_ISO = "2026-12-24";

const ours = {
  solo: `${money(price("solo", "month", false))}`,
  pro: `${money(price("pro", "month", false))}`,
  studio: `${money(price("studio", "month", false))}`,
};

export const OUR_PRICE = `Solo ${ours.solo}, Pro ${ours.pro}, Studio ${ours.studio} a month, or pay once: ${money(LIFETIME_PRICES.solo)} for Solo, ${money(LIFETIME_PRICES.pro)} for Pro.`;

export type Row = [label: string, rival: ReactNode, us: ReactNode];

export function Compare({ rival, rows }: { rival: string; rows: Row[] }) {
  return (
    <div className="tbl-wrap">
      <table className="tbl tbl-vs" role="table">
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader">
              <span className="sr">Feature</span>
            </th>
            <th scope="col" role="columnheader">
              {rival}
            </th>
            <th scope="col" role="columnheader">
              YouAsked
            </th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map(([label, a, b]) => (
            <tr key={label} role="row">
              <th scope="row" role="rowheader">
                {label}
              </th>
              <td role="cell" data-l={rival}>
                {a}
              </td>
              <td role="cell" data-l="YouAsked">
                {b}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Lists({ rival, better, worse }: { rival: string; better: ReactNode[]; worse: ReactNode[] }) {
  return (
    <div className="vs-lists">
      <div className="vs-card">
        <h3>Where {rival} is better</h3>
        <ul>
          {worse.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
      </div>
      <div className="vs-card us">
        <h3>Where YouAsked is better</h3>
        <ul>
          {better.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Canny */

export const CANNY_FAQ: Faq[] = [
  {
    q: "Is YouAsked a good Canny alternative?",
    a: "If you build an app on your own or with a small team and want feature requests inside the product, a flat price and an agent-friendly setup, yes. If you need a long-established portal or a wide set of support-tool integrations, Canny is the safer pick today.",
  },
  {
    q: "How does Canny charge?",
    a: "By tracked users: anyone who posts, votes or comments, whether they do it themselves or your team or Canny's Autopilot does it for them. Go over your limit and Canny moves you up a tier, unless you set a monthly spend limit, in which case it stops tracking feedback from new people. YouAsked charges a flat price per workspace with unlimited end users and votes.",
  },
  {
    q: "Can I import my Canny data into YouAsked?",
    a: "Yes. The dashboard takes a Canny export, as CSV or JSON, and brings over the titles, details, statuses and vote counts. Canny's export doesn't say who voted, so votes arrive as a number. You can export everything from YouAsked too.",
  },
  {
    q: "Does YouAsked have a free plan like Canny?",
    a: "Yes, and it is not capped by tracked users. One live app is free for good with unlimited users and votes; Canny's free plan stops at 25 tracked users. Paid YouAsked plans start at $9 a month.",
  },
];

export function CannyPage() {
  return (
    <>
      <PageHead
        path="/alternatives/canny"
        eyebrow="Canny alternative"
        title="YouAsked vs Canny"
        lede="Canny is the best-known feature request board, and a good one. YouAsked is for people who want requests inside their app, a flat price and an agent that can ship them. Here is where each wins."
      />
      <div className="wrap narrow-doc">
        <Prose>
          <p className="fine">
            Competitor details were checked on {CHECKED} from public pricing pages and docs. Prices change, so check{" "}
            <a href="https://canny.io/pricing" rel="nofollow noopener">
              canny.io/pricing
            </a>{" "}
            before you decide.
          </p>
          <h2>The short version</h2>
          <ul>
            <li>
              <b>Pick Canny</b> if you want a proven hosted portal or integrations with support tools, and your tracked-user count stays small.
            </li>
            <li>
              <b>Pick YouAsked</b> if you want the whole thing to feel built into your app, you don&rsquo;t want your bill to grow with your audience, and you like the idea of Claude Code or Codex reading and shipping requests.
            </li>
          </ul>

          <h2>Side by side</h2>
          <Compare
            rival="Canny"
            rows={[
              ["Free plan", "Yes: 25 tracked users, 5 managers, unlimited boards and posts", "Yes: 1 live app, unlimited users and votes, MCP and alerts. Shows a \u201cFeedback by YouAsked\u201d line"],
              ["Paid pricing", "Pro from $79 a month billed yearly, for 100 tracked users, rising with tracked users. Business on request", OUR_PRICE],
              ["What you are billed on", "Tracked users: anyone who posts, votes or comments, or has it done for them", "Workspace plan. Unlimited end users, votes and requests"],
              ["Where people ask", "A hosted portal. A widget fills a page of your site, though Canny's docs recommend the hosted portal for most cases", "A chat-style sheet inside your app with several entry points: ask bar, cards, buttons, launcher, board"],
              ["Hearing about requests", "Dashboard, email, and Slack, Teams or Discord", "Telegram with action buttons, Slack, Discord, GitHub, dashboard"],
              ["Roadmap and changelog", "Yes", "Yes, as a public board per app"],
              ["AI", "Autopilot pulls feedback from tools such as Intercom, Zendesk and Gong, on every plan", "AI duplicate matching and a weekly digest, plus agents that read requests through MCP"],
              ["Agents and MCP", "An MCP server with over 55 tools that can read and make changes, on any paid plan", "MCP server, one-command CLI install, llms.txt, install guide and Claude Code skill, “closes YA-12” ships from a commit"],
              ["Mobile apps", "No SDK. The docs show how to load a board in a web view, once single sign-on is set up", "Native SDKs for iOS (Swift) and Android (Kotlin), plus React Native and Expo"],
              ["Issue trackers", "Jira, Linear, GitHub, ClickUp, Asana and more, from Pro", "GitHub on every plan. No Jira or Linear"],
              ["Open source", "No", "Widget, CLI and MCP are MIT. The server is source-available (FSL) and can be self-hosted"],
              ["Track record", "Established, with a long track record", "New and in beta"],
            ]}
          />

          <h2>The pricing difference</h2>
          <p>
            On Canny you pay for the number of people who leave feedback. The free plan covers 25 of them and Pro starts at 100. Past your limit Canny moves you up a tier, unless you set a spend limit, in which case it stops tracking feedback from new people. Canny says 1&ndash;5% of users end up tracked at a typical business product. Consumer apps can ask for a special plan.
          </p>
          <p>
            YouAsked doesn&rsquo;t meter users. A popular app pays the same as a quiet one. In exchange, the plans cap apps and team members: 1 app free, {PLANS.solo.apps} on Solo, {PLANS.pro.apps} on Pro and unlimited on Studio.
          </p>

          <Lists
            rival="Canny"
            worse={[
              "A long track record and a mature hosted portal.",
              "Autopilot AI that gathers feedback from support tools you may already use, on the free plan too.",
              "Five people can manage the free plan. YouAsked's free plan is one person.",
              "Jira and Linear, more support-tool integrations, and enterprise plans with custom terms.",
            ]}
            better={[
              "Requests live inside your app, not on a separate site people have to find and sign in to.",
              "A flat price. Your bill doesn't rise when your app gets popular.",
              "Built for the agent era: one prompt to install, an MCP server, and a commit that ships a request and tells everyone who asked.",
              "Hear it on your phone with Telegram buttons to plan, merge or reply.",
              "Open source packages, and a server you can self-host.",
            ]}
          />

          <Callout title="Honest caveats">
            YouAsked is in beta. It has no SSO and no Linear or Jira sync. If any of those is a blocker, Canny is the better choice today.
          </Callout>

          <h2>Questions</h2>
          <FaqList items={CANNY_FAQ} />
          <p>
            Ready to look? See <a href="/pricing">pricing</a>, read the <a href="/docs">docs</a> or compare with <a href="/vs/featurebase">Featurebase</a>. All comparisons are in the <a href="/alternatives">alternatives hub</a>.
          </p>
        </Prose>
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- Featurebase */

export const FEATUREBASE_FAQ: Faq[] = [
  {
    q: "How does Featurebase charge?",
    a: "Per seat. In December 2026 Growth is $29 per seat a month billed yearly ($37 billed monthly), Professional $59 ($75) and Enterprise $99 ($129). Removing Featurebase branding is a separate $69 a month on Professional and Enterprise, and its AI agent is $0.49 per resolution. End users are unlimited.",
  },
  {
    q: "Is there a cheaper Featurebase alternative for a solo developer?",
    a: "Both have a free plan. Featurebase's is one seat and one board, without its in-app feedback widget, API or MCP server. YouAsked's is one live app with all three, unlimited users and alerts. If you need more than that, YouAsked Solo costs $9 a month, or $99 once for a lifetime licence, with no per-seat or per-resolution charges.",
  },
  {
    q: "Does Featurebase have an MCP server?",
    a: "Yes, on its paid plans. YouAsked has one on every plan, free included. The other difference is what surrounds it: YouAsked adds in-app entry points, Telegram, and shipping from a commit so everyone who asked is told.",
  },
  {
    q: "What does Featurebase do that YouAsked doesn't?",
    a: "Featurebase is a wider product: feedback, roadmap and changelog together with a help center and an AI support agent. YouAsked does feature requests and closing the loop, and nothing else.",
  },
];

export function FeaturebasePage() {
  return (
    <>
      <PageHead
        path="/vs/featurebase"
        eyebrow="Featurebase alternative"
        title="YouAsked vs Featurebase"
        lede="Featurebase is a customer feedback and support suite. YouAsked is one thing: feature requests inside your app that tell people when you ship. Which one you need depends on what you are building."
      />
      <div className="wrap narrow-doc">
        <Prose>
          <p className="fine">
            Competitor details were checked on {CHECKED} from public pricing pages and docs. Prices change, so check{" "}
            <a href="https://www.featurebase.app/pricing" rel="nofollow noopener">
              featurebase.app/pricing
            </a>{" "}
            before you decide.
          </p>
          <h2>The short version</h2>
          <ul>
            <li>
              <b>Pick Featurebase</b> if you want feedback, a help center and AI support in one product, or you need a help center in the free plan.
            </li>
            <li>
              <b>Pick YouAsked</b> if you only need feature requests, want them inside your app, and prefer one flat price to seats and metered AI.
            </li>
          </ul>

          <h2>Side by side</h2>
          <Compare
            rival="Featurebase"
            rows={[
              ["Free plan", "Yes: 1 seat, 1 board, 1 roadmap, 50 help articles, live chat. No in-app feedback widget, API or MCP", "Yes: 1 live app, unlimited users and votes, MCP and alerts. Shows a \u201cFeedback by YouAsked\u201d line"],
              ["Paid pricing", "Growth $29, Professional $59, Enterprise $99 per seat a month billed yearly, or $37, $75 and $129 billed monthly", OUR_PRICE],
              ["What you are billed on", "Seats. End users are unlimited. AI agent is $0.49 per resolution", "Workspace plan. Unlimited end users and votes, no metered AI charges"],
              ["Removing branding", "An extra $69 a month on Professional and Enterprise", `Included on every paid plan. Shown on Free`],
              ["Trial", "10 days, no card", `No trial needed: one app is free for good, and paid plans have a ${GUARANTEE_DAYS}-day money-back guarantee`],
              ["Scope", "Feedback boards, roadmap, changelog, help center, AI support agent", "Feature requests, roadmap, changelog and closing the loop. No help center"],
              ["Where people ask", "Hosted portal. The in-app feedback widget is on the paid plans", "A chat-style sheet inside your app with several entry points, on every plan"],
              ["Hearing about requests", "Dashboard, integrations", "Telegram with action buttons, Slack, Discord, GitHub, dashboard"],
              ["Agents and MCP", "MCP server on paid plans", "MCP server, one-command CLI install, llms.txt and a Claude Code skill. “closes YA-12” ships from a commit"],
              ["Mobile apps", "We found no mobile SDK in its docs", "Native SDKs for iOS (Swift) and Android (Kotlin), plus React Native and Expo"],
              ["Open source", "No", "Widget, CLI and MCP are MIT. The server is source-available (FSL) and can be self-hosted"],
              ["Startup discount", "A startup program with a large discount for eligible startups", `No startup program. Lifetime licences instead: ${money(LIFETIME_PRICES.solo)} or ${money(LIFETIME_PRICES.pro)}, paid once`],
            ]}
          />

          <h2>The pricing difference</h2>
          <p>
            Featurebase prices by seat, so a team of three on Growth is $87 a month billed yearly (3 &times; $29), or $111 billed monthly, before any extras. YouAsked Pro covers {PLANS.pro.members} team members for {ours.pro} a month (or {money(LIFETIME_PRICES.pro)} once for a lifetime licence). Both start free: Featurebase for one seat, without the in-app widget, and YouAsked for one live app with it.
          </p>

          <Lists
            rival="Featurebase"
            worse={[
              "A help center in the free plan.",
              "A broader product: help center and an AI support agent alongside feedback.",
              "A startup program with deep discounts for eligible companies.",
            ]}
            better={[
              "A flat per-workspace price, with no per-seat, per-resolution or branding add-on charges.",
              "The in-app widget, webhooks and MCP server are on the free plan.",
              "Requests are asked and voted on inside your app through a sheet that takes on your colours and font.",
              "The full loop for solo builders: a Telegram ping, a commit with “closes YA-12”, and everyone who asked is told.",
              "A one-command install an agent can run, and an open-source widget, CLI and MCP server.",
            ]}
          />

          <Callout title="Honest caveats">
            YouAsked is in beta and has no help center, SSO or Linear sync. If you need a support suite, Featurebase is the better fit.
          </Callout>

          <h2>Questions</h2>
          <FaqList items={FEATUREBASE_FAQ} />
          <p>
            Ready to look? See <a href="/pricing">pricing</a>, read the <a href="/docs">docs</a> or compare with <a href="/alternatives/canny">Canny</a>. All comparisons are in the <a href="/alternatives">alternatives hub</a>.
          </p>
        </Prose>
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- hub */

/** Every price and limit here was read on the vendor's own pricing or help pages on CHECKED. */
type FreePlan = { name: string; url: string; free: ReactNode; without: ReactNode; paid: ReactNode; badge: ReactNode; us?: boolean };

const FREE_PLANS: FreePlan[] = [
  {
    name: "YouAsked",
    url: "/pricing",
    free: "1 live app, 1 person. Unlimited users, requests and votes. In-app widget for web, iOS, Android and React Native, alerts in Telegram, Slack and Discord, GitHub, webhooks and an MCP server",
    without: "A second app or teammate, an email inbox, AI-written build prompts",
    paid: `Solo: ${ours.solo} a month, or ${money(price("solo", "year", false))} a year`,
    badge: "From Solo",
    us: true,
  },
  {
    name: "UserJot",
    url: "https://userjot.com/pricing",
    free: "2 boards, 2 admins. Unlimited users and posts. In-app web widget, roadmap, changelog, 10 help articles, 100 answered chats a month and an MCP server",
    without: "Slack, Discord and Linear, webhooks, custom domain, private boards",
    paid: "Starter: $39 a month, or $384 a year",
    badge: "Pro: $119 a month, or $1,188 a year",
  },
  {
    name: "Canny",
    url: "https://canny.io/pricing",
    free: "25 people who leave feedback, 5 managers. Unlimited boards and posts, portal, changelog, AI feedback capture, API and webhooks",
    without: "Jira, Linear and GitHub, custom domain, custom statuses",
    paid: "Pro: from $79 a month billed yearly, for 100 people who leave feedback",
    badge: "Business: price on request",
  },
  {
    name: "Featurebase",
    url: "https://www.featurebase.app/pricing",
    free: "1 seat, 1 board. Unlimited users and posts, roadmap, changelog, live chat and 50 help articles",
    without: "The in-app feedback widget, API, MCP server, integrations, custom domain",
    paid: "Growth: $37 a month per seat, or $29 billed yearly",
    badge: "$69 a month on top of Professional",
  },
  {
    name: "Quackback",
    url: "https://quackback.io/pricing",
    free: "1 seat, 1 board, 50 posts. In-app widget, roadmap, changelog, support inbox, help center, status page and API",
    without: "More than 50 posts, MCP server, webhooks, custom domain",
    paid: "Pro: $37 a month, or $348 a year. Free to self-host",
    badge: "$59 a month on top of a paid plan",
  },
  {
    name: "Sleekplan",
    url: "https://sleekplan.com/pricing",
    free: "1 admin. Unlimited users and posts, feedback board and changelog",
    without: "Roadmap, API and webhooks, integrations",
    paid: "Starter: $13 a month billed yearly",
    badge: "Business: $38 a month billed yearly",
  },
  {
    name: "WishKit",
    url: "https://www.wishkit.io/pricing",
    free: "1 project, showing you the first 5 requests. SDK for iOS and other Apple platforms, web script, read-only MCP server",
    without: "Requests after the fifth, comments, emails to voters, merging",
    paid: "Premium: $15 a month, or $12.50 billed yearly",
    badge: "From Premium",
  },
  {
    name: "Fider",
    url: "https://fider.io/pricing",
    free: "Up to 250 posts. Unlimited users and team members",
    without: "More than 250 posts, content moderation",
    paid: "Pro: $25 a month. Free to self-host",
    badge: "Not listed",
  },
];

const TRIALS: [name: string, trial: string, paid: string, note: string][] = [
  ["Upvoty", "14 days", "$15, $25 and $49 a month", "Flat price. API, webhooks and MCP on the $49 plan"],
  ["FeedBear", "14 days", "From $19 a month, or $15 billed yearly", "1 board and 1 team member on the entry plan"],
  ["Frill", "14 days", "$25, $49, $149 and $349 a month", "Flat price. Up to 50 active ideas on the entry plan. Surveys and announcements"],
  ["ProductLift", "14 days", "From $29 a month, or $19 billed yearly", "2 team members and 2 boards on the entry plan. No badge on any plan"],
  ["Nolt", "10 days", "$39 and $89 a month, or $29 and $69 billed yearly", "Flat price. 1 board on the entry plan, 5 on Pro"],
  ["FeatureOS", "14 days", "From $60 a month, or $50 billed yearly", "5 boards and 5 seats on the entry plan"],
];

export const HUB_FAQ: Faq[] = [
  {
    q: "Which feature request tools have a free plan?",
    a: `YouAsked, UserJot, Canny, Featurebase, Quackback, Sleekplan, WishKit and Fider, as of ${CHECKED}. YouAsked, UserJot, Featurebase and Sleekplan don't limit users or posts on theirs. Canny's stops at 25 people who leave feedback, Quackback's at 50 posts, Fider's at 250 posts, and WishKit's shows you the first 5 requests.`,
  },
  {
    q: "Which ones have an in-app widget on the free plan?",
    a: "YouAsked, UserJot, Canny, Quackback and WishKit. Featurebase keeps its in-app feedback widget for paid plans. For mobile apps, YouAsked has native SDKs for iOS, Android and React Native. WishKit has one for Apple platforms, UserJot has a Swift SDK in beta, Quackback has an iOS and Android preview that wraps its web widget, and Canny's docs use a web view.",
  },
  {
    q: "What is the best Canny alternative for a solo developer or small team?",
    a: "For feature requests inside your own app, with a coding agent that can read and ship them, YouAsked. For a board with a help center and live chat as well, UserJot. For a full support suite, Featurebase. If you want to self-host open source, Quackback or Fider. If you already use Jira or Linear and don't expect more than 25 people to leave feedback, Canny itself is free to start.",
  },
  {
    q: "Which feedback tools charge per user?",
    a: "Canny prices by the number of people who leave feedback, and Featurebase by seat. YouAsked, UserJot, Frill, Nolt, Upvoty and WishKit charge a flat price. UserJot adds a charge for support chats answered beyond the plan's allowance.",
  },
];

export function AlternativesPage() {
  return (
    <>
      <PageHead
        path="/alternatives"
        eyebrow="Compare"
        title="Feature request tools compared"
        lede="What eight tools give you for free, what the first paid plan costs, and which ones work inside an app. We make one of them, so we also say where ours isn't the right pick."
      />
      <div className="wrap narrow-doc">
        <Prose>
          <p className="fine">
            We read every price and limit on the vendor&rsquo;s own site on <time dateTime={CHECKED_ISO}>{CHECKED}</time>. They change, so check before you decide.
          </p>

          <h2 id="free-plans">Free plans, side by side</h2>
          <div className="tbl-wrap">
            <table className="tbl tbl-free" role="table">
              <thead role="rowgroup">
                <tr role="row">
                  <th scope="col" role="columnheader">Tool</th>
                  <th scope="col" role="columnheader">What&rsquo;s free</th>
                  <th scope="col" role="columnheader">What isn&rsquo;t</th>
                  <th scope="col" role="columnheader">First paid plan</th>
                  <th scope="col" role="columnheader">Without its badge</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {FREE_PLANS.map((t) => (
                  <tr key={t.name} role="row" className={t.us ? "us-row" : undefined}>
                    <th scope="row" role="rowheader">
                      <a href={t.url} {...(t.us ? {} : { rel: "nofollow noopener" })}>
                        {t.name}
                      </a>
                    </th>
                    <td role="cell" data-l="What&rsquo;s free">{t.free}</td>
                    <td role="cell" data-l="What isn&rsquo;t">{t.without}</td>
                    <td role="cell" data-l="First paid plan">{t.paid}</td>
                    <td role="cell" data-l="Without its badge">{t.badge}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="fine">
            &ldquo;Badge&rdquo; is the small &ldquo;Powered by&rdquo; line these tools show your users until you pay to hide it.
          </p>

          <h2>No free plan, just a trial</h2>
          <div className="tbl-wrap">
            <table className="tbl tbl-free" role="table">
              <thead role="rowgroup">
                <tr role="row">
                  <th scope="col" role="columnheader">Tool</th>
                  <th scope="col" role="columnheader">Trial</th>
                  <th scope="col" role="columnheader">Price</th>
                  <th scope="col" role="columnheader">Worth knowing</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {TRIALS.map(([n, t, p, note]) => (
                  <tr key={n} role="row">
                    <th scope="row" role="rowheader">{n}</th>
                    <td role="cell" data-l="Trial">{t}</td>
                    <td role="cell" data-l="Price">{p}</td>
                    <td role="cell" data-l="Worth knowing">{note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2>How to choose</h2>
          <ul>
            <li>
              <b>Your users are inside an app, on web or mobile:</b> YouAsked, with native SDKs for iOS, Android and React Native on one board. If you only ship on Apple platforms, look at WishKit too.
            </li>
            <li>
              <b>You build with Claude Code, Codex or Cursor:</b> YouAsked sets itself up with one command, and a commit that says &ldquo;closes YA-12&rdquo; tells everyone who asked. UserJot and Canny have good MCP servers too.
            </li>
            <li>
              <b>You also need a help center and live chat:</b> UserJot to start free, or Featurebase for a full support suite.
            </li>
            <li>
              <b>Two or more people need to sign in for free:</b> Canny (5) or UserJot (2). YouAsked&rsquo;s free plan is one person.
            </li>
            <li>
              <b>You live in Jira or Linear:</b> Canny Pro, Nolt Pro, Upvoty or Frill. YouAsked doesn&rsquo;t sync with either.
            </li>
            <li>
              <b>You want to host it yourself:</b> Quackback or Fider, which are open source (AGPL), or YouAsked&rsquo;s server under its source-available licence.
            </li>
          </ul>

          <h2>One at a time</h2>
          <div className="vs-links">
            {COMPARISONS.map((c) => (
              <a className="vs-link" href={c.href} key={c.href}>
                <b>YouAsked vs {c.name}</b>
                <span>{c.line}</span>
              </a>
            ))}
          </div>

          <h2>Questions</h2>
          <FaqList items={HUB_FAQ} />
          <p>
            See <a href="/pricing">YouAsked pricing</a>, the <a href="/docs">docs</a>, or <a href="/install">install it in one command</a>.
          </p>
        </Prose>
      </div>
    </>
  );
}
