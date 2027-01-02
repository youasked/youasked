## Why sign users {#why}

Without identity, every visitor is anonymous: one id per device, so their requests and votes stay on that device. When your app has sign-in, pass your user's id so their requests follow them across devices, you can see who asked, and you can reach them by [webhook](/docs/webhooks) or email.

The id is signed with your secret key on your server, so nobody can vote or post as someone else. The signature is a hex HMAC-SHA256 of the user id, keyed with your secret key (`ya_sec_…`).

## How the API treats it {#rules}

- A matching signature: the user is accepted.
- A signature that doesn't match: `401 bad_signature`.
- A user id without a signature: refused with `401 signature_required`. That's **Check signed-in people** in Settings (`requireSignature` in the [admin API](/docs/api#admin-app)), which is on for a new app.
- No user at all: anonymous, one id per device. They can always ask and vote, with that setting on or off.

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
  if (!user) return Response.json(null);
  const signature = await signUser(process.env.YOUASKED_SECRET_KEY!, user.id);
  return Response.json({ user, signature }, { headers: { "cache-control": "private, no-store" } });
}
```

Ready-made `getCurrentUser` functions for Supabase, Clerk, Better Auth and Auth.js are on the [Next.js page](/docs/nextjs#identity).

Another language? It's a plain HMAC, [one or two lines in most of them](#languages). And when your server writes the page itself, you don't need a route at all: see [when your server writes the page](#server-pages).

## 2. Pass it to the widget {#client}

### React and Next.js {#react}

Fetch the identity and hold the widget with `ready` until it arrives, so it never acts anonymously for someone who is signed in:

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

`onOpen` runs each time someone opens the widget, so a person who signed in or out a moment ago is recognised even if your app never reloaded.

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
    <YouAsked appKey="ya_pub_…" user={identity?.user} signature={identity?.signature} ready={identity !== undefined}>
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

## When your server writes the page {#server-pages}

Django, Rails, Laravel, Phoenix, PHP and the like can say who's signed in right in the script tag. No route to add, and no JavaScript:

```html
<script src="https://cdn.jsdelivr.net/npm/@youasked/js" data-app-key="ya_pub_…" data-label="Ask us"
        data-user-id="42" data-signature="…" async></script>
```

When they're empty, the person is anonymous. That's what each example below falls back to, also when the key is missing, so a forgotten setting never breaks a page.

`npx youasked init` saves the key as `YOUASKED_SECRET_KEY` in `.env`. Laravel and Symfony read that file by themselves, and so does Flask with `python-dotenv` installed. Anywhere else, load it the way your app loads its other secrets. If it has none yet: two lines [in Django](#django), the `dotenv` gem in Rails, or `node --env-file=.env server.js` for Express. Set the key on your live server too. To see whether it works, sign in and send a request: your dashboard shows that person's id with it.

> **Do you cache whole pages?** Never serve one person's page to another: it carries their signature. Most caches skip people who are signed in, so check that yours does.

### Django {#django}

```python title="shop/youasked.py"
import hashlib
import hmac
import os


def youasked(request):
    """Who's signed in, for the script tag in base.html. Signed, so nobody can vote as someone else."""
    key = os.environ.get("YOUASKED_SECRET_KEY")
    user = getattr(request, "user", None)
    if not key or user is None or not user.is_authenticated:
        return {}
    user_id = str(user.pk)
    signature = hmac.new(key.encode(), user_id.encode(), hashlib.sha256).hexdigest()
    return {"youasked": {"id": user_id, "signature": signature}}
```

Add `"shop.youasked.youasked"` to `context_processors` in your settings (under `TEMPLATES`, `OPTIONS`), with your project's name for `shop`. Then add this to the tag:

```html title="templates/base.html"
data-user-id="{{ youasked.id }}" data-signature="{{ youasked.signature }}"
```

Django doesn't read `.env` by itself. If nothing in your project does yet, run `pip install python-dotenv` and add this under `BASE_DIR` in your settings. A key that's already set wins, so your live server keeps its own:

```python title="shop/settings.py"
from dotenv import load_dotenv

load_dotenv(BASE_DIR / ".env")
```

### Rails {#rails}

```ruby title="app/helpers/youasked_helper.rb"
module YouaskedHelper
  # Who's signed in, for the script tag. Signed, so nobody can vote as someone else.
  def youasked_user(user)
    key = ENV["YOUASKED_SECRET_KEY"]
    return {} unless user && key.present?

    { user_id: user.id, signature: OpenSSL::HMAC.hexdigest("SHA256", key, user.id.to_s) }
  end
end
```

Then add this to the tag, here for Devise:

```erb title="app/views/layouts/application.html.erb"
<%= tag.attributes(data: youasked_user(current_user)) %>
```

With the sign-in that comes with Rails 8, write `youasked_user(authenticated? && Current.user)`. `Current.user` alone is empty on pages that anyone can open, even for someone who's signed in.

### Laravel {#laravel}

```php title="config/services.php"
'youasked' => ['secret' => env('YOUASKED_SECRET_KEY')],
```

Above the tag, then in it:

```blade title="resources/views/layouts/app.blade.php"
@php
    $youaskedKey = config('services.youasked.secret');
    $youaskedId = $youaskedKey ? (string) auth()->id() : '';
@endphp

data-user-id="{{ $youaskedId }}" data-signature="{{ $youaskedId === '' ? '' : hash_hmac('sha256', $youaskedId, $youaskedKey) }}"
```

### Flask {#flask}

With Flask-Login, use `current_user.get_id()` for the id:

```python title="app.py"
@app.context_processor
def youasked():
    key = os.environ.get("YOUASKED_SECRET_KEY")
    user_id = str(session.get("user_id") or "")
    if not key or not user_id:
        return {"youasked": {}}
    return {"youasked": {"id": user_id, "signature": hmac.new(key.encode(), user_id.encode(), hashlib.sha256).hexdigest()}}
```

```html title="templates/layout.html"
data-user-id="{{ youasked.id }}" data-signature="{{ youasked.signature }}"
```

### Phoenix {#phoenix}

```elixir title="lib/shop_web/components/layouts.ex"
# Who's signed in, for the script tag in root.html.heex. Before Phoenix 1.8, match %{current_user: %{id: id}}.
def youasked(%{current_scope: %{user: %{id: id}}}) do
  case System.get_env("YOUASKED_SECRET_KEY") do
    key when key in [nil, ""] ->
      %{}

    key ->
      signature = :crypto.mac(:hmac, :sha256, key, to_string(id)) |> Base.encode16(case: :lower)
      %{"data-user-id" => id, "data-signature" => signature}
  end
end

def youasked(_assigns), do: %{}
```

In the tag in `root.html.heex`, add `{youasked(assigns)}`.

### Express {#express}

After the middleware that sets `req.user`:

```js title="server.js"
import { createHmac } from "node:crypto";

app.use((req, res, next) => {
  const key = process.env.YOUASKED_SECRET_KEY;
  const id = key && req.user ? String(req.user.id) : "";
  res.locals.youasked = { id, signature: id && createHmac("sha256", key).update(id).digest("hex") };
  next();
});
```

```html title="views/layout.ejs"
data-user-id="<%= youasked.id %>" data-signature="<%= youasked.signature %>"
```

### PHP {#php}

```php title="footer.php"
<?php
$key = getenv('YOUASKED_SECRET_KEY');
$id = $key ? (string) ($_SESSION['user_id'] ?? '') : '';
?>
<script src="https://cdn.jsdelivr.net/npm/@youasked/js" data-app-key="ya_pub_…" data-label="Ask us"
        data-user-id="<?= htmlspecialchars($id) ?>"
        data-signature="<?= $id === '' ? '' : hash_hmac('sha256', $id, $key) ?>" async></script>
```

The page has to call `session_start()` before this, or everybody looks signed out. Can't set environment variables on your host? Keep the key in a PHP file outside the public folder: `<?php return 'ya_sec_…';`, and read it with `$key = require __DIR__ . '/../youasked-key.php';`.

### WordPress {#wordpress}

`npx youasked init` puts the plain tag in your theme. For members, customers or anyone else with an account, use this instead of it. It works in any theme, block themes included:

```php title="functions.php"
add_action('wp_footer', function () {
  $id = defined('YOUASKED_SECRET_KEY') && is_user_logged_in() ? (string) get_current_user_id() : '';
  ?>
  <script src="https://cdn.jsdelivr.net/npm/@youasked/js" data-app-key="ya_pub_…" data-label="Ask us"
          data-user-id="<?= esc_attr($id) ?>"
          data-signature="<?= $id === '' ? '' : hash_hmac('sha256', $id, YOUASKED_SECRET_KEY) ?>" async></script>
<?php });
```

The key goes in `wp-config.php`, not in the theme:

```php title="wp-config.php"
define('YOUASKED_SECRET_KEY', 'ya_sec_…');
```

### Any other language {#languages}

A hex HMAC-SHA256 of the id as text, keyed with your secret key:

| Language | The signature |
|---|---|
| Python | `hmac.new(key.encode(), user_id.encode(), hashlib.sha256).hexdigest()` |
| Ruby | `OpenSSL::HMAC.hexdigest("SHA256", key, user_id)` |
| PHP | `hash_hmac('sha256', $userId, $key)` |
| Go | `m := hmac.New(sha256.New, []byte(key)); m.Write([]byte(userID)); hex.EncodeToString(m.Sum(nil))` |
| Elixir | `:crypto.mac(:hmac, :sha256, key, user_id) \|> Base.encode16(case: :lower)` |
| C# | `Convert.ToHexString(HMACSHA256.HashData(Encoding.UTF8.GetBytes(key), Encoding.UTF8.GetBytes(userId))).ToLowerInvariant()` |
| Java 17 | `HexFormat.of().formatHex(mac.doFinal(userId.getBytes(UTF_8)))`, where `mac` is `Mac.getInstance("HmacSHA256")` with your key |
| Node | `createHmac("sha256", key).update(userId).digest("hex")` |

To check yours: the key `ya_sec_example` and the id `42` give `1a124c50e3ad26836f2aeff15c5f74a7563f792aa52fcdcb597716296b02635b`.

## Emails {#email}

To have YouAsked email someone when what they asked for ships or you reply, sign their email too and pass the same email in `user`:

```ts
const signature = await signUser(process.env.YOUASKED_SECRET_KEY!, user.id, user.email);
return Response.json({ user: { id: user.id, email: user.email, name: user.name }, signature });
```

The signature then covers `` `${id}\n${email}` ``, with the email trimmed and lowercased. YouAsked only ever emails an address your server signed, and only from live apps (the free plan counts), so nobody can make it mail an address they typed in. A signature over the id alone is still valid; the email is just dropped.

Up to 300 emails a day go out for each app. When more people are waiting, the rest go out the next day. Everyone still sees the news in your app straight away.

Prefer to tell people yourself? Use [webhooks](/docs/webhooks) and keep emails out of YouAsked entirely.
