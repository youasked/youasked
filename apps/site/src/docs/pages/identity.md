## Why sign users {#why}

Without identity, every visitor is anonymous: one id per device, so their requests and votes stay on that device. When your app has sign-in, pass your user's id so their requests follow them across devices, you can see who asked, and you can reach them by [webhook](/docs/webhooks) or email.

The id is signed with your secret key on your server, so nobody can vote or post as someone else. The signature is a hex HMAC-SHA256 of the user id, keyed with your secret key (`ya_sec_…`).

## How the API treats it {#rules}

- A matching signature: the user is accepted.
- A signature that doesn't match: `401 bad_signature`.
- No signature: accepted as an unsigned user, unless you turn on **Require signed users** (`requireSignature` in the [admin API](/docs/api#admin-app)), which refuses them with `401 signature_required`. Turn it on once every user is signed.

`name` is optional and only shown to your team (and on "Credit me when it ships").

## 1. Sign on your server {#server}

`signUser` from `@youasked/react/server` runs anywhere with Web Crypto: Node 18+, Bun, Deno, Cloudflare Workers and other edge runtimes. Install `@youasked/react` on your server even if your app is native.

```ts title="app/api/youasked/identity/route.ts"
import { signUser } from "@youasked/react/server";

// Replace this with however your app reads its session (NextAuth, Clerk, Supabase, …).
async function getCurrentUser(): Promise<{ id: string; email?: string; name?: string } | null> {
  return null;
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json(null, { status: 401 });
  const signature = await signUser(process.env.YOUASKED_SECRET_KEY!, user.id);
  return Response.json({ user, signature }, { headers: { "cache-control": "private, no-store" } });
}
```

Ready-made `getCurrentUser` functions for Supabase, Clerk, Better Auth and Auth.js are on the [Next.js page](/docs/nextjs#identity).

Another language? It is a plain HMAC, for example in Python:

```python title="identity.py"
import hashlib, hmac, os

def youasked_signature(user_id: str) -> str:
    key = os.environ["YOUASKED_SECRET_KEY"].encode()
    return hmac.new(key, str(user_id).encode(), hashlib.sha256).hexdigest()
```

## 2. Pass it to the widget {#client}

### React and Next.js {#react}

Fetch the identity once and hold the widget with `ready` until it arrives, so it never acts anonymously for someone who is signed in:

```tsx title="components/feature-requests.tsx"
"use client";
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
}
```

If someone signs in or out without a page load, fetch again.

### React Native and Expo {#react-native}

The same props, with a fetch to your own API. Call your server with whatever auth your app uses:

```tsx title="app/_layout.tsx"
import { useEffect, useState } from "react";
import { Stack } from "expo-router";
import { YouAsked, type YouAskedUser } from "@youasked/react-native";

type Identity = { user: YouAskedUser; signature: string };

export default function RootLayout() {
  const [identity, setIdentity] = useState<Identity | null | undefined>(undefined);

  useEffect(() => {
    fetch("https://your-api.example.com/youasked/identity", { headers: { authorization: `Bearer ${yourSessionToken}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then(setIdentity)
      .catch(() => setIdentity(null));
  }, []);

  return (
    <YouAsked appKey={process.env.EXPO_PUBLIC_YOUASKED_KEY!} user={identity?.user} signature={identity?.signature} ready={identity !== undefined}>
      <Stack />
    </YouAsked>
  );
}
```

### iOS, Android and plain web {#native}

```swift
YouAsked.identify(user: YouAskedUser(id: identity.userId, name: identity.name), signature: identity.signature)
```

```kotlin
YouAsked.identify(YouAskedUser(id = identity.id, name = identity.name), identity.signature)
```

```ts
import { identify } from "@youasked/js";
identify({ id: user.id, name: user.name }, signature);
```

Call it after sign-in, before the sheet opens, and with `null` (`nil`) on sign-out.

## Emails {#email}

To have YouAsked email someone when what they asked for ships or you reply, sign their email too and pass the same email in `user`:

```ts
const signature = await signUser(process.env.YOUASKED_SECRET_KEY!, user.id, user.email);
return Response.json({ user: { id: user.id, email: user.email, name: user.name }, signature });
```

The signature then covers `` `${id}\n${email}` ``, with the email trimmed and lowercased. YouAsked only ever emails an address your server signed, and only from live apps (the free plan counts), so nobody can make it mail an address they typed in. A signature over the id alone is still valid; the email is just dropped.

Up to 300 emails a day go out for each app. When more people are waiting, the rest go out the next day. Everyone still sees the news in your app straight away.

Prefer to tell people yourself? Use [webhooks](/docs/webhooks) and keep emails out of YouAsked entirely.
