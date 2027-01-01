import { PageHead, Prose } from "./Page";

type Entry = { date: string; title: string; body: string; tags: string[] };

// Newest first.
export const ENTRIES: Entry[] = [
  {
    date: "2027-01-01",
    title: "You hear about the first request, even without alerts",
    body: "When somebody writes in your live app and you haven't connected Telegram, Slack, Discord or a webhook, we now email you. It's one email for each app, with what they wrote and a button to answer. On iPhone and Android, version 0.4.2 has buttons and links you can read on every accent colour, in light and dark. The iPhone and React Native packages also have their own small GitHub projects now, youasked-ios and youasked-react-native.",
    tags: ["New", "iOS", "Android"],
  },
  {
    date: "2026-12-26",
    title: "Signed-in people are recognised straight away",
    body: "On a website that calls identify() right after init(), or waits for it with data-wait-for-user, people could still show up without a name. Now you see who asked from the first moment, and can write back. The script tag also loads with async, so your page never waits for ours. Tags you already have keep working. When somebody opens your app without a connection, the card of requests no longer sits there loading: it keeps its button, and fills itself once they're back. And the notes npx youasked init leaves for your coding agent now say it plainly: no reply goes out before you've said yes to the words. In @youasked/js 0.7.3, @youasked/react 0.14.3, @youasked/react-native 0.4.4 and youasked 0.5.1.",
    tags: ["Fixed", "Web", "Agents"],
  },
  {
    date: "2026-12-25",
    title: "One command, whatever your site is made with",
    body: "npx youasked init now sets up Django, Rails, Laravel, Phoenix, Symfony, ASP.NET, Flask, FastAPI, Express, Spring Boot, Go, PHP, WordPress themes, Jekyll, Hugo, Eleventy and plain HTML, with one line in the page your others are built from. Expo, Vue, Svelte, Angular, Nuxt, Astro and TanStack Start are done for you as well, and so is a SwiftUI app, Swift package and all. When your server writes the page, it can say who's signed in right in that line, and the docs have the code for each. The publishable key now goes in the code, so a deploy works without setting anything. Sites that swap pages without reloading, like Turbo, Livewire and htmx, never get a second widget or lose the first.",
    tags: ["New", "Web"],
  },
  {
    date: "2026-12-25",
    title: "Set it up from the chat",
    body: "Found YouAsked inside Claude or ChatGPT? Connect it and say \u201cAdd a way for people to ask for features in my app.\u201d It makes the app in your account and gives you the code for Next.js, React, any website, Expo, React Native, SwiftUI or Jetpack Compose. Ask \u201cIs it working?\u201d and it tells you whether your app has been opened with YouAsked in it, and whether the first request has arrived.",
    tags: ["New", "Agents"],
  },
  {
    date: "2026-12-25",
    title: "Everyone who asked is told, however many there are",
    body: "Ship something hundreds of people voted for, and each of them you've given us an email for gets the news, spread over a few days if the list is long. If the mail service has a bad moment, we try again instead of losing anyone. Signing in is kinder too: cancel at Google, or open an old link, and you still end up where you were going.",
    tags: ["Improved"],
  },
  {
    date: "2026-12-25",
    title: "The widget takes after your app",
    body: "Light or dark now follows how your page really looks, however it's built and whatever colour format it uses, so a visitor with a dark system no longer gets a dark sheet on a light app. It reads your main colour from Bootstrap, Mantine, DaisyUI, Nuxt UI, Vuetify and other themes as well as shadcn/ui, and npx youasked init finds the colour your buttons use everywhere else. Links stay readable in any brand colour. Without a key you get sample requests on localhost and nothing on a live site, so a forgotten key never leaves people with a button that does nothing. In @youasked/react 0.14.2, @youasked/js 0.7.2 and @youasked/react-native 0.4.3.",
    tags: ["Improved", "Web", "React Native"],
  },
  {
    date: "2026-12-25",
    title: "The installer shows you first, and wires up sign-in",
    body: "npx youasked init now recognises Supabase, Clerk, Better Auth and Auth.js, and writes the route that tells YouAsked who is signed in. Someone who signs in without a page load is recognised as soon as they open the widget. Add --dry-run to see exactly what it would send and change, or --keys-only to wire it up yourself. npx youasked doctor --send checks everything with a real test request, then removes it. Made your app on the website first? Your browser hands over its secret key with one tap, so nobody pastes it into a chat. The install guide is now an ordinary page at youasked.dev/install, so any assistant can read it.",
    tags: ["Improved", "Agents"],
  },
  {
    date: "2026-12-23",
    title: "Run it all from your coding agent",
    body: "Ask Claude, ChatGPT, Codex or Cursor \u201cAnything I should know?\u201d and it tells you what people wrote, across all your apps, and looks at the screenshots they sent. It shows you the exact words of a reply and sends it when you say yes. Run npx youasked watch in your project and Claude Code looks through your code for the likely cause as each message arrives. After a fix, YouAsked can ask the person whether it works for them now.",
    tags: ["New", "Agents"],
  },
  {
    date: "2026-12-23",
    title: "The widget speaks your users' language",
    body: "Every word in the web widget can be replaced, so it can be in any language, with the right plurals, dates and times. Your coding agent can translate the whole list in one go. Pictures people send now load without making the chat jump. In @youasked/react 0.14.1 and @youasked/js 0.7.1.",
    tags: ["New", "Web"],
  },
  {
    date: "2026-12-21",
    title: "A free plan: your first app is live for free",
    body: "One live app is now free for good, with unlimited users and votes, alerts, the public board, MCP and shipping with a commit. It shows a small \u201cFeedback by YouAsked\u201d line. Solo is now 3 apps and 2 teammates with the line removable, and Pro is 10 apps. Prices stay the same.",
    tags: ["Pricing"],
  },
  {
    date: "2026-12-14",
    title: "Pay once: lifetime licences",
    body: "Rather not subscribe? Solo is $99 and Pro is $199, paid once, with every update to the plan's features. Heard elsewhere stays on monthly and yearly plans, because every scan costs us money, and Studio stays monthly or yearly. We're selling 150 licences. If YouAsked ever shuts down, lifetime owners get a year's notice, an export, and the server's source to run themselves. Founding prices are closed to new subscribers.",
    tags: ["Pricing"],
  },
  {
    date: "2026-11-24",
    title: "Replies keep their line breaks and links",
    body: "Your replies show in the app the way you wrote them: line breaks stay, and links can be tapped. Sent something with a typo? Click Edit next to your reply in the dashboard. They see the new text, and nobody is told twice. In @youasked/react 0.11.0 and @youasked/js 0.5.0.",
    tags: ["Improved", "Web"],
  },
  {
    date: "2026-11-24",
    title: "Webhooks to your server",
    body: "Reach people your own way. Add your server under Integrations and YouAsked sends it a signed event when you reply to someone or ship what they asked for, naming them by the id you gave YouAsked. Send a push, an email or a chat message from there. Failed deliveries are retried for about two days, with a log and Resend in the dashboard.",
    tags: ["New", "Integrations"],
  },
  {
    date: "2026-11-19",
    title: "A message from you, not a pop-up",
    body: "The occasional prompt in the corner is now a message from you: your photo, your name and a line you wrote, with a reply box under it, like a text. Tapping it opens the chat, where your welcome note says who you are and how quickly you reply. Set it up under Your message in the dashboard, with a live preview as you type, or with the persona prop. In @youasked/react 0.9.0 and @youasked/js 0.3.0.",
    tags: ["New", "Web"],
  },
  {
    date: "2026-11-07",
    title: "“Show us” stays clear of your tab bar",
    body: "The bars you use while showing us something now sit above your app's bottom bar, using the same offset as the launcher. Drag either bar anywhere if it covers something you need, and the bar fades while you draw a box. In @youasked/react 0.7.4 and @youasked/js 0.1.3.",
    tags: ["Improved", "Web"],
  },
  {
    date: "2026-11-06",
    title: "“Show us” scrolls on phones",
    body: "On a phone, the page now scrolls while you go to what you want to show, instead of staying stuck where the sheet was opened. In @youasked/react 0.7.3 and @youasked/js 0.1.2.",
    tags: ["Fixed", "Web"],
  },
  {
    date: "2026-11-05",
    title: "Hand a request to Copilot, Claude or Cursor",
    body: "Build it now sends a request straight to a coding agent. Assign it to GitHub Copilot's coding agent, ask @claude on the GitHub issue for the Claude Code GitHub Action, or open Cursor with the prompt filled in. Copilot and @claude are buttons in Telegram too. The agent opens a pull request, and merging it ships the request and tells everyone who asked.",
    tags: ["New", "Agents"],
  },
  {
    date: "2026-11-05",
    title: "“Show us” lets you go to the right screen first",
    body: "Tapping “Show us” now puts a small bar over your app instead of freezing the page: go to the screen, scroll or open the menu you mean, then tap Capture and circle it. The widget also ignores your site's own element styles (section, list, heading and input rules), so it looks the same on any page.",
    tags: ["Improved", "Web"],
  },
  {
    date: "2026-11-09",
    title: "Lower prices, a site menu and plainer plan descriptions",
    body: "Solo is now $9 a month, Pro $18 and Studio $39 (founding prices $6, $12 and $24), and yearly is still four months free. Every plan bullet now says in one line what it does, the comparison table explains each row, and the site has a menu on phones and desktop that jumps straight to pricing, docs, FAQ and contact.",
    tags: ["Pricing", "Web"],
  },
  {
    date: "2026-11-05",
    title: "Yearly is now four months free",
    body: "Yearly plans cost about a third less than paying monthly. The pricing shows what you're billed each year and what you save.",
    tags: ["Pricing"],
  },
  {
    date: "2026-11-04",
    title: "Native iOS and Android, and any website",
    body: "YouAsked now has a SwiftUI SDK for iOS (Swift Package Manager), a Jetpack Compose SDK for Android (JitPack), and @youasked/js for websites that aren't React: Vue, Svelte, Angular, Nuxt, Astro, plain HTML and no-code builders, as a script tag or ES module. Same sheet, votes, in-app notices and occasional prompt everywhere, on one board. npx youasked init picks the right one.",
    tags: ["New", "iOS", "Android", "Web"],
  },
  {
    date: "2026-11-04",
    title: "Button corners, separately from cards",
    body: "appearance now takes buttonRadius for buttons, the ask bar, the composer and chips: a number, any CSS length, or \"pill\". radius keeps shaping cards, rows and the sheet. Both work in React and React Native (@youasked/react 0.7.0, @youasked/react-native 0.2.0).",
    tags: ["New", "Theming"],
  },
  {
    date: "2026-11-04",
    title: "The occasional prompt, and fixes for the Android keyboard",
    body: "A small “Got an idea?” card invites people to share, at most once a week by default, after 30 seconds of use and never on a first visit. Set how often in the dashboard. On Android the React Native sheet now sits right on the keyboard.",
    tags: ["New", "React Native"],
  },
  {
    date: "2026-11-03",
    title: "Public boards, roadmaps and changelogs",
    body: "Any app can turn on a public board at youasked.dev/your-app, with tabs for top requests, the roadmap and a changelog. Pages are rendered on the server so search engines can read them. Public pages show titles, votes, statuses and ship notes, and never emails or request text.",
    tags: ["New", "Public board"],
  },
  {
    date: "2026-11-03",
    title: "“You asked, it's live” share cards",
    body: "Every shipped request has a share page and a 1200 by 630 image to post, showing the request, how many people asked and where it's live. They work even when the board is private.",
    tags: ["New", "Share"],
  },
  {
    date: "2026-11-03",
    title: "Public boards, roadmaps and changelogs",
    body: "Any app can turn on a public board at youasked.dev/your-app, with tabs for top requests, the roadmap and a changelog. Pages are rendered on the server so search engines can read them. Public pages show titles, votes, statuses and ship notes, and never emails or request text.",
    tags: ["New", "Public board"],
  },
  {
    date: "2026-11-03",
    title: "“You asked, it's live” share cards",
    body: "Every shipped request has a share page and a 1200 by 630 image to post, showing the request, how many people asked and where it's live. They work even when the board is private.",
    tags: ["New", "Share"],
  },
  {
    date: "2026-11-03",
    title: "Pricing: Solo, Pro and Studio",
    body: "Flat plans with unlimited end users and votes, monthly or yearly with two months free. Founding prices are locked for the first 100 paying workspaces. There is no free tier: until you subscribe, an app runs in test mode and answers only from localhost, and every plan has a 14-day money-back guarantee.",
    tags: ["Pricing"],
  },
  {
    date: "2026-11-03",
    title: "YouAsked moves to youasked.dev",
    body: "The site now lives at youasked.dev, with docs, an MCP page and honest comparisons with Canny and Featurebase. The API is at api.youasked.dev. Existing installs on the old workers.dev addresses keep working.",
    tags: ["Site"],
  },
  {
    date: "2026-10",
    title: "Beta: widget, CLI and MCP server",
    body: "@youasked/react, the youasked setup command and @youasked/mcp are on npm. People ask and vote inside your app, you hear it on Telegram, Slack or Discord, and “closes YA-12” in a commit ships a request and tells everyone who asked.",
    tags: ["Beta", "npm"],
  },
];

export function ChangelogPage() {
  return (
    <>
      <PageHead
        path="/changelog"
        eyebrow="Changelog"
        title="What's new in YouAsked"
        lede="What we shipped, newest first. Yes, we use YouAsked to tell you when we ship."
      />
      <div className="wrap narrow-doc">
        <ol className="log">
          {ENTRIES.map((e) => (
            <li key={e.title} className="log-item">
              <time dateTime={e.date}>{formatDate(e.date)}</time>
              <div>
                <h2 className="h3">{e.title}</h2>
                <p>{e.body}</p>
                <span className="log-tags">
                  {e.tags.map((t) => (
                    <span key={t}>{t}</span>
                  ))}
                </span>
              </div>
            </li>
          ))}
        </ol>
        <Prose>
          <p>
            What people have asked us for is on <a href="/youasked">our own board</a>.
          </p>
        </Prose>
      </div>
    </>
  );
}

function formatDate(d: string) {
  const [y, m, day] = d.split("-").map(Number);
  const month = new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-GB", { month: "long", timeZone: "UTC" });
  return day ? `${day} ${month} ${y}` : `${month} ${y}`;
}
