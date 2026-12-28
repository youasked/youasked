People open it from a round button in your app, a row in your settings or a page of its own, whichever you like. They ask for something, or vote and comment on what someone else already asked for, and see what's planned and what has shipped. They don't need an account. You hear about it in Telegram, Slack, Discord or your dashboard. When you ship it, everyone who asked is told inside your app. One app is free, with unlimited users and votes.

## Set it up with one command {#init}

In the project root:

```pm
run youasked init
```

It creates a free test app, writes both keys to `.env.local`, installs `@youasked/react`, adds a `FeatureRequests` provider in `components/feature-requests.tsx`, in the colour of your main button, and wraps `{children}` in your root layout (or `<Component />` in `pages/_app.tsx`). If your users sign in with Supabase, Clerk, Better Auth or Auth.js, it also writes the identity route below, ready to use. Skip to [check it works](#check).

**No account, email or card.** It sends us your app's name, the kind of project and which tool ran it, and nothing about your code. The test app it makes answers on `localhost` only, until you open the link it prints and sign in. `--dry-run` shows every step and stops there, and `--keys-only` leaves your code alone.

## Install the package {#install}

To do it by hand instead:

```pm
install @youasked/react
```

On shadcn/ui, one command installs it and writes the provider component below, plus a `/feedback` page if you want one:

```pm
run shadcn@latest add https://youasked.dev/r/feature-requests.json
```

```pm
run shadcn@latest add https://youasked.dev/r/feedback-page.json
```

On shadcn/ui it follows your colours, corners, font and dark mode [on its own](/docs/theming#auto). Elsewhere, pass your main button's colour as `appearance={{ accent: "…" }}`; the rest follows.

## Add your keys {#keys}

An app has two. `npx youasked init --keys-only` makes the app and saves both, or make it [in the dashboard](https://app.youasked.dev/start).

- **The publishable key** (`ya_pub_…`) goes straight into the code below. It's made to be public, and there's then nothing to set on Vercel or wherever you deploy.
- **The secret key** (`ya_sec_…`) is only for [signing people in](#identity), and stays on your server:

```env title=".env.local"
YOUASKED_SECRET_KEY=ya_sec_…
```

Never give the secret key a `NEXT_PUBLIC_` prefix: Next.js would put it in the browser bundle.

## Wrap your app {#wrap}

The provider uses React state, so it goes in a client component:

```tsx title="components/feature-requests.tsx"
"use client";
import type { ReactNode } from "react";
import { YouAsked } from "@youasked/react";

export function FeatureRequests({ children }: { children: ReactNode }) {
  return <YouAsked appKey="ya_pub_…">{children}</YouAsked>;
}
```

Use it once in the root layout:

```tsx title="app/layout.tsx"
import type { ReactNode } from "react";
import { FeatureRequests } from "@/components/feature-requests";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <FeatureRequests>{children}</FeatureRequests>
      </body>
    </html>
  );
}
```

In the Pages Router, wrap the page in `pages/_app.tsx` instead (no `"use client"` needed there):

```tsx title="pages/_app.tsx"
import type { AppProps } from "next/app";
import { FeatureRequests } from "@/components/feature-requests";

export default function App({ Component, pageProps }: AppProps) {
  return (
    <FeatureRequests>
      <Component {...pageProps} />
    </FeatureRequests>
  );
}
```

## Check it works {#check}

Run `npm run dev` and open your app on `localhost`.

> **You should see:** a round chat-bubble button in the bottom-right corner of every page. Tap it, ask for something, and the request appears in your dashboard at [app.youasked.dev](https://app.youasked.dev).

Nothing there? Run the doctor in the project root:

```pm
run youasked doctor
```

It checks both keys, that the package is installed, that `<FeatureRequests>` or `<YouAsked>` is in your source, and that the API accepts your keys. It also tells you whether the app is live or in [test mode](/docs/test-mode). Add `--send` and it sends a real test request, reads it back and removes it, which is the quickest check when there's no browser to hand. The browser console shows a `[youasked]` warning if the app is in test mode on a non-local address. More fixes in [troubleshooting](/docs/troubleshooting).

## Pick where people ask {#entry-points}

The round launcher comes from `trigger="floating"`, the default. With a bottom tab bar, or if you'd rather place it yourself, pass `trigger="none"` and add an entry point anywhere inside the provider:

```tsx title="app/settings/page.tsx"
import { RequestButton } from "@youasked/react";

export default function Settings() {
  return <RequestButton variant="row" />;
}
```

Entry points are client components, so use them in client components or pages that import them. All of them are on the [entry points](/docs/entry-points) page. With `trigger="none"` and no entry point, nothing appears.

## Sign your users {#identity}

If your app has sign-in, sign each user's id on your server so their requests and votes follow them, and nobody can act as someone else. Add a route that returns the signed-in user:

```ts title="app/api/youasked/identity/route.ts"
import { signUser } from "@youasked/react/server";

// Replace this with however your app reads its session (NextAuth, Clerk, Supabase, …).
async function getCurrentUser(): Promise<{ id: string; email?: string; name?: string } | null> {
  return null;
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json(null);
  const signature = await signUser(process.env.YOUASKED_SECRET_KEY!, user.id);
  return Response.json({ user, signature }, { headers: { "cache-control": "private, no-store" } });
}
```

Here is `getCurrentUser` for the usual sign-in libraries. `npx youasked init` recognises them and writes this for you:

```ts title="Supabase (@supabase/ssr)"
import { createClient } from "@/lib/supabase/server";

async function getCurrentUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user ? { id: data.user.id } : null;
}
```

```ts title="Clerk"
import { auth } from "@clerk/nextjs/server";

async function getCurrentUser() {
  const { userId } = await auth();
  return userId ? { id: userId } : null;
}
```

```ts title="Better Auth"
import { headers } from "next/headers";
import { auth } from "@/lib/auth";

async function getCurrentUser() {
  const session = await auth.api.getSession({ headers: await headers() });
  return session ? { id: session.user.id } : null;
}
```

```ts title="Auth.js (next-auth 5)"
import { createHash } from "node:crypto";
import { auth } from "@/auth";

async function getCurrentUser() {
  const user = (await auth())?.user;
  // Auth.js doesn't always give an id, so this falls back to one made from the email, without showing the email.
  const id = user?.id ?? (user?.email && createHash("sha256").update(user.email).digest("hex").slice(0, 32));
  return id ? { id } : null;
}
```

```ts title="NextAuth (next-auth 4)"
import { createHash } from "node:crypto";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

async function getCurrentUser() {
  const email = (await getServerSession(authOptions))?.user?.email;
  return email ? { id: createHash("sha256").update(email).digest("hex").slice(0, 32) } : null;
}
```

Reading the session makes the route run on every request, so it needs no `dynamic` setting. That matters with [Cache Components](https://nextjs.org/docs/app/getting-started/cache-components) (`cacheComponents: true`), where Next.js refuses `export const dynamic`.

Then fetch it in the provider, and hold the widget with `ready` until the answer is in:

```tsx title="components/feature-requests.tsx"
"use client";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { YouAsked } from "@youasked/react";
import type { YouAskedUser } from "@youasked/react";

type Identity = { user: YouAskedUser; signature: string };

export function FeatureRequests({ children }: { children: ReactNode }) {
  const [identity, setIdentity] = useState<Identity | null | undefined>(undefined);

  const ask = useCallback(() => {
    fetch("/api/youasked/identity")
      .then((r) => (r.ok ? r.json() : null))
      .then(setIdentity)
      .catch(() => setIdentity((last) => last ?? null));
  }, []);
  useEffect(ask, [ask]);

  return (
    <YouAsked
      appKey="ya_pub_…"
      user={identity?.user}
      signature={identity?.signature}
      ready={identity !== undefined}
      onOpen={ask} // again, because signing in or out doesn't always reload the page
    >
      {children}
    </YouAsked>
  );
}
```

Set `YOUASKED_SECRET_KEY` where you deploy too, or everyone stays anonymous there. For signed-out visitors `identity` is `null` and they carry on anonymously. Emails, other auth libraries and native apps are on the [identity](/docs/identity) page.

## Questions people ask {#questions}

### Can people vote without signing in? {#without-sign-in}

Yes. Each browser gets its own random id, so people can ask and vote straight away, one vote per request. If they sign in to your app, [sign their id](#identity) and their requests and votes follow them to their other devices.

### Can it be a page instead of a button? {#own-page}

Yes. `<FeatureBoard />` is the whole thing, inline. With `trigger="none"` on `<YouAsked>`, the round button goes away:

```tsx title="app/feedback/page.tsx"
import { FeatureBoard } from "@youasked/react";

export default function Feedback() {
  return <FeatureBoard start="board" />;
}
```

### Does it slow my app down? {#size}

Hardly. It adds about 33 KB of JavaScript (gzipped) and makes one small request when your app opens. The list loads when someone opens it. Your pages stay server components, because the provider only passes them through as `children`.

### Can I read requests before everyone sees them? {#approve}

Yes. In your app's settings, turn on **Approve requests before they're public**. Spam is turned away and text that looks off waits for you, even with that switched off. In [private mode](/docs/private-mode) people only ever see their own requests.

### Can people report bugs with it too? {#bugs}

Yes. They can write what went wrong, mark the spot on a screenshot, and read your answer right there. It doesn't collect crashes or error logs, so keep something like Sentry for those.

### What does it cost? {#cost}

One live app is free for good, with unlimited users, requests and votes. It shows a small "Feedback by YouAsked" line, and you're the only one in the dashboard. [Paid plans](/pricing) take the line away and add more apps and teammates.

### Couldn't I build this myself? {#build-it}

The basics, yes: two tables and a page, and [we give you the code](/guides/feature-requests-for-vibe-coded-apps#build-it-yourself). What takes longer is telling each person when theirs ships, spotting two requests that mean the same thing, replies, alerts, and doing it all again for your phone app.

## Next steps {#next}

- [Match your theme](/docs/theming): what YouAsked picks up from your page by itself, and the rest.
- [Ship from a commit](/docs/github): `closes YA-12` marks a request shipped and tells everyone who asked.
- [Get requests on your phone](/docs/integrations) with Telegram, Slack or Discord.
- [Go live](/docs/test-mode#going-live) when you are ready for real users.
