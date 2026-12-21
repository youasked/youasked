// "<tool> alternative" pages for Nolt, Upvoty, Frill, WishKit and Fider. Every competitor fact here was
// read on the vendor's own site (or its GitHub repo) on VS_CHECKED, and each page lists its sources.
// Facts we couldn't confirm on the vendor's pages are left out rather than guessed.
import type { ReactNode } from "react";
import { Compare, Lists, OUR_PRICE, type Row } from "./Alternatives";
import { Callout, PageHead, Prose } from "./Page";
import { FaqList } from "./Sections";
import type { Faq } from "./faq";
import { PLANS } from "./plans-view";

import { VS_CHECKED, VS_CHECKED_ISO } from "./Compare";

export { VS_CHECKED, VS_CHECKED_ISO };

export type Rival = {
  slug: string;
  name: string;
  title: string;
  description: string;
  lede: string;
  /** "Pick X if… / Pick YouAsked if…" */
  short: [rival: ReactNode, us: ReactNode];
  rows: Row[];
  pricing: ReactNode;
  rivalBetter: ReactNode[];
  usBetter: ReactNode[];
  faq: Faq[];
  sources: [label: string, url: string][];
};

const US = {
  free: "Yes: 1 live app, unlimited users and votes, with a \u201cFeedback by YouAsked\u201d line",
  billing: `Flat per workspace. Unlimited end users, votes and requests. 1 live app free, ${PLANS.solo.apps} on Solo, ${PLANS.pro.apps} on Pro, unlimited on Studio`,
  platforms: "Native SDKs for iOS (SwiftUI) and Android (Compose), React Native and Expo, React, and any website",
  loop: "Everyone who asked or voted sees “You asked for it. It's live.” in your app, plus email if you signed it and a webhook to your server",
  hear: "Telegram with buttons to plan, reply, merge and ship, Slack, Discord, the dashboard",
  dev: "REST API, signed webhooks and an MCP server that can read, reply and ship, on every plan. GitHub: “closes YA-12” in a commit ships the request",
  licence: "SDKs, CLI and MCP server are MIT. The server is source-available (FSL-1.1-MIT, not OSI open source) and can be self-hosted for your own apps",
  age: "New and in beta",
};

const caveat = (
  <Callout title="Honest caveats">
    YouAsked is in beta. It has no SSO and no Jira or Linear sync. Team seats are capped by plan ({PLANS.solo.members} on Solo, {PLANS.pro.members} on Pro,{" "}
    {PLANS.studio.members} on Studio). If any of those is a blocker, pick the other tool.
  </Callout>
);

const commonFaq = (name: string): Faq[] => [
  {
    q: `Can I move my ${name} requests to YouAsked?`,
    a: "YouAsked imports CSV files (and Canny and Featurebase exports) from the dashboard settings, with votes. Check whether your current tool can export a CSV first.",
  },
  {
    q: "Does YouAsked have a free plan?",
    a: "Yes. One live app is free for good, with unlimited users and votes, alerts, the public board and MCP. It shows a small \u201cFeedback by YouAsked\u201d line. Paid plans add more apps, teammates and no badge, with a 14-day money-back guarantee.",
  },
];

export const RIVALS: Rival[] = [
  {
    slug: "nolt",
    name: "Nolt",
    title: "Nolt alternative: YouAsked vs Nolt pricing and features",
    description:
      "Nolt is a flat-priced feedback board from $29 a month billed yearly. YouAsked puts requests inside your web, iOS and Android app from $9 a month. An honest comparison, checked December 2026.",
    lede: "Nolt is a clean, flat-priced feedback board with unlimited admins. YouAsked puts the requests inside your app, on web and mobile. Here is where each wins.",
    short: [
      "you want a hosted board for a web product, unlimited admins, several boards, or Jira and Linear sync.",
      "your users are in a mobile or web app and you want them to ask and vote right there, for less, and hear when it ships.",
    ],
    rows: [
      ["Free plan", "No. 10-day Pro trial, no card", US.free],
      ["Price", "Essential $29 a month and Pro $69 a month billed yearly ($348 and $828), or $39 and $89 billed monthly. Enterprise on request", OUR_PRICE],
      ["What you are billed on", "Flat per plan. Unlimited users, content and admins. 1 board on Essential, 5 on Pro", US.billing],
      ["Where people ask", "A public board, and a pop-up widget, iframe or button on your website. No native mobile SDKs documented", US.platforms],
      ["Telling people", "Email notifications as posts move along the roadmap, and followers get updates. Completed posts can go to the changelog", US.loop],
      ["Integrations", "Slack, Discord, GitHub and Trello on Essential. Jira, Linear, Intercom, Teams, Zapier and more on Pro", US.hear],
      ["API and agents", "GraphQL API, an MCP server, and webhooks marked preview", US.dev],
      ["Self-hosting", "No self-hosted option listed", US.licence],
    ],
    pricing: (
      <p>
        Both are flat: neither charges more as more people vote. Nolt&rsquo;s plans start at $29 a month on yearly billing and are sized by boards, with unlimited admins. YouAsked&rsquo;s
        are sized by apps and team members, and start lower.
      </p>
    ),
    rivalBetter: [
      "Unlimited admins on every plan, and up to 5 boards on Pro.",
      "Jira, Linear, Intercom and Teams integrations on Pro.",
      "GitHub, Slack and Discord already on the entry plan.",
    ],
    usBetter: [
      "Native iOS, Android and React Native SDKs, so people ask inside your app instead of on a separate site.",
      "A lower entry price, with unlimited end users and votes.",
      "Telegram with buttons, and “closes YA-12” in a commit ships a request and tells everyone who asked.",
      "Per-user signed webhooks, so you can send your own push notification when you reply or ship.",
    ],
    faq: [
      {
        q: "Is YouAsked a good Nolt alternative?",
        a: "If your users live in a mobile or web app and you want them to ask and vote inside it, yes. If you want a standalone board with unlimited admins and Jira or Linear sync, Nolt fits better.",
      },
    ],
    sources: [
      ["Nolt pricing", "https://nolt.io/pricing"],
      ["Nolt features", "https://nolt.io/features"],
      ["Nolt integrations", "https://nolt.io/integrations"],
      ["Embedding Nolt", "https://nolt.io/help/embed-nolt-in-your-product"],
    ],
  },
  {
    slug: "upvoty",
    name: "Upvoty",
    title: "Upvoty alternative: YouAsked vs Upvoty pricing and features",
    description:
      "Upvoty is a flat-priced feedback board from $15 a month that emails voters on every status change. YouAsked puts requests inside web, iOS and Android apps. Compared honestly, December 2026.",
    lede: "Upvoty is an affordable board with a roadmap and changelog, and it tells voters about every status change. YouAsked lives inside your app, on web and mobile. Here is where each wins.",
    short: [
      "you want a low-cost public board with unlimited boards, voter emails on each status, and Jira or Linear sync.",
      "you want people to ask inside your mobile or web app, with an API, webhooks and MCP on every plan.",
    ],
    rows: [
      ["Free plan", "No. 14-day trial, no card", US.free],
      ["Price", "Power $15, Super $25 and Hyper $49 a month. Enterprise on request. A yearly option saves 10%", OUR_PRICE],
      ["What you are billed on", "Flat. Unlimited boards and tracked users. 1 project on Power and Super, unlimited on Hyper", US.billing],
      ["Where people ask", "A public portal, and a floating, button or link widget on your website. No native mobile SDKs documented", US.platforms],
      ["Telling people", "Voters are notified by email and in-app when a post moves to Planned, In Progress or Shipped", US.loop],
      ["Roadmap and changelog", "Public roadmap on every plan. Changelog from Super", "Public board, roadmap and changelog on every plan"],
      ["Integrations", "Slack, Teams, Intercom, HubSpot, Jira, Linear, Zapier and more, from Super", US.hear],
      ["API and agents", "API on every plan. MCP server and webhooks on Hyper", US.dev],
    ],
    pricing: (
      <p>
        Upvoty&rsquo;s entry plan costs more than YouAsked&rsquo;s Solo but covers unlimited boards. The features developers tend to want, the changelog and integrations, start on Super at $25,
        and MCP and webhooks on Hyper at $49. On YouAsked those are on every plan.
      </p>
    ),
    rivalBetter: [
      "Voters hear about every status change (Planned, In Progress, Shipped), not only when it ships.",
      "Unlimited boards and tracked users on every plan.",
      "Jira, Linear, HubSpot and Intercom integrations.",
    ],
    usBetter: [
      "Native iOS, Android and React Native SDKs, with entry points inside your app.",
      "API, webhooks and MCP on every plan, not only the top one.",
      "Telegram with buttons, and shipping from a commit with “closes YA-12”.",
      "A server you can read and self-host for your own apps.",
    ],
    faq: [
      {
        q: "Is YouAsked a good Upvoty alternative?",
        a: "If you want requests inside a mobile or web app and agent tools on the entry plan, yes. If you want unlimited boards, voter emails on every status change and Jira or Linear sync, Upvoty fits better.",
      },
    ],
    sources: [
      ["Upvoty pricing", "https://upvoty.com/pricing"],
      ["Upvoty widget", "https://upvoty.com/features/feedback-widget"],
      ["Upvoty voter notifications", "https://upvoty.com/features/auto-notify-voters"],
      ["Upvoty integrations", "https://upvoty.com/features/integrations"],
    ],
  },
  {
    slug: "frill",
    name: "Frill",
    title: "Frill alternative: YouAsked vs Frill pricing and features",
    description:
      "Frill combines ideas, roadmap, announcements and surveys from $25 a month. YouAsked is in-app feature requests for web, iOS and Android from $9 a month. An honest comparison, December 2026.",
    lede: "Frill is a polished web product for ideas, roadmaps, announcements and surveys. YouAsked is narrower: feature requests inside your app, on web and mobile. Here is where each wins.",
    short: [
      "you want ideas, a roadmap, announcements and surveys in one web tool, with unlimited admins.",
      "you want requests inside a mobile or web app, a lower price, and an agent that can reply and ship.",
    ],
    rows: [
      ["Free plan", "No. 14-day trial, no card", US.free],
      ["Price", "Startup $25, Business $49, Growth $149 and Enterprise $349 a month. Add-ons such as Privacy (+$25) and White Labeling (+$100)", OUR_PRICE],
      ["What you are billed on", "Flat. Unlimited admins, widgets, teammates and tracked users. Startup caps active ideas at 50", US.billing],
      ["Where people ask", "A web widget in four styles (popover, modal, sidebar, inline) through @frillco/script, with React helpers, and a public board. No native mobile SDKs documented", US.platforms],
      ["Telling people", "Moving an idea to Shipped emails every voter. Announcements can be linked to ideas and emailed", US.loop],
      ["Integrations", "Slack, Jira, Linear, Trello, Asana, Intercom, Zendesk, Help Scout, Zapier and more, mostly on paid tiers", US.hear],
      ["API and agents", "Developer API, and a read-only MCP server with 10 tools", US.dev],
      ["Surveys and announcements", "Yes", "No surveys. Ship notes and a changelog, no separate announcements"],
    ],
    pricing: (
      <p>
        Frill&rsquo;s Startup plan at $25 a month caps active ideas at 50; unlimited ideas start on Business at $49. YouAsked has no cap on requests on any plan, and starts lower. Frill
        includes unlimited admins, where YouAsked caps team members by plan.
      </p>
    ),
    rivalBetter: [
      "Surveys and announcements alongside ideas and the roadmap.",
      "Unlimited admins and teammates on every plan.",
      "More support-tool integrations: Jira, Linear, Intercom, Zendesk, Help Scout.",
    ],
    usBetter: [
      "Native iOS, Android and React Native SDKs, not only a web widget.",
      "An MCP server that can reply to people and mark requests shipped, not only read them.",
      "No cap on requests, and a lower entry price.",
      "Telegram with buttons, and shipping from a commit with “closes YA-12”.",
    ],
    faq: [
      {
        q: "Is YouAsked a good Frill alternative?",
        a: "If you mainly want feature requests inside a web or mobile app and like working with coding agents, yes. If you want surveys, announcements and many support integrations in one web product, Frill fits better.",
      },
    ],
    sources: [
      ["Frill pricing", "https://frill.co/pricing"],
      ["Frill widget", "https://frill.co/product/widget"],
      ["Frill roadmap", "https://frill.co/product/roadmap"],
      ["Frill MCP", "https://frill.co/product/mcp"],
      ["Frill integrations", "https://frill.co/integrations"],
    ],
  },
  {
    slug: "wishkit",
    name: "WishKit",
    title: "WishKit alternative for iOS and Android: YouAsked vs WishKit",
    description:
      "WishKit is a native SwiftUI feature request SDK for Apple platforms with a free plan. YouAsked covers iOS, Android, React Native and the web on one board. Compared honestly, December 2026.",
    lede: "WishKit is a well-made native SwiftUI board for Apple apps, with a free plan. YouAsked is cross-platform: the same requests on iOS, Android, React Native and the web. Here is where each wins.",
    short: [
      "you only ship on Apple platforms, want a free plan, or want macOS, visionOS, watchOS or tvOS support.",
      "your app is also on Android or the web, you support iOS 15, or you want GitHub, Telegram and an agent that can ship.",
    ],
    rows: [
      ["Free plan", "Yes: 1 project, 5 feature requests, 5 chat conversations", US.free],
      ["Price", "Premium $15 a month ($12.50 billed yearly), Enterprise $39 a month ($32.50 billed yearly)", OUR_PRICE],
      ["What you are billed on", "Flat. Premium has 2 projects and unlimited requests, Enterprise unlimited projects", US.billing],
      ["Apple platforms", "Native SwiftUI SDK: iOS 16+, macOS 13+, visionOS, watchOS 10+ and tvOS 17+. SwiftUI only from version 5", "Native SwiftUI SDK for iOS 15+. iOS only"],
      ["Android, React Native, web", "Web script tag. No Android, React Native or Flutter SDK documented", "Android (Jetpack Compose, API 24+), React Native and Expo, React, and any website, on the same board"],
      ["Telling people", "Voters are emailed when a request is completed", US.loop],
      ["Extras", "In-app chat with the developer, reading App Store reviews, sorting requests by what each voter pays", "Private mode for one-to-one conversations, public board and changelog, share pages"],
      ["API and agents", "A read-only MCP server", US.dev],
      ["Licence", "The iOS SDK is MIT. The service is hosted", US.licence],
    ],
    pricing: (
      <p>
        Both have a free plan, though WishKit&rsquo;s stops at 5 feature requests while YouAsked&rsquo;s has no request or user cap, and WishKit&rsquo;s Premium costs about the same as YouAsked&rsquo;s Pro. The bigger difference is reach: one YouAsked app covers
        your iOS, Android and web users on one board.
      </p>
    ),
    rivalBetter: [
      "More Apple platforms: macOS, visionOS, watchOS and tvOS.",
      "Revenue per voter, an in-app chat and App Store review reading.",
    ],
    usBetter: [
      "Android, React Native and web SDKs, all on the same board as your iOS app.",
      "Supports iOS 15 as well as 16 and later.",
      "GitHub (“closes YA-12”), Telegram, Slack and Discord, plus signed webhooks.",
      "An MCP server that can reply and mark requests shipped.",
    ],
    faq: [
      {
        q: "Is YouAsked a good WishKit alternative?",
        a: "If your app is on more than Apple platforms, yes: one board covers iOS, Android and web. If you only ship SwiftUI apps and want macOS and visionOS support, WishKit fits better.",
      },
    ],
    sources: [
      ["WishKit pricing", "https://wishkit.io/pricing"],
      ["WishKit iOS docs", "https://wishkit.io/docs/ios"],
      ["WishKit web docs", "https://wishkit.io/docs/web"],
      ["WishKit MCP docs", "https://wishkit.io/docs/mcp"],
      ["wishkit-ios on GitHub", "https://github.com/wishkit/wishkit-ios"],
    ],
  },
  {
    slug: "fider",
    name: "Fider",
    title: "Fider alternative: YouAsked vs Fider, open source and self-hosting",
    description:
      "Fider is an open-source (AGPL-3.0) feedback board you can self-host for free. YouAsked is source-available (FSL) with in-app SDKs for web, iOS and Android. An honest comparison, December 2026.",
    lede: "Fider is an open-source feedback board you can host yourself for free. YouAsked is source-available and built around in-app SDKs. Here is where each wins, including the licences.",
    short: [
      "you want OSI open source, free self-hosting, or a free hosted board.",
      "you want people to ask inside your web or mobile app, with ship notices, Telegram, GitHub and an MCP server.",
    ],
    rows: [
      ["Licence", "Open source: GNU AGPL-3.0", "Not OSI open source. Server under FSL-1.1-MIT (becomes MIT two years after each release); SDKs, CLI and MCP server are MIT"],
      ["Self-hosting", "Free, with Docker as the recommended route", "Yes, on Cloudflare Workers and D1, for your own apps (not as a competing hosted service)"],
      ["Hosted free plan", "Yes, with a fair-use limit of 250 feedback items", US.free],
      ["Hosted paid plan", "Pro at $25 a month, month to month", OUR_PRICE],
      ["Where people ask", "A feedback board. No in-app SDK or widget documented", US.platforms],
      ["API", "REST API and webhooks", US.dev],
      ["Release activity", "v0.42.0 released 2 December 2026", US.age],
    ],
    pricing: (
      <p>
        Fider costs nothing to self-host and has a free hosted tier, so on price alone it wins. YouAsked&rsquo;s price buys the in-app SDKs, the notifications and the agent tools.
      </p>
    ),
    rivalBetter: [
      "OSI open source under AGPL-3.0, free to self-host.",
      "A free hosted plan.",
      "Active releases: v0.42.0 came out on 2 December 2026.",
    ],
    usBetter: [
      "Native iOS and Android SDKs, React Native and web entry points inside your app.",
      "Everyone who asked is told in your app when you ship, by email if you signed it, and by webhook.",
      "Telegram with buttons, GitHub (“closes YA-12”), Slack and Discord.",
      "An MCP server so a coding agent can read, reply and ship.",
    ],
    faq: [
      {
        q: "Is YouAsked open source like Fider?",
        a: "Partly. The SDKs, CLI and MCP server are MIT. The server is source-available under FSL-1.1-MIT: you can read it, run it and self-host it for your own apps, but not offer it as a competing hosted service, and each release becomes MIT two years after it ships. That is not OSI open source. Fider is AGPL-3.0, which is.",
      },
      {
        q: "Is YouAsked a good Fider alternative?",
        a: "If you want feedback inside your app, with ship notices and agent tools, yes. If open source and free self-hosting matter most, Fider is the better pick.",
      },
    ],
    sources: [
      ["Fider pricing", "https://fider.io/pricing"],
      ["Fider licence (AGPL-3.0)", "https://github.com/getfider/fider/blob/main/LICENSE"],
      ["Fider self-hosting docs", "https://docs.fider.io/self-hosted/"],
      ["Fider API docs", "https://docs.fider.io/api"],
    ],
  },
];

export const rivalPath = (r: Rival) => `/alternatives/${r.slug}`;
export const rivalFaq = (r: Rival) => [...r.faq, ...commonFaq(r.name)];

export function RivalPage({ rival: r }: { rival: Rival }) {
  return (
    <>
      <PageHead path={rivalPath(r)} eyebrow={`${r.name} alternative`} title={`YouAsked vs ${r.name}`} lede={r.lede} />
      <div className="wrap narrow-doc">
        <Prose>
          <p className="fine">
            Last checked: <time dateTime={VS_CHECKED_ISO}>{VS_CHECKED}</time>, on {r.name}&rsquo;s own pages (listed under Sources). Prices change, so check them before you decide.
          </p>
          <h2>The short version</h2>
          <ul>
            <li>
              <b>Pick {r.name}</b> if {r.short[0]}
            </li>
            <li>
              <b>Pick YouAsked</b> if {r.short[1]}
            </li>
          </ul>

          <h2>Side by side</h2>
          <Compare rival={r.name} rows={r.rows} />

          <h2>The pricing difference</h2>
          {r.pricing}

          <Lists rival={r.name} worse={r.rivalBetter} better={r.usBetter} />

          {caveat}

          <h2>Questions</h2>
          <FaqList items={rivalFaq(r)} />

          <h2>Sources</h2>
          <ul>
            {r.sources.map(([label, url]) => (
              <li key={url}>
                <a href={url} rel="nofollow noopener">
                  {label}
                </a>
              </li>
            ))}
          </ul>
          <p>
            See <a href="/pricing">YouAsked pricing</a>, the <a href="/docs">docs</a>, or every comparison in the <a href="/alternatives">alternatives hub</a>.
          </p>
        </Prose>
      </div>
    </>
  );
}
