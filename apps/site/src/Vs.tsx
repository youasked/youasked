// "YouAsked vs X" pages. Every page answers the same questions in the same order, so the tools can be compared with
// each other and not only with us. Every fact about another tool was read on its own site (or its GitHub repo) on the
// page's `checked` date, and each page lists its sources. A question we couldn't check for a tool is left out there.
import type { ReactNode } from "react";
import { VS_CHECKED, VS_CHECKED_ISO } from "./Compare";
import { Callout, PageHead, Prose } from "./Page";
import { FaqList } from "./Sections";
import { TryIt } from "./TryIt";
import type { Faq } from "./faq";
import { LIFETIME_PRICES, PLANS, money, price } from "./plans-view";

export { VS_CHECKED, VS_CHECKED_ISO };

/** When the prices and limits on the comparison pages were last read on the vendors' own sites. */
export const CHECKED = "24 December 2026";
export const CHECKED_ISO = "2026-12-24";

const month = (p: "solo" | "pro" | "studio") => money(price(p, "month", false));
const yearly = (p: "solo" | "pro" | "studio") => money(price(p, "year", false) / 12);

export const OUR_PRICE = `Solo ${month("solo")}, Pro ${month("pro")} and Studio ${month("studio")} a month, or ${yearly("solo")}, ${yearly("pro")} and ${yearly("studio")} billed yearly. Or pay once: ${money(LIFETIME_PRICES.solo)} for Solo, ${money(LIFETIME_PRICES.pro)} for Pro`;

/** The questions, in the order every page asks them, with our own answers. */
const US = {
  "Free plan": "Yes, for good: 1 live app, unlimited users and votes. Just you in the dashboard",
  Price: OUR_PRICE,
  "What you pay for": "More apps, teammates and extras. Never users, votes or requests",
  "Hiding its badge": `From Solo, ${month("solo")} a month`,
  "Where people ask": "In a sheet inside your app, opened from an ask bar, a card, a button or a launcher. There’s a public board too",
  "Mobile apps": "SDKs for iOS (SwiftUI), Android (Compose), React Native and Expo",
  "Knowing who asked": "Your server signs who each person is, on every plan, so nobody can vote as someone else",
  "Telling people it shipped": "A message in your app to everyone who asked or voted, and an email if your app passes their address",
  "Chat alerts": "Telegram with buttons to plan, reply and ship, Slack and Discord. On every plan",
  "Jira and Linear": "Not yet. GitHub works on every plan: “closes YA-12” in a commit ships the request",
  "API and webhooks": "Both, on every plan",
  "Coding agents": "One command sets YouAsked up, and an MCP server reads, replies and ships. On every plan",
  "Custom domain": "Not yet",
  "What else it does": "Only feature requests. No help center, live chat or surveys",
  "Source code": "The SDKs, CLI and MCP server are MIT. You can read the server’s code and run it for your own apps (FSL licence)",
  "Around since": "October 2026, and in beta",
} satisfies Record<string, ReactNode>;

type Question = keyof typeof US;
type Answers = Partial<Record<Question, ReactNode>>;

export type Rival = {
  slug: string;
  name: string;
  title: string;
  description: string;
  lede: string;
  /** "Pick X if… / Pick YouAsked if…" */
  short: [rival: ReactNode, us: ReactNode];
  answers: Answers;
  /** Two ways of answering that only make sense against this tool. */
  ours?: Answers;
  pricing: ReactNode;
  rivalBetter: ReactNode[];
  usBetter: ReactNode[];
  faq: Faq[];
  sources: [label: string, url: string][];
  /** When this page's facts were checked, if later than VS_CHECKED. */
  checked?: { text: string; iso: string };
  /** A better answer than the shared one to "can I move my requests?". */
  moving?: string;
  /** Our importer reads this tool's own export. */
  imports?: boolean;
  /** Where the page lives, when it isn't /alternatives/<slug>. */
  path?: string;
  /** The line on its social preview image. */
  sub?: string;
  priority?: number;
};

export const checkedFor = (r: Rival) => r.checked ?? { text: VS_CHECKED, iso: VS_CHECKED_ISO };
const TODAY = { text: CHECKED, iso: CHECKED_ISO };

const commonFaq = ({ name, moving }: Rival): Faq[] => [
  {
    q: `Can I move my ${name} requests to YouAsked?`,
    a: moving ?? "YouAsked imports CSV files (and Canny and Featurebase exports) from the dashboard settings, with the number of votes. An export doesn’t say who voted, so earlier voters won’t hear when you ship. Check whether your current tool can export a CSV first.",
  },
  {
    q: "Does YouAsked have a free plan?",
    a: "Yes. One live app is free for good, with unlimited users and votes, alerts, the public board and MCP. It shows a small “Feedback by YouAsked” line. Paid plans add more apps, teammates and no badge, with a 14-day money-back guarantee.",
  },
];

export const RIVALS: Rival[] = [
  {
    slug: "canny",
    name: "Canny",
    title: "Canny alternative: YouAsked vs Canny pricing and features",
    description:
      "Canny charges by how many people leave feedback; YouAsked costs the same however many do. Pricing, in-app widgets, mobile apps, agents and MCP compared, and where Canny is the better pick.",
    sub: "Canny charges by how many people leave feedback. YouAsked costs the same however many do.",
    priority: 0.8,
    lede: "Canny is the best-known feature request board, and a good one. YouAsked is for people who want requests inside their app, a bill that doesn’t grow with their audience, and a coding agent that can ship them. Here is where each wins.",
    short: [
      "you want a proven hosted portal, Jira or Linear, or feedback pulled out of Intercom and Zendesk, and not many people leave feedback.",
      "you want people to ask inside your web or mobile app, and you don’t want to pay more when more of them do.",
    ],
    answers: {
      "Free plan": "Yes: 25 people who leave feedback, 5 managers, unlimited boards and posts",
      Price: "Pro from $79 a month billed yearly, for 100 people who leave feedback. Business on request",
      "What you pay for": "People who leave feedback: anyone who posts, votes or comments, or has it done for them",
      "Hiding its badge": "On Business, price on request",
      "Where people ask": "A hosted portal. There’s a widget for your site too, though Canny’s docs recommend the portal for most cases",
      "Mobile apps": "No SDK. The docs show how to load a board in a web view, once single sign-on is set up",
      "Knowing who asked": "Single sign-on, on every plan",
      "Telling people it shipped": "Everyone who voted is notified when the status changes",
      "Chat alerts": "Slack, Microsoft Teams and Discord, on every plan",
      "Jira and Linear": "Both, with GitHub, ClickUp, Asana and more. From Pro",
      "API and webhooks": "Both, on every plan",
      "Coding agents": "An MCP server with over 55 tools that reads and makes changes. Canny’s MCP page says it needs a paid plan; its price table ticks Free too",
      "Custom domain": "From Pro",
      "What else it does": "Autopilot, an AI that finds feedback in Intercom, Zendesk, Gong and other tools. On every plan",
      "Source code": "Hosted service",
      "Around since": "2017",
    },
    pricing: (
      <>
        <p>
          On Canny you pay for the number of people who leave feedback. The free plan covers 25 of them and Pro starts at 100. Past your limit Canny moves you up a tier, unless you set a spend limit, in which case it stops tracking feedback from new people. Canny says 1&ndash;5% of users end up counted at a typical business product. Consumer apps can ask for a special plan.
        </p>
        <p>
          YouAsked doesn&rsquo;t count users, so a popular app pays the same as a quiet one. The plans limit apps and the people on your team who sign in: 1 and 1 on Free, {PLANS.solo.apps} and {PLANS.solo.members} on Solo, {PLANS.pro.apps} and {PLANS.pro.members} on Pro, and unlimited apps with {PLANS.studio.members} people on Studio.
        </p>
      </>
    ),
    rivalBetter: [
      "Around since 2017, with a mature hosted portal.",
      "An AI that finds feedback in the support tools you already use, on the free plan too.",
      "Voters hear about every status change, not only when it ships.",
      "Five people can manage the free plan. YouAsked’s free plan is one person.",
      "Jira and Linear, more support-tool integrations, a custom domain, and enterprise terms.",
    ],
    usBetter: [
      "People ask in a sheet inside your app, web or mobile. Canny’s widget fills a web page, and it has no mobile SDK.",
      "Your bill doesn’t rise when your app gets popular.",
      "Your coding agent can install it, read requests over MCP and tell everyone who asked with one commit.",
      "You hear about a request on your phone, with Telegram buttons to plan, merge or reply.",
      "Hiding the badge costs $9 a month. On Canny it needs the Business plan.",
    ],
    faq: [
      {
        q: "Is YouAsked a good Canny alternative?",
        a: "If you build an app on your own or with a small team and want feature requests inside it, at a price that doesn’t depend on how many people vote, yes. If you need a long-established portal, Jira or Linear, or a wide set of support-tool integrations, Canny is the safer pick today.",
      },
      {
        q: "How does Canny charge?",
        a: "By tracked users: anyone who posts, votes or comments, whether they do it themselves or your team or Canny’s Autopilot does it for them. Go over your limit and Canny moves you up a tier, unless you set a monthly spend limit, in which case it stops tracking feedback from new people. YouAsked charges a flat price per workspace with unlimited end users and votes.",
      },
      {
        q: "Does YouAsked have a free plan like Canny?",
        a: "Yes, and it is not capped by tracked users. One live app is free for good with unlimited users and votes; Canny’s free plan stops at 25 tracked users. Paid YouAsked plans start at $9 a month, or $6 billed yearly.",
      },
    ],
    moving: "Yes. The dashboard takes a Canny export, as CSV or JSON, and brings over the titles, details, statuses and vote counts. Canny’s export doesn’t say who voted, so votes arrive as a number and earlier voters won’t hear when you ship. You can export everything from YouAsked too.",
    imports: true,
    sources: [
      ["Canny pricing", "https://canny.io/pricing"],
      ["Canny MCP server", "https://canny.io/features/mcp"],
      ["Canny portal", "https://canny.io/features/portal"],
      ["About Canny", "https://canny.io/about"],
    ],
    checked: TODAY,
  },
  {
    slug: "featurebase",
    path: "/vs/featurebase",
    name: "Featurebase",
    title: "Featurebase alternative: YouAsked vs Featurebase pricing and features",
    description:
      "Featurebase is a support suite priced per seat; YouAsked does feature requests, free for one app. Pricing, free plans, in-app widgets, mobile apps and MCP compared, and where Featurebase is the better fit.",
    sub: "Featurebase is a support suite, priced per seat. YouAsked does feature requests, free for one app.",
    priority: 0.8,
    lede: "Featurebase is a support desk, help center and feedback board in one. YouAsked is one thing: feature requests inside your app that tell people when you ship. Which one you need depends on what you are building.",
    short: [
      "you want feedback, a help center, live chat and AI support in one product.",
      "you only need feature requests, want them inside your web or mobile app, and don’t want to pay per seat.",
    ],
    answers: {
      "Free plan": "Yes: 1 seat, 1 board, unlimited posts, 50 help articles and live chat. No in-app feedback widget, API or MCP",
      Price: "Growth $37, Professional $75 and Enterprise $129 per seat a month, or $29, $59 and $99 billed yearly",
      "What you pay for": "Seats. Users are unlimited. Its AI agent costs $0.49 for each conversation it resolves",
      "Hiding its badge": "$69 a month on top of Professional or Enterprise",
      "Where people ask": "A hosted portal. The in-app feedback widget comes with the paid plans",
      "Mobile apps": "We found no mobile SDK in its docs",
      "Knowing who asked": "Automatic sign-in, from Growth",
      "Telling people it shipped": "Tells the people who asked, on every plan",
      "Chat alerts": "Slack and Discord, from Growth",
      "Jira and Linear": "Both, with GitHub and ClickUp. From Growth",
      "API and webhooks": "Both, from Growth",
      "Coding agents": "An MCP server, from Growth",
      "Custom domain": "From Growth",
      "What else it does": "Help center, live chat, tickets, surveys and an AI support agent",
      "Source code": "Hosted service",
    },
    pricing: (
      <p>
        Featurebase prices by seat, so three people on Growth pay $87 a month billed yearly (3 &times; $29), or $111 billed monthly, before any extras. YouAsked Pro covers {PLANS.pro.members} people for {month("pro")} a month, or {money(LIFETIME_PRICES.pro)} once. Both start free: Featurebase for one seat, without the in-app widget, and YouAsked for one live app with it. Startups can get 86% off Featurebase; we have no startup discount.
      </p>
    ),
    rivalBetter: [
      "A help center, live chat, tickets and an AI support agent alongside feedback.",
      "50 help articles and live chat in the free plan.",
      "Jira, Linear, HubSpot and Salesforce, and a custom domain.",
      "86% off for startups that qualify.",
    ],
    usBetter: [
      "The in-app widget, API, webhooks and MCP server are on the free plan.",
      "SDKs for iOS, Android and React Native, on the same board as your website.",
      "No charge per seat or per AI answer, and hiding the badge costs $9 a month.",
      "You hear about a request on your phone, a commit with “closes YA-12” ships it, and everyone who asked is told.",
      "Your coding agent can set it up with one command.",
    ],
    faq: [
      {
        q: "How does Featurebase charge?",
        a: "Per seat. In December 2026 Growth is $29 per seat a month billed yearly ($37 billed monthly), Professional $59 ($75) and Enterprise $99 ($129). Removing Featurebase branding is a separate $69 a month on Professional and Enterprise, and its AI agent is $0.49 per resolution. End users are unlimited.",
      },
      {
        q: "Is there a cheaper Featurebase alternative for a solo developer?",
        a: "Both have a free plan. Featurebase’s is one seat and one board, without its in-app feedback widget, API or MCP server. YouAsked’s is one live app with all three, unlimited users and alerts. If you need more than that, YouAsked Solo costs $9 a month, or $99 once for a lifetime licence, with no per-seat or per-resolution charges.",
      },
      {
        q: "Does Featurebase have an MCP server?",
        a: "Yes, on its paid plans. YouAsked has one on every plan, free included. The other difference is what surrounds it: people ask inside your app, you hear it on your phone, and a commit tells everyone who asked.",
      },
      {
        q: "What does Featurebase do that YouAsked doesn’t?",
        a: "Featurebase is a wider product: a help desk, live chat, a help center, surveys and an AI support agent, together with feedback, a roadmap and a changelog. YouAsked does feature requests and telling people when you ship, and nothing else.",
      },
    ],
    moving: "Yes. The dashboard takes a Featurebase export and brings over the titles, details, statuses and vote counts, on every plan. The export doesn’t say who voted, so earlier voters won’t hear when you ship.",
    imports: true,
    sources: [
      ["Featurebase pricing and plan table", "https://www.featurebase.app/pricing"],
      ["Featurebase docs", "https://docs.featurebase.app"],
    ],
    checked: TODAY,
  },
  {
    slug: "userjot",
    name: "UserJot",
    title: "UserJot alternative: YouAsked vs UserJot free plans and pricing",
    description:
      "UserJot and YouAsked both have a free plan with unlimited users and posts. What each one includes, what the paid plans cost, and which suits a web or mobile app. Checked December 2026.",
    lede: "UserJot is a feedback board, help center and live chat in one, with a generous free plan. YouAsked does one job, feature requests inside your app, on web, iOS and Android. Here is where each wins.",
    short: [
      "you want a public board, a help center and live chat in one place, or two of you need to sign in on the free plan.",
      "your users are inside a web or mobile app, you want them to ask there, and you want chat alerts, GitHub and webhooks without paying first.",
    ],
    answers: {
      "Free plan": "Yes, for good: 2 boards, 2 admins, unlimited users and posts, 10 help articles, 100 answered chats a month",
      Price: "Starter $39 and Pro $119 a month, or $32 and $99 billed yearly",
      "What you pay for": "Features, per workspace. No seat fees. Answered chats past the plan’s allowance cost $0.10 or $0.08 each",
      "Hiding its badge": "On Pro, $119 a month",
      "Where people ask": "A public board, and a widget inside your web app",
      "Mobile apps": "A Swift SDK for iOS and macOS, in beta. Android, React Native and Flutter apps open the hosted board or use the API",
      "Knowing who asked": "A name and email on every plan. Verified sign-in, on web or in the Swift SDK, starts on Starter",
      "Telling people it shipped": "Emails authors, voters and commenters at each status change, and a bell in the widget",
      "Chat alerts": "Slack or Discord. None on Free, one integration on Starter, all on Pro",
      "Jira and Linear": "Linear, from Starter",
      "API and webhooks": "An API on every plan. Webhooks on Pro",
      "Coding agents": "An MCP server with 109 tools, on every plan. 10 calls a minute on Free",
      "Custom domain": "From Starter",
      "What else it does": "Help center and live chat, with an AI agent that answers from your articles",
      "Source code": "Hosted service",
    },
    pricing: (
      <p>
        Both let you start free and neither charges more as more people vote. The gap opens when you want something the free plan leaves out. On UserJot, connecting Slack or Linear starts at $39 a month, and
        webhooks or hiding its badge need Pro at $119 a month. On YouAsked, alerts, GitHub and webhooks are free, and hiding the badge starts at {month("solo")} a month. UserJot&rsquo;s paid plans
        include unlimited admins; YouAsked&rsquo;s go from {PLANS.solo.members} to {PLANS.studio.members}.
      </p>
    ),
    rivalBetter: [
      "Two admins and two boards on the free plan, and unlimited admins on every paid one. YouAsked’s free plan is one person and one app.",
      "A help center and live chat with an AI agent, included from the free plan.",
      "Voters get an email when a request is planned or in progress, not only when it ships.",
      "An MCP server that also covers the help center, changelog and support chats.",
      "Linear, and a custom domain.",
    ],
    usBetter: [
      "SDKs for iOS, Android and React Native, all on the same board as your website.",
      "Telegram, Slack and Discord alerts, GitHub and signed webhooks on the free plan.",
      "Your coding agent sets it up with one command, and “closes YA-12” in a commit tells everyone who asked.",
      "Hiding the badge costs $9 a month, not $119.",
      "A server you can read and run for your own apps.",
    ],
    faq: [
      {
        q: "Which has the better free plan, UserJot or YouAsked?",
        a: "Neither limits users, requests or votes, and both show a small credit line until you pay. UserJot’s adds a second admin, a second board, a small help center and 100 answered chats a month. YouAsked’s adds iOS, Android and React Native SDKs, alerts in Telegram, Slack and Discord, GitHub and webhooks.",
      },
      {
        q: "Is YouAsked a good UserJot alternative?",
        a: "If feature requests are the job and your users are inside a web or mobile app, yes. If you also want a help center and live chat, or several people signing in for free, UserJot fits better.",
      },
    ],
    moving: "Yes. UserJot exports your posts to a CSV file on every plan, and YouAsked imports CSV files from the dashboard settings, vote counts included. Earlier voters come over as a number, so they won’t hear when you ship.",
    sources: [
      ["UserJot pricing", "https://userjot.com/pricing"],
      ["UserJot plans and limits", "https://feedback.userjot.com/help/articles/plans-and-pricing-guide"],
      ["Identifying users", "https://feedback.userjot.com/help/articles/identify-users"],
      ["Swift SDK", "https://feedback.userjot.com/help/articles/swift-sdk-overview"],
      ["Emails to voters", "https://feedback.userjot.com/help/articles/notify-subscribers"],
      ["MCP server", "https://feedback.userjot.com/help/articles/mcp-overview"],
    ],
    checked: TODAY,
  },
  {
    slug: "nolt",
    name: "Nolt",
    title: "Nolt alternative: YouAsked vs Nolt pricing and features",
    description:
      "Nolt is a hosted feedback board from $29 a month billed yearly. YouAsked puts requests inside your web, iOS and Android app, free for one app. Compared in December 2026.",
    lede: "Nolt is a clean hosted feedback board with unlimited admins. YouAsked puts the requests inside your app, on web and mobile. Here is where each wins.",
    short: [
      "you want a hosted board for a web product, unlimited admins, several boards, or Jira and Linear.",
      "your users are in a mobile or web app and you want them to ask and vote right there, for less, and hear when it ships.",
    ],
    answers: {
      "Free plan": "No. A 10-day trial of Pro, no card",
      Price: "Essential $39 and Pro $89 a month, or $29 and $69 billed yearly. Enterprise on request",
      "What you pay for": "Boards: 1 on Essential, 5 on Pro. Unlimited users and admins",
      "Where people ask": "A public board, and a pop-up widget, iframe or button on your website",
      "Mobile apps": "We found no mobile SDK in its docs",
      "Knowing who asked": "Single sign-on",
      "Telling people it shipped": "Emails as posts move along the roadmap. Finished posts can go to the changelog",
      "Chat alerts": "Slack and Discord from Essential, Microsoft Teams on Pro",
      "Jira and Linear": "Both, on Pro. GitHub and Trello from Essential",
      "API and webhooks": "A GraphQL API, and webhooks marked preview",
      "Coding agents": "An MCP server",
      "Source code": "Hosted service",
    },
    pricing: (
      <p>
        Neither charges more as more people vote. Nolt&rsquo;s plans start at $29 a month on yearly billing and are sized by boards, with unlimited admins. YouAsked&rsquo;s
        are sized by apps and teammates, start free, and cost {yearly("solo")} a month billed yearly for Solo.
      </p>
    ),
    rivalBetter: [
      "Unlimited admins on every plan, and up to 5 boards on Pro.",
      "Voters get an email as a post moves along the roadmap, not only when it ships.",
      "Jira, Linear, Intercom and Microsoft Teams on Pro.",
      "A board you can use on its own, without adding anything to your app.",
    ],
    usBetter: [
      "One live app is free for good. Nolt has a 10-day trial.",
      "SDKs for iOS, Android and React Native, so people ask inside your app.",
      "Telegram with buttons, and “closes YA-12” in a commit ships a request and tells everyone who asked.",
      "Signed webhooks for each person, so you can send your own push notification when you reply or ship.",
    ],
    faq: [
      {
        q: "Is YouAsked a good Nolt alternative?",
        a: "If your users live in a mobile or web app and you want them to ask and vote inside it, yes. If you want a standalone board with unlimited admins and Jira or Linear, Nolt fits better.",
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
      "Upvoty is a feedback board from $15 a month that tells voters about every status change. YouAsked puts requests inside web, iOS and Android apps, free for one app. Compared in December 2026.",
    lede: "Upvoty is an affordable board with a roadmap and changelog, and it tells voters about every status change. YouAsked lives inside your app, on web and mobile. Here is where each wins.",
    short: [
      "you want a low-cost public board with unlimited boards, voter emails on each status, and Jira or Linear.",
      "you want people to ask inside your mobile or web app, with an API, webhooks and MCP on every plan.",
    ],
    answers: {
      "Free plan": "No. A 14-day trial, no card",
      Price: "Power $15, Super $25 and Hyper $49 a month, 10% less billed yearly. Enterprise on request",
      "What you pay for": "Features and projects: 1 project on Power and Super, unlimited on Hyper. Unlimited boards and users",
      "Hiding its badge": "From Super, $25 a month",
      "Where people ask": "A public portal, and a floating, button or link widget on your website",
      "Mobile apps": "We found no mobile SDK in its docs",
      "Knowing who asked": "Single sign-on, on Hyper",
      "Telling people it shipped": "By email and in the app when a post moves to Planned, In Progress or Shipped",
      "Chat alerts": "Slack, Microsoft Teams and Discord, from Super",
      "Jira and Linear": "Both, from Super",
      "API and webhooks": "Both, on Hyper",
      "Coding agents": "An MCP server, on Hyper",
      "Custom domain": "On every plan",
      "Source code": "Hosted service",
    },
    pricing: (
      <p>
        Upvoty&rsquo;s entry plan costs more than YouAsked&rsquo;s Solo but covers unlimited boards. The features developers tend to want start higher up: the changelog and integrations on Super at $25,
        and the API, webhooks and MCP on Hyper at $49. On YouAsked those are on every plan, the free one included.
      </p>
    ),
    rivalBetter: [
      "Voters hear about every status change (Planned, In Progress, Shipped), not only when it ships.",
      "Unlimited boards, and a custom domain on every plan.",
      "Jira, Linear, HubSpot and Intercom.",
    ],
    usBetter: [
      "One live app is free for good. Upvoty has a 14-day trial.",
      "SDKs for iOS, Android and React Native, with entry points inside your app.",
      "API, webhooks and MCP on every plan, not only the top one.",
      "Telegram with buttons, and shipping from a commit with “closes YA-12”.",
      "A server you can read and run for your own apps.",
    ],
    faq: [
      {
        q: "Is YouAsked a good Upvoty alternative?",
        a: "If you want requests inside a mobile or web app and agent tools without the top plan, yes. If you want unlimited boards, voter emails on every status change and Jira or Linear, Upvoty fits better.",
      },
    ],
    sources: [
      ["Upvoty pricing", "https://upvoty.com/pricing"],
      ["Upvoty widget", "https://upvoty.com/features/feedback-widget"],
      ["Upvoty voter notifications", "https://upvoty.com/features/auto-notify-voters"],
      ["Upvoty integrations", "https://upvoty.com/features/integrations"],
    ],
    checked: TODAY,
  },
  {
    slug: "frill",
    name: "Frill",
    title: "Frill alternative: YouAsked vs Frill pricing and features",
    description:
      "Frill combines ideas, a roadmap, announcements and surveys inside web apps, from $25 a month. YouAsked does feature requests on web, iOS and Android, free for one app. Compared in December 2026.",
    lede: "Frill is a polished web product for ideas, roadmaps, announcements and surveys. YouAsked is narrower: feature requests inside your app, on web and mobile. Here is where each wins.",
    short: [
      "you want ideas, a roadmap, announcements and surveys inside one web app, with unlimited teammates.",
      "you want requests inside a mobile or web app, a lower price, and an agent that can reply and ship.",
    ],
    answers: {
      "Free plan": "No. A 14-day trial, no card",
      Price: "Startup $25, Business $49, Growth $149 and Enterprise $349 a month",
      "What you pay for": "Features. Unlimited users and teammates. Startup stops at 50 active ideas",
      "Hiding its badge": "With white labeling: part of Growth, an add-on below it",
      "Where people ask": "A public board, and a widget inside your web app: popover, modal, sidebar or inline",
      "Mobile apps": "We found no mobile SDK in its docs",
      "Knowing who asked": "Single sign-on, which the widget picks up from your app",
      "Telling people it shipped": "Moving an idea to Shipped emails every voter",
      "Chat alerts": "Slack",
      "Jira and Linear": "Both, with Trello, Asana, Intercom, Zendesk and more",
      "API and webhooks": "Both",
      "Coding agents": "An MCP server with 10 tools that reads and doesn’t change anything",
      "What else it does": "Announcements and surveys (NPS, CSAT and polls)",
      "Source code": "Hosted service",
    },
    pricing: (
      <p>
        Frill&rsquo;s Startup plan at $25 a month stops at 50 active ideas; unlimited ideas start on Business at $49. YouAsked has no cap on requests on any plan, and one app is free. Frill
        includes unlimited teammates, where YouAsked caps them by plan.
      </p>
    ),
    rivalBetter: [
      "Surveys and announcements alongside ideas and the roadmap.",
      "Unlimited teammates on every plan.",
      "More support tools: Jira, Linear, Intercom, Zendesk, Help Scout.",
    ],
    usBetter: [
      "One live app is free for good. Frill has a 14-day trial.",
      "SDKs for iOS, Android and React Native, as well as the web.",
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
      "WishKit is a SwiftUI feature request SDK for Apple platforms, with a web script. YouAsked covers iOS, Android, React Native and the web on one board. Free plans and prices compared, December 2026.",
    lede: "WishKit is a well-made SwiftUI board for Apple apps, with a web script and a free plan. YouAsked puts the same requests on iOS, Android, React Native and the web. Here is where each wins.",
    short: [
      "you only ship on Apple platforms, or you want macOS, visionOS, watchOS or tvOS.",
      "your app is also on Android, you support iOS 15, or you want GitHub, Telegram and an agent that can ship.",
    ],
    answers: {
      "Free plan": "Yes, for good: 1 project. It shows you the first 5 requests and 5 chats",
      Price: "Premium $15 and Enterprise $39 a month, or $12.50 and $32.50 billed yearly",
      "What you pay for": "Projects: 1 on Free, 2 on Premium, unlimited on Enterprise. Unlimited users",
      "Hiding its badge": "From Premium, $15 a month",
      "Where people ask": "Inside your Apple app, or on your website with a script",
      "Mobile apps": "SwiftUI for iOS 16+, macOS 13+, visionOS, watchOS 10+ and tvOS 17+. We found no Android, React Native or Flutter SDK",
      "Telling people it shipped": "Emails voters, from Premium",
      "Coding agents": "An MCP server that reads requests. The first 5 on Free",
      "What else it does": "One-to-one chat with your users, and reading and answering App Store reviews",
      "Source code": "The iOS SDK is MIT. The service is hosted",
    },
    ours: {
      "Mobile apps": "SwiftUI for iOS 15+ (iOS only), Compose for Android (API 24+), React Native and Expo",
      "What else it does": "Private mode, for one-to-one conversations in place of a board",
    },
    pricing: (
      <p>
        Both have a free plan, though WishKit&rsquo;s shows you only the first 5 requests while YouAsked&rsquo;s has no request or user cap. WishKit&rsquo;s Premium costs $15 a month for 2 projects; YouAsked&rsquo;s Solo costs {month("solo")} for {PLANS.solo.apps} apps. The bigger difference is reach: one YouAsked app covers
        your iOS, Android and web users on one board.
      </p>
    ),
    rivalBetter: [
      "More Apple platforms: macOS, visionOS, watchOS and tvOS.",
      "Requests grouped by what each voter pays, an in-app chat, and App Store reviews in the same place.",
    ],
    usBetter: [
      "Android, React Native and web, all on the same board as your iOS app.",
      "Every request on the free plan, not the first 5.",
      "Works on iOS 15 as well as 16 and later.",
      "GitHub (“closes YA-12”), Telegram, Slack and Discord, and signed webhooks.",
      "An MCP server that can reply and mark requests shipped.",
    ],
    faq: [
      {
        q: "Is YouAsked a good WishKit alternative?",
        a: "If your app is on more than Apple platforms, yes: one board covers iOS, Android and web. If you only ship SwiftUI apps and want macOS and visionOS support, WishKit fits better.",
      },
    ],
    sources: [
      ["WishKit pricing", "https://www.wishkit.io/pricing"],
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
      "Fider is an open-source (AGPL-3.0) feedback board you can host yourself for free. YouAsked is source-available (FSL) with in-app SDKs for web, iOS and Android. Compared in December 2026.",
    lede: "Fider is an open-source feedback board you can host yourself for free. YouAsked is source-available and built around SDKs that put requests inside your app. Here is where each wins, including the licences.",
    short: [
      "you want OSI open source, free self-hosting, or a free hosted board for a whole team.",
      "you want people to ask inside your web or mobile app, with ship notices, Telegram, GitHub and an MCP server.",
    ],
    answers: {
      "Free plan": "Yes: a hosted board for up to 250 posts, with unlimited users and teammates",
      Price: "Pro $25 a month, month to month. Free to host yourself",
      "What you pay for": "More than 250 posts, and content moderation",
      "Where people ask": "A hosted board on its own page. We found no in-app widget or SDK in its docs",
      "Mobile apps": "We found no mobile SDK in its docs",
      "API and webhooks": "Both",
      "Source code": "Open source: GNU AGPL-3.0, with Docker as the recommended way to host it",
    },
    ours: {
      "Source code": "Not OSI open source. The SDKs, CLI and MCP server are MIT. The server is FSL-1.1-MIT: you can read it and run it for your own apps on Cloudflare, but not sell it as a competing service. Each release becomes MIT after two years",
    },
    pricing: (
      <p>
        Fider costs nothing to host yourself and has a free hosted tier for a whole team, so on price alone it wins. YouAsked&rsquo;s paid plans buy more apps and teammates; the in-app SDKs, the alerts and the agent tools are on its free plan.
      </p>
    ),
    rivalBetter: [
      "OSI open source under AGPL-3.0, free to host yourself.",
      "Unlimited teammates on the free hosted plan.",
      "Regular releases: v0.42.0 came out on 2 December 2026.",
    ],
    usBetter: [
      "SDKs for iOS, Android, React Native and the web, so people ask inside your app.",
      "Everyone who asked is told in your app when you ship, by email if your app passes their address, and by webhook.",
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

export const rivalPath = (r: Rival) => r.path ?? `/alternatives/${r.slug}`;
/** The shared questions, minus any this page already answers in its own words. */
export const rivalFaq = (r: Rival) => [...r.faq, ...commonFaq(r).filter((q) => !(/free plan/.test(q.q) && r.faq.some((own) => /free plan/.test(own.q))))];

function Compare({ rival: r }: { rival: Rival }) {
  const rows = (Object.keys(US) as Question[]).filter((q) => r.answers[q] !== undefined);
  return (
    <div className="tbl-wrap">
      <table className="tbl tbl-vs" role="table">
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader">
              <span className="sr">Question</span>
            </th>
            <th scope="col" role="columnheader">
              {r.name}
            </th>
            <th scope="col" role="columnheader">
              YouAsked
            </th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((q) => (
            <tr key={q} role="row">
              <th scope="row" role="rowheader">
                {q}
              </th>
              <td role="cell" data-l={r.name}>
                {r.answers[q]}
              </td>
              <td role="cell" data-l="YouAsked">
                {r.ours?.[q] ?? US[q]}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Lists({ rival: r }: { rival: Rival }) {
  return (
    <div className="vs-lists">
      <div className="vs-card">
        <h3>Where {r.name} is better</h3>
        <ul>
          {r.rivalBetter.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
      </div>
      <div className="vs-card us">
        <h3>Where YouAsked is better</h3>
        <ul>
          {r.usBetter.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function RivalPage({ rival: r }: { rival: Rival }) {
  return (
    <>
      <PageHead path={rivalPath(r)} eyebrow={`${r.name} alternative`} title={`YouAsked vs ${r.name}`} lede={r.lede} />
      <div className="wrap narrow-doc">
        <Prose>
          <p className="fine">
            Last checked: <time dateTime={checkedFor(r).iso}>{checkedFor(r).text}</time>, on {r.name}&rsquo;s own pages, listed under <a href="#sources">Sources</a>. Prices change, so check them before you decide.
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

          <TryIt live>
            {r.imports ? (
              <>
                Already on {r.name}? Import your requests and vote counts, free on every plan. The export doesn&rsquo;t say who voted, so earlier voters won&rsquo;t hear when you ship.
              </>
            ) : undefined}
          </TryIt>

          <h2>Side by side</h2>
          <Compare rival={r} />

          <h2>The pricing difference</h2>
          {r.pricing}

          <Lists rival={r} />

          <Callout title="What YouAsked doesn’t do yet">
            No Jira or Linear, no custom domain for the public board, no single sign-on for your team, and no help center or live chat. Teams stop at {PLANS.studio.members} people. If you need one of those today,{" "}
            <a href="/alternatives#choose">see which tools have it</a>. YouAsked is also new: it came out in October 2026 and is still in beta.
          </Callout>

          <h2>Questions</h2>
          <FaqList items={rivalFaq(r)} />

          <h2 id="sources">Sources</h2>
          <ul>
            {r.sources.map(([label, url]) => (
              <li key={url}>
                <a href={url} rel="nofollow noopener">
                  {label}
                </a>
              </li>
            ))}
          </ul>

          <TryIt title="See it in your own app" />
          <p>
            Or read the <a href="/pricing">pricing</a>, the <a href="/docs">docs</a> and <a href="/alternatives">every comparison</a>.
          </p>
        </Prose>
      </div>
    </>
  );
}
