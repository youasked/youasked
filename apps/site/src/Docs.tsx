import { MCP_CMD, AGENT_PROMPT } from "./content";
import { Callout, Code, PageHead, Prose } from "./Page";
import { PmCode } from "./Code";

const TOC: [string, string][] = [
  ["install", "Install"],
  ["test-mode", "Test mode"],
  ["entry-points", "Entry points"],
  ["message", "A message from you"],
  ["more-ways", "More ways to ask"],
  ["identity", "Identify your users"],
  ["theming", "Theming"],
  ["integrations", "Integrations"],
  ["webhooks", "Webhooks"],
  ["ship", "Ship a request"],
  ["public-board", "Public board"],
  ["private-mode", "Private mode"],
  ["mcp", "MCP server"],
  ["cli", "CLI"],
  ["react-native", "React Native"],
  ["ios", "iOS (Swift)"],
  ["android", "Android (Kotlin)"],
  ["web", "Any website"],
  ["self-host", "Self-hosting"],
];

export function DocsPage() {
  return (
    <>
      <PageHead
        path="/docs"
        eyebrow="Docs"
        title="Add feature requests to your app"
        lede="Install YouAsked, pick where people ask, sign your users and ship from a commit. Everything here is also in plain Markdown at /install.md for your coding agent."
      />
      <div className="wrap docs-grid">
        <nav className="docs-toc" aria-label="On this page">
          {TOC.map(([id, name]) => (
            <a key={id} href={`#${id}`}>
              {name}
            </a>
          ))}
        </nav>
        <Prose className="docs-body">
          <h2 id="install">Install</h2>
          <p>
            In a React or Next.js project, run this in the project root. It finds your framework, creates the app, writes the keys to your env file and adds the components you choose.
          </p>
          <PmCode run="youasked init" />
          <p>Or let your coding agent do it. Paste this into Claude Code, Codex or Cursor:</p>
          <Code label="Prompt">{AGENT_PROMPT}</Code>

          <h3 id="install-nextjs">By hand in Next.js (App Router)</h3>
          <p>1. Install the package:</p>
          <PmCode pkgs="@youasked/react" />
          <p>2. Add your keys. Both are in the dashboard, or written for you by <code>youasked init</code>:</p>
          <Code label=".env.local" lang="env">{`NEXT_PUBLIC_YOUASKED_KEY=ya_pub_…   # publishable, safe in client code
YOUASKED_SECRET_KEY=ya_sec_…        # server only, never ship it to the browser`}</Code>
          <p>3. Make a client component for the provider:</p>
          <Code label="app/feature-requests.tsx" lang="tsx">{`"use client";
import type { ReactNode } from "react";
import { YouAsked } from "@youasked/react";

export function FeatureRequests({ children }: { children: ReactNode }) {
  return <YouAsked appKey={process.env.NEXT_PUBLIC_YOUASKED_KEY!}>{children}</YouAsked>;
}`}</Code>
          <p>4. Wrap your app with it in the root layout:</p>
          <Code label="app/layout.tsx" lang="tsx">{`import type { ReactNode } from "react";
import { FeatureRequests } from "./feature-requests";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <FeatureRequests>{children}</FeatureRequests>
      </body>
    </html>
  );
}`}</Code>
          <Callout title="You should see" tone="success">
            A round chat-bubble button in the bottom-right corner of every page when you run <code>npm run dev</code> and open <code>localhost</code>. Tap it, ask for something, and the request shows up in your dashboard at <a href="https://app.youasked.dev">app.youasked.dev</a>.
          </Callout>
          <p>Nothing there? Run the doctor in the project root. It checks the env vars, the install, that the provider is in your source and that the API accepts your keys:</p>
          <PmCode run="youasked doctor" />
          <p>
            The launcher comes from <code>trigger=&quot;floating&quot;</code>, the default. If your app has a bottom tab bar or you prefer inline entry points, pass <code>trigger=&quot;none&quot;</code> and add one of the <a href="#entry-points">entry points</a> below, otherwise nothing appears. In the Pages Router, wrap <code>{"<Component {...pageProps} />"}</code> in <code>pages/_app.tsx</code> the same way.
          </p>

          <h2 id="test-mode">Test mode</h2>
          <p>
            Until your workspace is on a paid plan, every app is in test mode. You can install it, ask for something in your own app and see the request reach you, all for free. Visitors on your real domain see nothing until you subscribe. Every plan has a 14-day money-back guarantee, see <a href="/pricing">pricing</a>.
          </p>
          <ul>
            <li>
              <b>Where it works.</b> Web pages on a local origin: <code>localhost</code>, <code>127.0.0.1</code>, <code>[::1]</code>, <code>*.localhost</code> and <code>*.local</code>. Native apps in development: React Native and Expo with <code>__DEV__</code> on, iOS debug builds and debuggable Android builds. These send an <code>x-youasked-dev: 1</code> header.
            </li>
            <li>
              <b>How many people.</b> The first 25 people who use an app in test mode. Anyone after that gets the test mode answer too.
            </li>
            <li>
              <b>Everywhere else.</b> The widget hides itself and logs one warning, for example <code>[youasked] This app is in test mode. It works on localhost and in dev builds until it&rsquo;s on a paid plan</code>. Your app keeps working.
            </li>
            <li>
              <b>Going live.</b> Pick a plan in the dashboard. Nothing changes in your code: the same keys start answering everywhere. <code>youasked doctor</code> tells you whether an app is live or in test mode.
            </li>
          </ul>
          <p>What the widget API answers when it says no. Every error is JSON like <code>{`{"error": "test_mode", "message": "…"}`}</code>:</p>
          <div className="tbl-wrap">
            <table className="tbl tbl-docs">
              <thead>
                <tr>
                  <th scope="col">Status</th>
                  <th scope="col">error</th>
                  <th scope="col">Why</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["401", "missing_key", "No publishable key was sent."],
                  ["401", "invalid_key", "The key isn't one of ours, or it belongs to a different server (apiUrl)."],
                  ["402", "test_mode", "The app isn't on a paid plan and the request didn't come from a local origin or a dev build, or 25 people have already used it in test mode."],
                  ["403", "origin_not_allowed", "You set Allowed origins in the dashboard settings and this website isn't on the list. Leave the list empty to allow any website."],
                ].map(([st, code, why]) => (
                  <tr key={code}>
                    <td>{st}</td>
                    <th scope="row">
                      <code>{code}</code>
                    </th>
                    <td>{why}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2 id="entry-points">Entry points</h2>
          <p>Choose what fits your UI. All of them open the same chat-style sheet.</p>
          <div className="tbl-wrap">
            <table className="tbl tbl-docs">
              <thead>
                <tr>
                  <th scope="col">Component</th>
                  <th scope="col">Use it for</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["<AskBar />", "A chat-style input at the top of a home screen or under an empty state"],
                  ["<FeatureCard />", "Top requests with vote buttons on a dashboard"],
                  ['<RequestButton variant="icon" />', "A round button in a header, with a badge when something ships"],
                  ['<RequestButton variant="row" />', "A row in a settings menu"],
                  ['<RequestButton variant="pill" />', "A tinted pill anywhere"],
                  ['<AskAbout topic="charts" />', "A quiet link next to a feature that asks what would make it better"],
                  ["<AskForIt query={searchText} />", "Empty search results: \u201cCan\u2019t find it? Ask for it\u201d"],
                  ["<FeatureBoard />", "The whole experience inline on a /feedback page"],
                  ['useYouAsked().open({ view: "new", draft: "Export to Excel" })', "From any button, for example a locked feature"],
                ].map(([c, u]) => (
                  <tr key={c}>
                    <th scope="row">
                      <code>{c}</code>
                    </th>
                    <td>{u}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2 id="message">A message from you</h2>
          <p>
            Now and then a message from you pops up in the corner, like a text: your photo, your name and a line you wrote, with a reply box under it. Tapping it opens the chat, where your welcome note says who you are and how quickly you reply. People write back to a person, not a form. Set it up in the dashboard under <b>Your message</b>, with a live preview as you type. It waits until someone has used your app for a while, never shows next to a reply, and backs off each time they close it.
          </p>
          <p>Or set it in code. Props win over the dashboard:</p>
          <Code label="App.tsx" lang="tsx">{`<YouAsked
  appKey="ya_pub_…"
  persona={{
    name: "Aden",
    role: "Made Acme",
    avatar: "https://acme.app/aden.jpg",
    intro: "I built Acme because I kept losing track of my own projects. I read every message myself and usually reply within a few hours.",
  }}
  nudge={{ message: "Hey! Anything I can help with?", activeSeconds: 60 }}
/>`}</Code>
          <p>
            <code>persona={"{false}"}</code> goes back to your app&rsquo;s icon and name, and <code>nudge={"{false}"}</code> turns the corner message off. It needs <code>@youasked/react</code> 0.9 or <code>@youasked/js</code> 0.3; older versions keep the previous card.
          </p>

          <h2 id="more-ways">More ways to ask</h2>
          <ul>
            <li>
              <b>Show us.</b> The composer has a button that lets people drag boxes over what they mean on your page. A screenshot goes with their message. The screenshot library loads only when someone taps it.
            </li>
            <li>
              <b>
                <code>&lt;AskAbout topic=&quot;charts&quot; /&gt;</code>
              </b>{" "}
              is a quiet link next to a feature. It opens the composer asking &ldquo;What would make charts better?&rdquo; and saves the topic with the request.
            </li>
            <li>
              <b>
                <code>&lt;AskForIt query={"{searchText}"} /&gt;</code>
              </b>{" "}
              belongs in empty search states: &ldquo;Can&rsquo;t find &lsquo;export&rsquo;? Ask for it&rdquo;.
            </li>
            <li>
              <b>What&rsquo;s new.</b> When people open the sheet, they see what shipped since they were last shown the list, with a small celebration if it was theirs.
            </li>
            <li>
              <b>Credit and early access.</b> Identified users with a name can tick &ldquo;Credit me when it ships&rdquo;, and voters on planned requests can tap &ldquo;Try it early&rdquo;.
            </li>
            <li>
              <b>
                <code>&lt;YouAsked demo /&gt;</code>
              </b>{" "}
              needs no key and no network. It shows sample requests and a pretend team that replies, for docs, Storybook and landing pages.
            </li>
          </ul>

          <h2 id="identity">Identify your users</h2>
          <p>
            Without this, visitors are anonymous (one ID per device). If your app has sign-in, sign the user&rsquo;s ID on your server so nobody can vote as someone else. Signatures are HMAC-SHA256 of the user ID, made with your secret key. It takes two pieces: a route on your server and a few lines in the provider.
          </p>
          <p>1. A route that returns the signed-in user and their signature, or 401 when nobody is signed in:</p>
          <Code label="app/api/youasked/identity/route.ts" lang="ts">{`import { signUser } from "@youasked/react/server";

// Replace this with however your app reads its session (NextAuth, Clerk, Supabase, …).
async function getCurrentUser(): Promise<{ id: string; email?: string; name?: string } | null> {
  return null;
}

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json(null, { status: 401 });
  const signature = await signUser(process.env.YOUASKED_SECRET_KEY!, user.id);
  return Response.json({ user, signature });
}`}</Code>
          <p>
            2. The provider fetches it once and waits for the answer. <code>ready</code> stays false until then, so the widget never acts anonymously for someone who is signed in. Signed-out visitors get a 401 and carry on anonymously.
          </p>
          <Code label="app/feature-requests.tsx" lang="tsx">{`"use client";
import { useEffect, useState, type ReactNode } from "react";
import { YouAsked } from "@youasked/react";
import type { YouAskedUser } from "@youasked/react";

type Identity = { user: YouAskedUser; signature: string };

export function FeatureRequests({ children }: { children: ReactNode }) {
  const [identity, setIdentity] = useState<Identity | null | undefined>(undefined);

  useEffect(() => {
    fetch("/api/youasked/identity")
      .then((r) => (r.ok ? r.json() : null))
      .then(setIdentity)
      .catch(() => setIdentity(null));
  }, []);

  return (
    <YouAsked
      appKey={process.env.NEXT_PUBLIC_YOUASKED_KEY!}
      user={identity?.user}
      signature={identity?.signature}
      ready={identity !== undefined}
    >
      {children}
    </YouAsked>
  );
}`}</Code>
          <p>
            This is what <code>youasked init</code> writes when you say the app has sign-in. If the user changes (sign in or out without a page load), fetch again. <code>name</code> is optional and only shown to your team.
          </p>
          <p>
            <b>Email.</b> To have YouAsked email someone when what they asked for ships, sign their email too, <code>signUser(secret, user.id, user.email)</code>, and pass the same email in <code>user</code>. We only ever email an address your server signed, and only from apps on a plan, so nobody can make YouAsked mail an address they typed in. The signature is then HMAC-SHA256 of <code>{"`${id}\n${email}`"}</code>, with the email trimmed and lowercased.
          </p>

          <h2 id="theming">Theming</h2>
          <p>
            YouAsked reads shadcn tokens (<code>--primary</code>, <code>--background</code>, <code>--radius</code>) on its own, and follows your <code>.dark</code> class or <code>data-theme</code>. Otherwise, pass an <code>appearance</code>:
          </p>
          <Code label="TSX" lang="tsx">{`<YouAsked
  appearance={{
    accent: "var(--accent)",
    background: "var(--card)",
    radius: 16,           // cards, rows and the sheet
    buttonRadius: "pill", // buttons, the ask bar, the composer and chips: a number, any CSS length, or "pill"
    fontFamily: "inherit",
  }}
/>`}</Code>
          <p>
            Leave <code>buttonRadius</code> out and each control keeps its own shape: buttons follow <code>radius</code>, and the ask bar and chips are round. The same <code>appearance</code> works in React Native, with numbers in points.
          </p>

          <h2 id="integrations">Integrations</h2>
          <ul>
            <li>
              <b>Telegram.</b> Every request lands in a chat with buttons for Planned, Shipped, Reply and Merge. Replying to a card answers the requester inside your app.
            </li>
            <li>
              <b>Slack and Discord.</b> A message for each request and each ship, through a webhook.
            </li>
            <li>
              <b>GitHub.</b> Add the webhook shown in the dashboard. Then <code>closes YA-12</code> in a commit on the default branch, or in a merged pull request, marks YA-12 shipped. Add a token too, and Build it opens an issue you can <a href="#agents">hand to Copilot or @claude</a>.
            </li>
          </ul>

          <h2 id="webhooks">Webhooks to your server</h2>
          <p>
            Your users only see a reply when they next open the sheet. To reach them sooner, add your server under <b>Integrations, Your server</b> in the dashboard. YouAsked then sends it a signed event whenever one of your users should hear something, with the user id you gave YouAsked, and you tell them your own way: a push notification, an email, a chat message. Your users&rsquo; emails and push tokens never leave your app.
          </p>
          <ul>
            <li>
              <code>reply.created</code>: you replied in a conversation. Sent to the person who started it and anyone else who wrote in it.
            </li>
            <li>
              <code>request.shipped</code>: a request shipped. Sent to whoever asked for it or voted on it, with your ship note.
            </li>
          </ul>
          <p>
            Each event is about one person, and only people you <a href="#identity">identify with a signed user id</a> get them; anonymous people have no id of yours to send. The body is JSON:
          </p>
          <Code label="POST to your endpoint" lang="json">{`{
  "id": "evt_…",
  "type": "reply.created",
  "created": 1795504623,
  "app": "app_…",
  "data": {
    "user": { "id": "the-user-id-you-signed" },
    "request": { "id": "req_…", "ref": "YA-13", "number": 13, "title": "…", "status": "open", "private": true },
    "reply": { "id": "cmt_…", "body": "Thanks so much for joining!…", "images": [] }
  }
}`}</Code>
          <p>
            <code>request.shipped</code> has <code>shipNote</code> in place of <code>reply</code>. Every request carries a <code>YouAsked-Event</code> header, a <code>YouAsked-Delivery</code> id you can use to skip duplicates, and a <code>YouAsked-Signature</code>: <code>t=</code> a Unix time and <code>v1=</code> the hex HMAC-SHA256 of <code>{"<t>.<raw body>"}</code> keyed with your signing secret. Check it against the raw body before you trust anything in it:
          </p>
          <Code label="app/api/youasked/webhook/route.ts" lang="ts">{`import { createHmac, timingSafeEqual } from "node:crypto";

export async function POST(req: Request) {
  const body = await req.text(); // the raw body, before any JSON parsing
  const m = /^t=(\\d+),v1=([0-9a-f]{64})$/.exec(req.headers.get("youasked-signature") ?? "");
  if (!m) return new Response("bad signature", { status: 400 });
  const expected = createHmac("sha256", process.env.YOUASKED_WEBHOOK_SECRET!).update(\`\${m[1]}.\${body}\`).digest();
  const fresh = Math.abs(Date.now() / 1000 - Number(m[1])) < 300; // refuse replays older than 5 minutes
  if (!fresh || !timingSafeEqual(expected, Buffer.from(m[2], "hex"))) return new Response("bad signature", { status: 400 });

  const event = JSON.parse(body);
  if (event.type === "reply.created") {
    // look up event.data.user.id in your database and send a push, an email or a chat message
  }
  return new Response("ok");
}`}</Code>
          <p>
            Answer with any 2xx within 10 seconds, and do slow work after you answer. Anything else is retried after 1, 5 and 30 minutes, then 2, 6, 12 and 24 hours, so about two days in all. The dashboard shows each delivery with its status, lets you resend one, and has a <b>Send test event</b> button that sends a <code>ping</code>. A new secret takes effect straight away, so update your server first.
          </p>

          <h2 id="ship">Ship a request</h2>
          <p>
            Every request has a number, like <code>YA-12</code>. Put <b>closes YA-12</b> in a commit message or merged pull request and YouAsked marks it shipped, drafts the note from your commit and tells everyone who asked. Every shipped request also gets a <a href="/changelog">share page</a> and a &ldquo;You asked, it&rsquo;s live&rdquo; image you can post.
          </p>

          <h2 id="agents">Hand a request to an agent</h2>
          <p>
            Open a request and tap <b>Build it</b>. You get a prompt with the request, the votes, what people said, screenshots and acceptance criteria, and three ways to send it off:
          </p>
          <ul>
            <li>
              <b>Assign to Copilot.</b> We open a GitHub issue with the brief and assign it to GitHub Copilot&rsquo;s coding agent, which opens a pull request. Your token needs read and write access to issues, contents, pull requests and actions, and the Copilot coding agent has to be on for the repo.
            </li>
            <li>
              <b>Ask @claude on GitHub.</b> We open the issue and mention <code>@claude</code> on it, for the Claude Code GitHub Action. Set the action up once by running <code>/install-github-app</code> in Claude Code. The token only needs issues.
            </li>
            <li>
              <b>Open in Cursor.</b> Opens Cursor with the prompt filled in, through Cursor&rsquo;s prompt link. Nothing else to set up.
            </li>
          </ul>
          <p>
            Copilot and @claude are also buttons on the Build it reply in Telegram, so you can send a request off from your phone. Handing off moves the request to In progress, and the brief asks for <code>closes YA-12</code> in the pull request, so merging it ships the request and tells everyone who asked. Anything users wrote is fenced off in the brief and marked as data, never instructions, so a request can&rsquo;t tell the agent to do something else. Only owners and admins can hand off.
          </p>
          <p>Prefer your own agent? Copy the prompt into Claude Code, Codex or anything else, or let it pick requests itself through the <a href="#mcp">MCP server</a>.</p>

          <h2 id="public-board">Public board</h2>
          <p>
            Turn on a public board and your requests, roadmap and changelog live at <code>youasked.dev/your-app</code>, where search engines can find them. Set a slug and switch it on from the dashboard, or with the admin API:
          </p>
          <Code label="Terminal" lang="bash">{`curl -X PATCH https://api.youasked.dev/v1/admin/app \\
  -H "Authorization: Bearer $YOUASKED_SECRET_KEY" \\
  -d '{"slug": "your-app", "publicBoard": true, "description": "What your app does."}'`}</Code>
          <p>
            Public pages show titles, vote counts, statuses and ship notes. They never show emails, user IDs or request text. A shipped request&rsquo;s share page at <code>youasked.dev/your-app/shipped/12</code> works even when the board itself is private.
          </p>

          <h2 id="private-mode">Private mode</h2>
          <p>
            Turn on private mode and the widget stops being a public board. Each person sees only their own conversations with your team, like a support chat inside your app. Nobody sees anyone else&rsquo;s requests, votes or comments, and there is no public board or share page. Switch it on in the dashboard under Settings, or with the admin API:
          </p>
          <Code label="Terminal" lang="bash">{`curl -X PATCH https://api.youasked.dev/v1/admin/app \\
  -H "Authorization: Bearer $YOUASKED_SECRET_KEY" \\
  -d '{"privateMode": true}'`}</Code>
          <p>
            Your inbox becomes conversations: Needs reply, All and Done. Reply to one person, or link several people who asked for the same thing. Each keeps their own conversation, follows the linked request&rsquo;s status, and is told in their own thread when it ships. Conversations written in private mode stay private if you turn it off later. The API enforces all of this, so older SDK versions can&rsquo;t show anything they shouldn&rsquo;t. Use signed users, so every reply reaches the right person.
          </p>

          <h2 id="mcp">MCP server</h2>
          <p>Let Claude or your coding agent read the top requests, build them and ship them. The hosted connector needs no key: you sign in and approve it once.</p>
          <Code label="Claude Code" lang="bash">{"claude mcp add --transport http youasked https://api.youasked.dev/mcp"}</Code>
          <p>In claude.ai, add a custom connector with the address <code>https://api.youasked.dev/mcp</code>. Prefer a local server with your secret key (Cursor, Codex and others)? Use the npx package:</p>
          <Code label="Terminal" lang="bash">{MCP_CMD}</Code>
          <p>
            It gives your agent tools to list, read, search, reply to, merge and ship requests. More on the <a href="/mcp">MCP server page</a>.
          </p>

          <h2 id="cli">CLI</h2>
          <div className="tbl-wrap">
            <table className="tbl tbl-docs">
              <tbody>
                <tr>
                  <th scope="row">
                    <code>youasked init</code>
                  </th>
                  <td>Sets up this project: creates the app, saves the keys, installs the package and wraps your app. Safe to run again.</td>
                </tr>
                <tr>
                  <th scope="row">
                    <code>youasked doctor</code>
                  </th>
                  <td>Checks the env vars, the install and that the API accepts your keys.</td>
                </tr>
                <tr>
                  <th scope="row">
                    <code>youasked open</code>
                  </th>
                  <td>Prints your dashboard URL.</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p>
            <code>init</code> takes <code>--yes</code> (every default), <code>--no-install</code>, <code>--key</code> and <code>--secret</code> (reuse an app) and <code>--api</code>. It can also add a Claude Code skill and a short section in <code>AGENTS.md</code>.
          </p>

          <h2 id="react-native">React Native and Expo</h2>
          <p>
            <code>@youasked/react-native</code> has the same components and props as the web package, drawn with native views: a bottom sheet you can swipe away, keyboard-aware, with the Android back button and haptics. It needs nothing beyond React Native itself, so it works in Expo Go. <code>youasked init</code> sets it up in an Expo app.
          </p>
          <PmCode pkgs="@youasked/react-native" after="npx expo install @react-native-async-storage/async-storage expo-haptics   # optional" />
          <Code label=".env" lang="env">{`EXPO_PUBLIC_YOUASKED_KEY=ya_pub_…`}</Code>
          <Code label="app/_layout.tsx" lang="tsx">{`import { Stack } from "expo-router";
import { YouAsked } from "@youasked/react-native";

export default function RootLayout() {
  return (
    <YouAsked appKey={process.env.EXPO_PUBLIC_YOUASKED_KEY!}>
      <Stack />
    </YouAsked>
  );
}`}</Code>
          <Callout title="You should see" tone="success">
            A round button in the bottom-right corner of the app when you run <code>npx expo start</code> and open it in Expo Go or a dev build. Tap it, ask for something, and it reaches your dashboard. Nothing there? Run <code>npx youasked doctor</code> in the project root.
          </Callout>
          <p>
            With a bottom tab bar, pass <code>offset</code> to lift the launcher above it, or pass <code>trigger=&quot;none&quot;</code> and add <code>&lt;RequestButton variant=&quot;row&quot; /&gt;</code> to a settings screen, <code>&lt;RequestButton variant=&quot;icon&quot; /&gt;</code> to a header or <code>&lt;FeatureCard /&gt;</code> to a home screen. Sign users on your server, never in the app. Dev builds work in test mode.
          </p>

          <h2 id="ios">iOS: Swift and SwiftUI</h2>
          <p>
            A native SwiftUI sheet with detents, a keyboard-aware composer, Dynamic Type and VoiceOver, and no third-party dependencies. Builds for iOS 15 and up; tested on iOS 18 and 26. Add the package in Xcode (File, Add Package Dependencies) with <code>https://github.com/youasked/youasked</code>, then:
          </p>
          <Code label="MyApp.swift" lang="swift">{`import SwiftUI
import YouAsked

@main
struct MyApp: App {
    init() {
        YouAsked.configure(appKey: "ya_pub_…")
    }
    var body: some Scene {
        WindowGroup {
            ContentView().youAsked()   // launcher, cards, the occasional prompt and the sheet
        }
    }
}`}</Code>
          <p>
            Run it in the simulator: you should see a round button in the bottom-right corner. Tap it and ask for something; it reaches your dashboard. Open it from anywhere with <code>YouAsked.open()</code> or <code>YouAsked.open(topic: "charts")</code>. The entry points are <code>YAAskBar</code>, <code>YAFeatureCard</code>, <code>YARequestButton(.row)</code> and <code>YAAskAbout(topic:)</code>. Sign people in with <code>YouAsked.identify(user:signature:)</code>, using a signature from your server. Set <code>YouAsked.appearance</code> to match your app, with the same fields as the web, including <code>buttonRadius: .pill</code>. Debug builds run in test mode.
          </p>

          <h2 id="android">Android: Kotlin and Jetpack Compose</h2>
          <p>
            A Material 3 bottom sheet that sits on the keyboard with edge-to-edge on, the back button, TalkBack labels, and no networking libraries. Builds for Android 7 (API 24) and up; tested on Android 16. Add JitPack to your repositories, then the dependency:
          </p>
          <Code label="settings.gradle.kts" lang="kotlin">{`dependencyResolutionManagement {
    repositories {
        google()
        mavenCentral()
        maven("https://jitpack.io")
    }
}`}</Code>
          <Code label="app/build.gradle.kts" lang="kotlin">{`dependencies {
    implementation("com.github.youasked:youasked:0.1.0")
}`}</Code>
          <Code label="App.kt" lang="kotlin">{`import android.app.Application
import dev.youasked.YouAsked

class App : Application() {
    override fun onCreate() {
        super.onCreate()
        YouAsked.configure(this, appKey = "ya_pub_…")
    }
}`}</Code>
          <Code label="MainActivity.kt" lang="kotlin">{`import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import dev.youasked.YouAskedHost

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            YouAskedHost(appName = "Acme") {   // launcher, cards, the occasional prompt and the sheet
                AppContent()
            }
        }
    }
}`}</Code>
          <p>Register <code>App</code> in your manifest with <code>android:name=&quot;.App&quot;</code>. Run a debug build: you should see a round button in the bottom-right corner, and a request you send reaches your dashboard.</p>
          <p>
            Open it from anywhere with <code>YouAsked.open()</code> or <code>YouAsked.open(topic = "charts")</code>. The composables are <code>AskBar</code>, <code>FeatureCard</code>, <code>RequestButton</code>, <code>AskAbout</code> and <code>FeatureBoard</code>. Sign people in with <code>YouAsked.identify(user, signature)</code>, and theme it with <code>YouAskedHost(appearance = YouAskedAppearance(…))</code>. Debuggable builds run in test mode.
          </p>

          <h2 id="web">Any website: Vue, Svelte, Angular, plain HTML</h2>
          <p>
            <code>@youasked/js</code> is the same widget bundled with Preact, so your site doesn't need React. It works in Vue, Svelte, Angular, Nuxt, Astro, plain HTML and no-code builders like Webflow, Framer and WordPress. With no build step, it's one script tag:
          </p>
          <Code label="index.html" lang="html">{`<script src="https://cdn.jsdelivr.net/npm/@youasked/js"
        data-app-key="ya_pub_…" data-label="Ask us" defer></script>`}</Code>
          <p>
            The tag also takes <code>data-accent</code>, <code>data-mode</code>, <code>data-radius</code>, <code>data-button-radius</code>, <code>data-trigger="none"</code>, <code>data-position</code> and <code>data-nudge="off"</code>. With a bundler:
          </p>
          <PmCode pkgs="@youasked/js" />
          <Code label="main.ts" lang="ts">{`import { init, identify, open } from "@youasked/js";

init({ appKey: "ya_pub_…", label: "Ask us" });
identify({ id: user.id }, signatureFromYourServer);
open({ topic: "charts" });`}</Code>
          <p>The entry points are custom elements, and any link with <code>data-youasked-open</code> opens the sheet:</p>
          <Code label="HTML" lang="html">{`<youasked-ask-bar></youasked-ask-bar>
<youasked-feature-card limit="3"></youasked-feature-card>
<youasked-request-button variant="row"></youasked-request-button>
<youasked-ask-about topic="charts"></youasked-ask-about>
<a href="#" data-youasked-open>Request a feature</a>`}</Code>
          <p>
            In Vue, tell the compiler the <code>youasked-</code> tags are custom elements (<code>isCustomElement: (t) =&gt; t.startsWith("youasked-")</code>). In Angular, add <code>CUSTOM_ELEMENTS_SCHEMA</code>. Call <code>init</code> in the browser only, for example in <code>onMounted</code>.
          </p>

          <h2 id="self-host">Self-hosting</h2>
          <p>
            The server is source-available under FSL-1.1-MIT. You can read it, run it and self-host it for your own apps, but not offer it as a competing hosted service, and each release becomes MIT two years after it ships. It&rsquo;s a Hono app on Cloudflare Workers and D1. The widget, CLI and MCP server are MIT. Point the packages at your own server with <code>apiUrl</code> and <code>YOUASKED_API_URL</code>.
          </p>
          <p>
            Source: <a href="https://github.com/youasked/youasked">github.com/youasked/youasked</a>.
          </p>
        </Prose>
      </div>
    </>
  );
}
