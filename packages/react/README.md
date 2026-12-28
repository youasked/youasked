# @youasked/react

A feature request board inside your React or Next.js app, with votes and comments. People ask and vote without making an account. You hear about it on your phone, and everyone who asked is told when it ships. Free for one app, with unlimited users.

Site and live demo: https://youasked.dev. Docs: https://youasked.dev/docs

## Set up

The quickest way is to run this in your project root. It makes a free test app (no account, email or card), saves the keys, installs this package, wraps your app in your main button's colour and recognises people signed in with Supabase, Clerk, Better Auth or Auth.js:

```sh
npx youasked init            # add --dry-run to see what it would send and change first
npx youasked doctor --send   # sends a test request and removes it again
```

Or by hand:

```sh
npm i @youasked/react
```

```tsx
"use client";
import { YouAsked } from "@youasked/react";

export function FeatureRequests({ children }: { children: React.ReactNode }) {
  return <YouAsked appKey="ya_pub_…">{children}</YouAsked>;
}
```

No key yet? Leave `appKey` out. On `localhost` you get sample requests and nothing leaves the page; on a live site nothing shows until there's a key.

`trigger="floating"` (the default) adds a chat bubble in the corner. Use `trigger="none"` and the entry points below if you'd rather place it yourself.

## Entry points

All of them open the same sheet, in your colours, font and dark mode.

| Component | Use it for |
|---|---|
| `<AskBar />` | A chat-style input on a home screen |
| `<FeatureCard />` | Top requests with vote buttons on a dashboard |
| `<RequestButton variant="icon" />` | A round header button, with a badge when something ships |
| `<RequestButton variant="row" />` | A settings row |
| `<RequestButton variant="pill" />` | A tinted pill anywhere |
| `<AskAbout topic="charts" />` | A quiet prompt next to a feature |
| `<AskForIt query={search} />` | An empty search result that offers to ask for it |
| `<FeatureBoard />` | Everything inline, for a `/feedback` page |
| `useYouAsked().open({ view: "new", draft: "Export to Excel" })` | Any button, such as a locked feature |

## A message from you

Now and then a message from you pops up in the corner, like a text: your photo, your name and a line you wrote, with a reply box under it. The chat then opens with your welcome note. Set it up under **Your message** in the dashboard (with a live preview), or in code:

```tsx
<YouAsked
  appKey="ya_pub_…"
  persona={{ name: "Aden", role: "Made Acme", avatar: "https://acme.app/aden.jpg", intro: "I read every message myself." }}
  nudge={{ message: "Hey! Anything I can help with?" }}
/>
```

`persona={false}` goes back to your app's icon and name; `nudge={false}` turns the corner message off.

## Signed-in users

Without this, visitors are anonymous (one ID per device). With sign-in, sign the user ID on your server so nobody can vote as someone else:

```ts
// app/api/youasked/identity/route.ts
import { signUser } from "@youasked/react/server";

export async function GET() {
  const user = await getCurrentUser(); // your auth
  if (!user) return Response.json(null);
  const signature = await signUser(process.env.YOUASKED_SECRET_KEY!, user.id);
  return Response.json({ user, signature }, { headers: { "cache-control": "private, no-store" } });
  // To have YouAsked email them when it ships: signUser(secret, user.id, user.email), and pass the same email in `user`.
}
```

Then fetch it and pass `user={identity?.user} signature={identity?.signature} ready={loaded}` to `<YouAsked>`. If people can sign in or out without a page load, fetch it again in `onOpen`. Never put `YOUASKED_SECRET_KEY` in client code.

## Theming

It takes your font, dark mode and main colour from the page by itself, when the page names that colour: shadcn/ui's `--primary` and its other tokens, Tailwind's `--color-primary` or `--color-brand`, and Bootstrap, Mantine, DaisyUI, Nuxt UI, Vuetify and [others](https://youasked.dev/docs/theming). Otherwise it's blue until you pass `appearance`:

```tsx
<YouAsked appKey="ya_pub_…" appearance={{ accent: "#5b3df5", radius: 16, buttonRadius: "pill", fontFamily: "inherit" }} />
```

`radius` shapes cards, rows and the sheet; `buttonRadius` shapes buttons, the ask bar, the composer and chips (a number in px, any CSS length, or `"pill"`). Leave `buttonRadius` out and each control keeps its own shape.

Light or dark follows a `dark` class or `data-theme` on `<html>` or `<body>`, or else how dark your page is.

## Other languages

Pass your words as `strings` and the language as `locale`. What you leave out stays English, and `WORDS` is the full list to translate:

```tsx
import { WORDS, YouAsked } from "@youasked/react";

<YouAsked appKey="ya_pub_…" locale="es" strings={{ reply: "Responder", workingNow: "¿Ya funciona?" }} />
```

## Shipping

Connect Telegram, Slack, Discord or GitHub from the dashboard. A commit with `closes YA-12` on your default branch marks request YA-12 shipped and tells everyone who asked. To let your coding agent read and ship requests, add the MCP server:

```sh
claude mcp add --transport http youasked https://api.youasked.dev/mcp
```

Run `/mcp` in Claude Code to sign in. For other agents, see [youasked.dev/mcp](https://youasked.dev/mcp).

## License

MIT
