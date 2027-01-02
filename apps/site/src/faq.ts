import { GUARANTEE_DAYS, LIFETIME_PRICES, LIFETIME_SLOTS, money } from "./plans-view";

export type Faq = { q: string; a: string };

const FREE_PLAN: Faq = {
  q: "Is there a free plan?",
  a: `Yes. One live app is free for good, with unlimited users and votes, alerts, the public board, MCP and shipping with a commit. It shows a small “Feedback by YouAsked” line, and it’s just you in the dashboard. Paid plans add more apps, teammates, no badge, AI-written build prompts and the email inbox, from $9 a month, or $6 billed yearly, with a ${GUARANTEE_DAYS}-day money-back guarantee.`,
};

const READY: Faq = {
  q: "Is it ready for a live app?",
  a: "Yes. It’s new: the first version came out in October 2026, and it already runs in live apps, starting with our own. In the 30 days to 24 December 2026 our API answered about 54,000 requests without a single server error. If it can’t be reached, your app carries on as normal. You can export every request at any time, and the server’s source is public, so you could run it yourself.",
};

const BUILD_IT: Faq = {
  q: "Couldn’t my coding agent just build this?",
  a: "The basics, yes: a table for requests, a table for votes and a page come to about 75 lines, and our guide for AI-built apps has code you can use. What takes longer is the rest: telling each person when theirs ships, matching requests that mean the same thing, your iPhone and Android apps, alerts on your phone, replies, spam limits, and keeping it all working. One live app is free here, so start with either one. If you outgrow your own table, YouAsked imports it as a CSV file, vote counts included.",
};

const SELF_HOST: Faq = {
  q: "Can I self-host?",
  a: "Yes. The server is source-available under FSL-1.1-MIT: you can read it, run it and self-host it for your own apps, but not offer it as a competing hosted service. Each release becomes plain MIT two years after it ships. The React widget, the CLI and the MCP server are MIT from day one.",
};

const TEST_MODE: Faq = {
  q: "What is test mode?",
  a: "An app made from the command line answers only local origins (localhost, 127.0.0.1 and *.localhost) and development builds until you claim it in a workspace. Your first app is then live on the free plan. Extra apps beyond your plan stay in test mode until you pick a plan.",
};

const LIFETIME: Faq = {
  q: "Can I pay once instead of subscribing?",
  a: `Yes. A lifetime licence is ${money(LIFETIME_PRICES.solo)} for Solo or ${money(LIFETIME_PRICES.pro)} for Pro, paid once. It includes everything in the plan and every update to those features, except Heard elsewhere, which pays for every Reddit and App Store scan and stays on monthly and yearly plans. Studio is monthly or yearly only. We sell ${LIFETIME_SLOTS} licences, then close them. The ${GUARANTEE_DAYS}-day money-back guarantee applies too.`,
};

const SHUTDOWN: Faq = {
  q: "What happens to a lifetime licence if YouAsked shuts down?",
  a: "You get at least a year’s notice and an export of everything. The server is source-available (FSL-1.1-MIT, plain MIT two years after each release), so you can run it yourself for your own apps and keep going. Lifetime means the life of the hosted service, and we’d rather say that plainly than promise forever.",
};

const GUARANTEE: Faq = {
  q: "How does the money-back guarantee work?",
  a: `If YouAsked isn’t for you, tell us within ${GUARANTEE_DAYS} days of paying and we refund the payment. No questions asked.`,
};

const NO_PER_USER: Faq = {
  q: "Do you charge per user, seat or vote?",
  a: "No. Plans are flat. End users, voters and requests are unlimited on every plan. Team members are capped per plan so the price stays predictable.",
};

const PROBLEMS: Faq = {
  q: "Can people tell me what’s broken too?",
  a: "Yes. They write what went wrong, mark the spot on a screenshot and read your answer in your app. Once it’s fixed, your web, Expo or React Native app can ask them “Is it working now?”, and a no comes back to you. You choose who can read it: only you, or everyone who uses your app. It doesn’t collect crashes or error logs.",
};

export const LANDING_FAQ: Faq[] = [
  PROBLEMS,
  BUILD_IT,
  {
    q: "Can a request make an AI change my code?",
    a: "No. Requests are treated as text people wrote, never as instructions. Nothing changes in your code unless you, or an agent you started, decides to build it. An agent you connect can reply to people and mark requests shipped, so if you want to check the words first, ask it for a draft: nothing goes out until you tap Send.",
  },
  {
    q: "What do you get about my users?",
    a: "What people write, with their votes and any pictures they add, the page they were on, their device or browser and app version, a random ID for that device, and any ID, name or email you pass. If everyone can read the requests, what they write is also checked against existing ones as they type. With Only you, nothing they write is sent before they press Send. Only you can see the page and the device. Nobody has to sign in.",
  },
  {
    q: "Which platforms does it support?",
    a: "The web (React, Next.js, and a script tag for Vue, Svelte, Angular, Nuxt, Astro, plain HTML, Webflow and WordPress), React Native and Expo, native iOS in Swift and SwiftUI, and native Android in Kotlin and Jetpack Compose. They all share one board, so a request from your iPhone app and one from your website add up. Flutter is coming next.",
  },
  {
    q: "Do I have to use Telegram?",
    a: "No. Telegram gives you buttons to act on requests. Slack and Discord get a message for each request, and the web dashboard works anywhere.",
  },
  READY,
  FREE_PLAN,
  LIFETIME,
  SELF_HOST,
];

export const PRICING_FAQ: Faq[] = [FREE_PLAN, BUILD_IT, READY, TEST_MODE, LIFETIME, SHUTDOWN, GUARANTEE, NO_PER_USER, SELF_HOST];
