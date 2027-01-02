import { useState, type ReactNode } from "react";
import { COMPARISONS } from "./Compare";
import { FaqList } from "./Sections";
import { TryIt } from "./TryIt";
import { CHECKED, CHECKED_ISO } from "./Vs";
import type { Faq } from "./faq";
import { PageHead, Prose } from "./Page";
import { money, price } from "./plans-view";

export { CHECKED, CHECKED_ISO };

/** Every price and limit here was read on the vendor's own pricing or help pages on CHECKED. One price style: monthly, then yearly as a month. */
type FreePlan = { name: string; url: string; free: ReactNode; without: ReactNode; app: ReactNode; paid: ReactNode; badge: ReactNode; us?: boolean };

const FREE_PLANS: FreePlan[] = [
  {
    name: "YouAsked",
    url: "/pricing",
    free: "1 live app, just you signed in. Unlimited users, requests and votes. Alerts in Telegram, Slack and Discord, GitHub, API, webhooks and an MCP server",
    without: "A second app or teammate, an email inbox. Not on any plan yet: Jira, Linear, a custom domain",
    app: "Web, iOS, Android and React Native",
    paid: `Solo: ${money(price("solo", "month", false))}/mo, or ${money(price("solo", "year", false) / 12)}/mo yearly`,
    badge: "From Solo",
    us: true,
  },
  {
    name: "UserJot",
    url: "https://userjot.com/pricing",
    free: "2 boards, 2 admins. Unlimited users and posts. 10 help articles, 100 answered chats a month, API and an MCP server",
    without: "Slack, Discord and Linear, webhooks, custom domain, private boards",
    app: "Web widget. Swift SDK in beta",
    paid: "Starter: $39/mo, or $32/mo yearly",
    badge: "Pro: $119/mo, or $99/mo yearly",
  },
  {
    name: "Canny",
    url: "https://canny.io/pricing",
    free: "25 people who leave feedback, 5 managers. Unlimited boards and posts, AI feedback capture, API and webhooks",
    without: "Jira, Linear and GitHub, custom domain, custom statuses",
    app: "Web widget",
    paid: "Pro: from $79/mo yearly, for 100 people who leave feedback",
    badge: "Business: price on request",
  },
  {
    name: "Featurebase",
    url: "https://www.featurebase.app/pricing",
    free: "1 seat, 1 board. Unlimited users and posts, live chat and 50 help articles",
    without: "The in-app feedback widget, API, MCP server, integrations, custom domain",
    app: "Web widget, on paid plans",
    paid: "Growth: $37/mo per seat, or $29/mo yearly",
    badge: "$69/mo on top of Professional",
  },
  {
    name: "Quackback",
    url: "https://quackback.io/pricing",
    free: "1 seat, 1 board, 50 posts. Support inbox, help center, status page and API",
    without: "More than 50 posts, MCP server, webhooks, custom domain",
    app: "Web widget. Previews for iOS and Android that wrap it",
    paid: "Pro: $37/mo, or $29/mo yearly. Free to host yourself",
    badge: "$59/mo on top of a paid plan",
  },
  {
    name: "Sleekplan",
    url: "https://sleekplan.com/pricing",
    free: "1 admin. Unlimited users and posts, feedback board, changelog and a help center (25 articles)",
    without: "Roadmap, API and webhooks, integrations",
    app: "Web widget",
    paid: "Starter: $13/mo yearly",
    badge: "Business: $38/mo yearly",
  },
  {
    name: "WishKit",
    url: "https://www.wishkit.io/pricing",
    free: "1 project, showing you the first 5 requests. Read-only MCP server",
    without: "Requests after the fifth, comments, emails to voters, merging",
    app: "SwiftUI for Apple platforms, and a web script",
    paid: "Premium: $15/mo, or $12.50/mo yearly",
    badge: "From Premium",
  },
  {
    name: "Fider",
    url: "https://fider.io/pricing",
    free: "Up to 250 posts. Unlimited users and team members",
    without: "More than 250 posts, content moderation",
    app: "No, a board on its own page",
    paid: "Pro: $25/mo. Free to host yourself",
    badge: "Not listed",
  },
];

const TRIALS: { name: string; url: string; trial: string; paid: string; note: string }[] = [
  { name: "Upvoty", url: "https://upvoty.com/pricing", trial: "14 days", paid: "$15/mo, $25/mo and $49/mo", note: "API, webhooks and MCP on the $49 plan" },
  { name: "FeedBear", url: "https://www.feedbear.com/pricing", trial: "14 days", paid: "From $19/mo, or $15/mo yearly", note: "1 board and 1 team member on the entry plan" },
  { name: "Frill", url: "https://frill.co/pricing", trial: "14 days", paid: "$25/mo, $49/mo, $149/mo and $349/mo", note: "Up to 50 active ideas on the entry plan. Surveys and announcements" },
  { name: "ProductLift", url: "https://www.productlift.dev/pricing/", trial: "14 days", paid: "From $29/mo, or $19/mo yearly", note: "2 team members and 2 boards on the entry plan. No badge on any plan" },
  { name: "Nolt", url: "https://nolt.io/pricing", trial: "10 days", paid: "$39/mo and $89/mo, or $29/mo and $69/mo yearly", note: "1 board on the entry plan, 5 on Pro" },
  { name: "FeatureOS", url: "https://featureos.com/pricing", trial: "14 days", paid: "From $60/mo, or $50/mo yearly", note: "5 boards and 5 seats on the entry plan" },
];

export const HUB_FAQ: Faq[] = [
  {
    q: "Which feature request tools have a free plan?",
    a: `YouAsked, UserJot, Canny, Featurebase, Quackback, Sleekplan, WishKit and Fider, as of ${CHECKED}. YouAsked, UserJot, Featurebase and Sleekplan don’t limit users or posts on theirs. Canny’s stops at 25 people who leave feedback, Quackback’s at 50 posts, Fider’s at 250 posts, and WishKit’s shows you the first 5 requests.`,
  },
  {
    q: "Which ones have an in-app widget on the free plan?",
    a: "YouAsked, UserJot, Canny, Quackback, Sleekplan and WishKit. Featurebase keeps its in-app feedback widget for paid plans. For mobile apps, YouAsked has SDKs for iOS, Android and React Native. WishKit has one for Apple platforms, UserJot has a Swift SDK in beta, Quackback has an iOS and Android preview that wraps its web widget, and Canny’s docs use a web view.",
  },
  {
    q: "What is the best Canny alternative for a solo developer or small team?",
    a: "For feature requests inside your own app, with a coding agent that can read and ship them, YouAsked. For a board with a help center and live chat as well, UserJot. For a full support suite, Featurebase. If you want to self-host open source, Quackback or Fider. If you already use Jira or Linear and don’t expect more than 25 people to leave feedback, Canny itself is free to start.",
  },
  {
    q: "Which feedback tools charge per user?",
    a: "Canny prices by the number of people who leave feedback, and Featurebase by seat. YouAsked, UserJot, Frill, Nolt, Upvoty and WishKit charge a flat price. UserJot adds a charge for support chats answered beyond the plan’s allowance.",
  },
];

/** One tool. On a phone it shows what's free, the first price and whether it works in an app. The rest waits behind a tap. */
function ToolRow({ t }: { t: FreePlan }) {
  const [open, setOpen] = useState(false);
  return (
    <tr role="row" className={t.us ? "us-row" : undefined} data-open={open || undefined}>
      <th scope="row" role="rowheader">
        <a href={t.url} {...(t.us ? {} : { rel: "nofollow noopener" })}>
          {t.name}
        </a>
        <button type="button" className="tbl-more" aria-expanded={open} aria-label={open ? `Show less about ${t.name}` : `Show more about ${t.name}`} onClick={() => setOpen(!open)}>
          {open ? "Less" : "More"}
        </button>
      </th>
      <td role="cell" data-l="What&rsquo;s free">{t.free}</td>
      <td role="cell" data-l="First paid plan">{t.paid}</td>
      <td role="cell" data-l="Inside your app">{t.app}</td>
      <td role="cell" data-l="What isn&rsquo;t free" data-more>{t.without}</td>
      <td role="cell" data-l="Hiding its badge" data-more>{t.badge}</td>
    </tr>
  );
}

export function AlternativesPage() {
  return (
    <>
      <PageHead
        path="/alternatives"
        eyebrow="Compare"
        title="Feature request tools compared"
        lede="14 tools, 8 with a free plan: what’s free, what the first paid plan costs, and which ones work inside an app. We make YouAsked, so we also say when to pick something else."
      />
      <div className="wrap narrow-doc is-wide">
        <Prose>
          <h2 id="choose">How to choose</h2>
          <ul>
            <li>
              <b>Your users are in a mobile app:</b> YouAsked, for iOS, Android and React Native. If you only ship on Apple platforms, also look at WishKit, or UserJot&rsquo;s Swift SDK (in beta).
            </li>
            <li>
              <b>Your users are in a web app:</b> YouAsked, UserJot, Canny, Quackback, Sleekplan and WishKit all have a widget you can use for free.
            </li>
            <li>
              <b>You build with Claude Code, Codex or Cursor:</b> YouAsked sets itself up with one command, and a commit that says &ldquo;closes YA-12&rdquo; tells everyone who asked. UserJot and Canny have good MCP servers too.
            </li>
            <li>
              <b>You also want a help center and live chat:</b> Featurebase (50 articles free) or UserJot (10 free). Sleekplan has 25 articles free, with live chat from its Starter plan.
            </li>
            <li>
              <b>Two or more people need to sign in for free:</b> Fider (no limit, up to 250 posts), Canny (5) or UserJot (2). YouAsked&rsquo;s free plan is one person.
            </li>
            <li>
              <b>You live in Jira or Linear:</b> Canny Pro, Featurebase Growth, Nolt Pro, Upvoty Super or Frill for both. UserJot does Linear and Sleekplan does Jira, from their Starter plans. YouAsked has neither yet.
            </li>
            <li>
              <b>You want it on your own domain:</b> Upvoty on every plan, or UserJot, Canny and Featurebase from their first paid plan. YouAsked can&rsquo;t do that yet.
            </li>
            <li>
              <b>You want to host it yourself:</b> Quackback or Fider, which are open source (AGPL), or YouAsked&rsquo;s server under its source-available licence.
            </li>
          </ul>

          <h2 id="free-plans">Free plans, side by side</h2>
          <p className="fine">
            We read every price and limit on the vendor&rsquo;s own site on <time dateTime={CHECKED_ISO}>{CHECKED}</time>. They change, so check before you decide. Prices are in US dollars; &ldquo;yearly&rdquo; is the monthly price when you pay for a year.
          </p>
          <div className="tbl-wrap">
            <table className="tbl tbl-free" role="table">
              <thead role="rowgroup">
                <tr role="row">
                  <th scope="col" role="columnheader">Tool</th>
                  <th scope="col" role="columnheader">What&rsquo;s free</th>
                  <th scope="col" role="columnheader">First paid plan</th>
                  <th scope="col" role="columnheader">Inside your app</th>
                  <th scope="col" role="columnheader">What isn&rsquo;t free</th>
                  <th scope="col" role="columnheader">Hiding its badge</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {FREE_PLANS.map((t) => (
                  <ToolRow t={t} key={t.name} />
                ))}
              </tbody>
            </table>
          </div>
          <p className="fine">
            &ldquo;Badge&rdquo; is the small &ldquo;Powered by&rdquo; line these tools show your users until you pay to hide it.
          </p>

          <TryIt live>
            Already on Canny or Featurebase? Import your requests and vote counts, free on every plan. Exports don&rsquo;t say who voted, so earlier voters won&rsquo;t hear when you ship.
          </TryIt>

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
                {TRIALS.map((t) => (
                  <tr key={t.name} role="row">
                    <th scope="row" role="rowheader">
                      <a href={t.url} rel="nofollow noopener">
                        {t.name}
                      </a>
                    </th>
                    <td role="cell" data-l="Trial">{t.trial}</td>
                    <td role="cell" data-l="Price">{t.paid}</td>
                    <td role="cell" data-l="Worth knowing">{t.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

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
