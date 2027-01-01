# YouAsked

YouAsked is a feature request board inside your app, with votes and comments: React, Next.js, React Native, Expo,
SwiftUI (iOS), Jetpack Compose (Android) and any website. You hear about each request in Telegram, Slack or Discord,
and everyone who asked is told when you ship, straight from a commit that says `closes YA-12`. Your coding agent can read,
answer and ship requests through the MCP server.

[Website](https://youasked.dev) · [Docs](https://youasked.dev/docs) · [MCP server](https://youasked.dev/mcp) ·
[Pricing](https://youasked.dev/pricing) · [Alternatives](https://youasked.dev/alternatives)

| Platform | Package | Guide |
|---|---|---|
| Next.js | `@youasked/react` | [youasked.dev/docs/nextjs](https://youasked.dev/docs/nextjs) |
| React (Vite, Remix, CRA) | `@youasked/react` | [youasked.dev/docs/react](https://youasked.dev/docs/react) |
| Expo and React Native | `@youasked/react-native` ([on its own](https://github.com/youasked/youasked-react-native)) | [youasked.dev/docs/expo](https://youasked.dev/docs/expo) |
| iOS (SwiftUI, iOS 15+) | Swift package from this repo, or the smaller [youasked-ios](https://github.com/youasked/youasked-ios) | [youasked.dev/docs/ios](https://youasked.dev/docs/ios) |
| Android (Compose, API 24+) | `com.github.youasked:youasked` on JitPack | [youasked.dev/docs/android](https://youasked.dev/docs/android) |
| Vue, Svelte, Angular, Nuxt, Astro | `@youasked/js` | [youasked.dev/docs/web](https://youasked.dev/docs/web) |
| Django, Rails, Laravel, PHP, WordPress, plain HTML | One script tag (`@youasked/js`) | [youasked.dev/docs/web](https://youasked.dev/docs/web) |

Your first app is free, with unlimited users. A new one starts in test mode on localhost and in development builds. The
link `init` prints turns it on for your users. [Paid plans](https://youasked.dev/pricing)
add more apps and remove the "Feedback by YouAsked" line.

## What's in this repo

- `apps/api`: Hono on Cloudflare Workers + D1. Public widget API (`/v1/*`, publishable key), admin API
  (`/v1/admin/*`, secret key) and a test dashboard at `/admin`.
- `packages/react`: `@youasked/react`, the widget for React and Next.js, plus `@youasked/react/server` (`signUser`).
- `packages/js`: `@youasked/js`, the same widget for any other website (Vue, Svelte, Angular, Nuxt, Astro, plain HTML), as a script tag or ES module.
- `packages/react-native`: `@youasked/react-native`, native views for React Native and Expo.
- `packages/swift`: the iOS SDK in SwiftUI, installed with Swift Package Manager from this repo (`Package.swift` at the root).
- `packages/android`: the Android SDK in Jetpack Compose, installed from JitPack (`com.github.youasked:youasked`).
- `packages/cli`: `youasked`, the setup command. `npx youasked init` creates an app, saves the keys and wires up the widget.
- `packages/mcp`: `@youasked/mcp`, an MCP server so a coding agent can list requests, reply, set status and merge.
- `packages/plugin`: the plugin for Claude Code and Codex, the MCP server and two skills in one install.
- `registry.json` and `registry/`: a shadcn/ui registry, so `npx shadcn@latest add` works too.

## Quick start

```sh
npx youasked init            # in any of these projects: makes a free test app, saves its keys, adds the widget
npx youasked doctor --send   # sends a test request and removes it again
```

No account, email or card. `init` sends the app's name, the kind of project and which tool ran it, and nothing about your
code. `--dry-run` shows what it would do first. The full guide, for you or your agent: [youasked.dev/install](https://youasked.dev/install).

Then, to let your agent read and ship requests:

```sh
claude mcp add --transport http youasked https://api.youasked.dev/mcp
```

Run `/mcp` in Claude Code to sign in. Prefer a key, or using another agent? See [packages/mcp](packages/mcp).

Or add the plugin, which brings the server and the skills together:

```sh
/plugin marketplace add youasked/youasked            # in Claude Code
/plugin install youasked@youasked

codex plugin marketplace add youasked/youasked       # in Codex
codex plugin add youasked@youasked
```

For the skills alone, in Cursor and most other coding agents: `npx skills add youasked/youasked`.

On shadcn/ui, this installs the React package and a provider component you own:

```sh
npx shadcn@latest add https://youasked.dev/r/feature-requests.json
```

Commit with "closes YA-12" and the request ships. `POST /v1/signup {name}` is what `init` calls (up to 25 new apps a day from one address). [Everything it sends](https://youasked.dev/docs/cli#sends).

## Add it to a React app by hand

```tsx
import { YouAsked } from "@youasked/react";

<YouAsked appKey="ya_pub_…" user={{ id: user.id }} signature={signatureFromYourServer} />
```

Sign the user id on your server so nobody can vote as someone else:

```ts
import { signUser } from "@youasked/react/server";
const signature = await signUser(process.env.YOUASKED_SECRET_KEY!, user.id);
```

Leave out `appKey` to look around first: on localhost you get sample requests and nothing leaves the page. Leave out `user` for anonymous visitors. `trigger="none"` hides the floating button; open it with
`useYouAsked().open()` or `openYouAsked()`. It takes your page's main colour, font and dark mode by itself where the page
names them (shadcn/ui, Tailwind's `--color-primary`, Bootstrap, Mantine and others). `init` finds your button colour for the rest, or pass `appearance`.

### More ways to ask

- **Show us**: the composer has a "Show us" button. The sheet steps aside, the person drags boxes over what they
  mean on your page, and a screenshot (max 1600px wide, WebP/JPEG) goes with their message. The screenshot library
  loads only when someone taps it. Needs the `UPLOADS` R2 bucket (`wrangler r2 bucket create youasked-uploads`).
  Every request also records the page path (no query string).
- **`<AskAbout topic="charts" prompt="Want more from charts?" />`**: a quiet link next to a feature. Opens the
  composer asking "What would make charts better?" and saves the topic with the request.
- **`<AskForIt query={searchText} />`**: for empty search states, "Can't find “export”? Ask for it". After a locked
  feature, use `openYouAsked({ view: "new", draft: "Export to Excel", topic: "locked" })`.
  `openYouAsked` also takes `topic` and `placeholder`.
- **What's new**: on open (or as a toast on page load), people see what shipped since they were last shown the list,
  with a celebration if it was theirs. Tracked per person on the server (`users.last_whats_new_at`, anonymous
  visitors by device id), only counting things that shipped after their first visit, once per visit.
- **Credit and early access**: identified users with a name can tick "Credit me when it ships" (the ship note then
  says "Thanks to Priya for asking"). Voters on planned or in-progress requests can tap "Try it early"; the
  dashboard lists them.
- **Private mode** (Settings in the dashboard): the widget stops being a public board. Each person sees only their own
  conversations with the team, like a support chat, and nobody sees anyone else's requests, votes or comments. The
  dashboard inbox becomes conversations (needs a reply, all, done). When several people ask for the same thing, link
  their conversations: each keeps their own thread, follows the linked request's status, and is told when it ships.
  Reply to one person or to everyone linked. Requests written in private mode stay private if you turn it off later.
  Enforced by the API, so older SDK versions can't show anything they shouldn't.
- **`<YouAsked demo />`**: no `appKey`, no network. Sample requests, working votes, posts and comments, and a pretend
  team that replies a few seconds later. For docs, Storybook and landing pages.

## Develop

```sh
npm install
npm run dev:api                      # wrangler dev, local D1
npm run build                        # builds @youasked/react and @youasked/mcp
npm run typecheck                    # api, react, cli, mcp
```

Create an app: `npx youasked init --api http://localhost:8787`, or `POST /v1/signup`, or `POST /v1/apps` with
`Authorization: Bearer $ADMIN_TOKEN` and `{"name": "..."}`.

## License

The SDKs and tools under `packages/` (React, JS, React Native, Swift, Android, the CLI and the MCP server) are MIT. The hosted API, dashboard and website under `apps/` are [FSL-1.1-MIT](https://fsl.software): you can read, run and self-host them for your own apps, but not offer them as a competing hosted service. Each release becomes MIT two years after it ships. See [LICENSE](LICENSE).
