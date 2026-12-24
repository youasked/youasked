// Every docs page: its URL, where it sits in the sidebar, its search-result title and description,
// and the Markdown file that holds its content (src/docs/pages/<slug>.md). The same Markdown is served
// at /docs/<slug>.md, concatenated into /llms-full.txt and offered by "Copy page as Markdown".

import type { PlatformKey } from "../platform-logos";

export type DocGroup = "Start" | "SDKs" | "Guides" | "Reference";

export type DocPage = {
  /** URL under /docs, and the Markdown file name. "" is the hub at /docs. */
  slug: string;
  /** Sidebar label. */
  nav: string;
  group: DocGroup;
  /** The page's h1. */
  title: string;
  /** <title> for search results. */
  seoTitle: string;
  description: string;
  /** One line under the h1. */
  lede: string;
  /** Platform logo key from platform-logos.ts, for SDK pages. */
  platform?: PlatformKey;
  /** Quickstart pages also get HowTo structured data, one step per h2. */
  howTo?: boolean;
};

export const DOC_GROUPS: DocGroup[] = ["Start", "SDKs", "Guides", "Reference"];

export const DOCS: DocPage[] = [
  {
    slug: "",
    nav: "Overview",
    group: "Start",
    title: "YouAsked docs",
    seoTitle: "YouAsked docs: in-app feature requests for React, React Native, iOS and Android",
    description:
      "Add in-app feature requests and voting to a Next.js, React, Expo, React Native, SwiftUI, Jetpack Compose or plain web app. Quickstarts, identity, webhooks, API and MCP.",
    lede: "Feature requests and voting inside your app, a ping on your phone, and a note to everyone who asked when you ship. Pick your platform to start.",
  },
  {
    slug: "install",
    nav: "Install",
    group: "Start",
    title: "Install YouAsked",
    seoTitle: "Install YouAsked: add feature requests to your app in one command",
    description:
      "npx youasked init adds feature requests and voting to a Next.js, React, Expo, Django, Rails, Laravel or plain HTML app. What it sends, what it changes, and a guide your coding agent can follow.",
    lede: "One command adds feature requests to your app. Below it is the full guide, written so Claude Code, Codex or Cursor can follow it from start to finish.",
  },
  {
    slug: "test-mode",
    nav: "Test mode",
    group: "Start",
    title: "Test mode",
    seoTitle: "Test mode: unclaimed and extra apps on localhost and dev builds | YouAsked docs",
    description:
      "How YouAsked test mode works for unclaimed and extra apps: localhost and development builds only, the first 25 people, the test_mode and origin_not_allowed errors, and going live free.",
    lede: "Try YouAsked on localhost and in development builds, then turn it on for everyone. Your first app is free, and your code stays the same.",
  },
  {
    slug: "nextjs",
    nav: "Next.js",
    group: "SDKs",
    title: "Next.js",
    seoTitle: "Add feature requests to a Next.js app (App Router and Pages Router) | YouAsked",
    description:
      "Add an in-app feature request widget with voting to Next.js in 5 minutes: install @youasked/react, wrap the root layout, sign users in a route handler.",
    lede: "Add feature requests with voting to a Next.js app, App Router or Pages Router, in about five minutes.",
    platform: "nextdotjs",
    howTo: true,
  },
  {
    slug: "react",
    nav: "React",
    group: "SDKs",
    title: "React (Vite, Remix, Create React App)",
    seoTitle: "React feature request widget for Vite, Remix and CRA | YouAsked docs",
    description:
      "Add in-app feature requests and voting to a React app built with Vite, Remix or Create React App using @youasked/react. Install, wrap, check, sign users.",
    lede: "One provider near the root of your React app gives you a launcher, a chat-style sheet and voting.",
    platform: "react",
    howTo: true,
  },
  {
    slug: "expo",
    nav: "Expo",
    group: "SDKs",
    title: "Expo",
    seoTitle: "In-app feature requests for Expo (Expo Router, Expo Go) | YouAsked docs",
    description:
      "Add a native feature request sheet with voting to an Expo app. Works in Expo Go with no native modules. Expo Router layout, env vars, dev builds and identity.",
    lede: "A native bottom sheet for feature requests in your Expo app. No native modules, so it runs in Expo Go.",
    platform: "expo",
    howTo: true,
  },
  {
    slug: "react-native",
    nav: "React Native",
    group: "SDKs",
    title: "React Native",
    seoTitle: "React Native feature request SDK (in-app feedback and voting) | YouAsked docs",
    description:
      "Add in-app feature requests and voting to a bare React Native app with @youasked/react-native: native views, swipe-to-close sheet, haptics, signed users.",
    lede: "Feature requests in a bare React Native app, drawn with native views and no required native dependencies.",
    platform: "react",
    howTo: true,
  },
  {
    slug: "ios",
    nav: "iOS (SwiftUI)",
    group: "SDKs",
    title: "iOS: Swift and SwiftUI",
    seoTitle: "SwiftUI feature request SDK: in-app feature voting for iOS | YouAsked docs",
    description:
      "Add in-app feature requests and voting to an iOS app with the YouAsked Swift package: SwiftUI sheet, iOS 15+, no dependencies. Install with SPM, configure, identify.",
    lede: "A native SwiftUI sheet for feature requests and voting. iOS 15 and up, no third-party dependencies.",
    platform: "swift",
    howTo: true,
  },
  {
    slug: "android",
    nav: "Android (Compose)",
    group: "SDKs",
    title: "Android: Kotlin and Jetpack Compose",
    seoTitle: "Android Jetpack Compose feature request SDK (in-app feedback) | YouAsked docs",
    description:
      "Add in-app feature requests and voting to an Android app with Jetpack Compose: JitPack dependency, Material 3 sheet, API 24+, signed users and theming.",
    lede: "A Material 3 bottom sheet for feature requests and voting, for Jetpack Compose apps on Android 7 and up.",
    platform: "android",
    howTo: true,
  },
  {
    slug: "web",
    nav: "Any website",
    group: "SDKs",
    title: "Any website: Django, Rails, Laravel, Vue, plain HTML",
    seoTitle: "Feature request widget for Django, Rails, Laravel, Vue and HTML | YouAsked docs",
    description:
      "Add a feature request widget with voting to any website, with one command or one script tag: Django, Rails, Laravel, PHP, WordPress, Vue, Svelte, Angular and plain HTML.",
    lede: "One command puts the widget in your site, whatever it's made with. Or paste one script tag yourself.",
    platform: "html5",
    howTo: true,
  },
  {
    slug: "entry-points",
    nav: "Entry points",
    group: "Guides",
    title: "Entry points",
    seoTitle: "Feature request entry points: launcher, ask bar, cards, buttons | YouAsked docs",
    description:
      "Every way people can ask in your app, per platform: the floating launcher, AskBar, FeatureCard, RequestButton, AskAbout, AskForIt, FeatureBoard, and opening from code.",
    lede: "Where people ask. Every entry point opens the same chat-style sheet.",
  },
  {
    slug: "identity",
    nav: "Identify users",
    group: "Guides",
    title: "Identify your users",
    seoTitle: "Sign users with HMAC so nobody votes as someone else | YouAsked docs",
    description:
      "Sign your users' IDs on your server (HMAC-SHA256) and pass them to YouAsked. Ready-made code for Next.js, Django, Rails, Laravel, Flask, Phoenix, Express, PHP and phone apps.",
    lede: "Sign each user's ID on your server so votes and requests belong to real accounts.",
  },
  {
    slug: "theming",
    nav: "Theming and messages",
    group: "Guides",
    title: "Theming and messages",
    seoTitle: "Theme the feature request widget to match your app | YouAsked docs",
    description:
      "Match YouAsked to your app: the themes it picks up by itself, the appearance object on every platform, dark mode, button radius, plus the message from you (persona) and nudge settings.",
    lede: "Match your colours, corners and font, and decide who the messages come from.",
  },
  {
    slug: "webhooks",
    nav: "Webhooks",
    group: "Guides",
    title: "Webhooks",
    seoTitle: "YouAsked webhooks: reply.created, request.shipped, signature verification",
    description:
      "Get a signed event when a user should hear from you: event types as TypeScript, signature verification in Node, Python, Go and Cloudflare Workers, retries and ping.",
    lede: "A signed event to your server whenever one of your users should hear something, so you can tell them your own way.",
  },
  {
    slug: "github",
    nav: "Ship from GitHub",
    group: "Guides",
    title: "Ship from a commit",
    seoTitle: "Close feature requests from a commit: closes YA-12 | YouAsked docs",
    description:
      "Connect GitHub so 'closes YA-12' in a commit or merged pull request ships the request and tells everyone who asked, and hand requests to Copilot or Claude.",
    lede: "Write closes YA-12 in a commit or merged pull request, and everyone who asked hears it shipped.",
  },
  {
    slug: "integrations",
    nav: "Telegram, Slack, Discord",
    group: "Guides",
    title: "Telegram, Slack and Discord",
    seoTitle: "Feature requests in Telegram, Slack and Discord | YouAsked docs",
    description: "Get every feature request on your phone: Telegram with reply and ship buttons, and Slack or Discord webhooks.",
    lede: "Hear about every request where you already are.",
  },
  {
    slug: "public-board",
    nav: "Public board",
    group: "Guides",
    title: "Public board",
    seoTitle: "Public feature request board, roadmap and changelog | YouAsked docs",
    description:
      "Publish your feature requests, roadmap and changelog at youasked.dev/your-app, with share pages for shipped requests. What is public and what never is.",
    lede: "Your requests, roadmap and changelog on a public page that search engines can find.",
  },
  {
    slug: "private-mode",
    nav: "Private mode",
    group: "Guides",
    title: "Private mode",
    seoTitle: "Private mode: one-to-one feature request conversations | YouAsked docs",
    description:
      "Turn the widget into private conversations with your team: nobody sees anyone else's requests, votes or comments. How replies, linking and shipping work.",
    lede: "Each person sees only their own conversations with your team, like a support chat inside your app.",
  },
  {
    slug: "guides/close-the-loop-with-commits",
    nav: "Close the loop",
    group: "Guides",
    title: "Tell users when their feature ships",
    seoTitle: "Notify users when a feature request ships, from a commit | YouAsked",
    description:
      "Close the loop on feature requests: write closes YA-12 in a commit or pull request and everyone who asked or voted is told in your app, by email or by webhook.",
    lede: "Write closes YA-12 in a commit, and everyone who asked for it hears it shipped, without you keeping a list.",
  },
  {
    slug: "guides/feature-requests-for-vibe-coded-apps",
    nav: "Vibe-coded apps",
    group: "Guides",
    title: "Feature requests for apps built with AI agents",
    seoTitle: "User feedback for apps built with Claude Code, Cursor or Codex | YouAsked",
    description:
      "Add in-app feature requests to an app built with a coding agent: one prompt to install, an MCP server so the agent reads what users ask for, and closes YA-12 to tell them it shipped.",
    lede: "Your agent installs it, reads what people ask for, builds it, and the commit tells everyone who asked.",
  },
  {
    slug: "api",
    nav: "REST API",
    group: "Reference",
    title: "REST API",
    seoTitle: "YouAsked REST API reference: auth, errors, requests, comments",
    description:
      "The YouAsked REST API: base URL, publishable and secret key auth, signed users, error codes, and every widget and admin route for requests, votes, comments and settings.",
    lede: "Everything the SDKs do, over plain HTTPS. The widget API takes your publishable key; the admin API takes your secret key.",
  },
  {
    slug: "cli",
    nav: "CLI",
    group: "Reference",
    title: "CLI",
    seoTitle: "npx youasked init, watch and doctor: the YouAsked CLI",
    description: "The youasked CLI: init sets up your project in one command, watch has your coding agent draft replies, doctor checks keys and wiring, open prints your dashboard. Every flag and what init writes.",
    lede: "Set up a project in one command and check it with another.",
  },
  {
    slug: "troubleshooting",
    nav: "Troubleshooting",
    group: "Reference",
    title: "Troubleshooting",
    seoTitle: "YouAsked troubleshooting: widget not showing, test mode, CORS, signatures",
    description:
      "Fixes for the common problems: nothing on screen, test mode on a real domain, origin_not_allowed, ready stuck false, a leaked secret key, Expo Go storage, Vue custom elements.",
    lede: "Nothing on screen, or something not quite right? Start here.",
  },
  {
    slug: "self-host",
    nav: "Self-hosting",
    group: "Reference",
    title: "Self-hosting",
    seoTitle: "Self-host YouAsked: FSL-1.1-MIT server on Cloudflare Workers | YouAsked docs",
    description: "Run the YouAsked server yourself: what the FSL-1.1-MIT licence allows, the Cloudflare Workers and D1 stack, and pointing the SDKs at your own API.",
    lede: "The server is source-available. Run it for your own apps and point the SDKs at it.",
  },
];

/** Docs live under /docs; long-form guides (slugs starting "guides/") under /guides; the install guide at /install, the address people paste to their agents. */
export const docPath = (slug: string) => (slug === "install" || slug.startsWith("guides/") ? `/${slug}` : slug ? `/docs/${slug}` : "/docs");
export const docMdPath = (slug: string) => `${docPath(slug)}.md`;
export const docBySlug = (slug: string) => DOCS.find((d) => d.slug === slug);
export const docByPath = (path: string) => DOCS.find((d) => docPath(d.slug) === path);

/** Sidebar order: grouped, in the order above. */
export const DOCS_ORDERED: DocPage[] = DOC_GROUPS.flatMap((g) => DOCS.filter((d) => d.group === g));

/** The /mcp page lives outside /docs (it ranks on its own) but belongs in the Reference group. */
export const EXTRA_NAV: Partial<Record<DocGroup, [label: string, href: string][]>> = {
  Reference: [["MCP server", "/mcp"]],
};

/** Old single-page anchors (/docs#react-native) and where that content lives now. */
export const LEGACY_ANCHORS: Record<string, string> = {
  install: "/install",
  "install-nextjs": "/docs/nextjs",
  "test-mode": "/docs/test-mode",
  "entry-points": "/docs/entry-points",
  message: "/docs/theming#message",
  "more-ways": "/docs/entry-points#more-ways",
  identity: "/docs/identity",
  theming: "/docs/theming",
  integrations: "/docs/integrations",
  webhooks: "/docs/webhooks",
  ship: "/docs/github",
  agents: "/docs/github#agents",
  "public-board": "/docs/public-board",
  "private-mode": "/docs/private-mode",
  mcp: "/mcp",
  cli: "/docs/cli",
  "react-native": "/docs/expo",
  ios: "/docs/ios",
  android: "/docs/android",
  web: "/docs/web",
  "self-host": "/docs/self-host",
};
