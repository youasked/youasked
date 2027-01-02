## Nothing appears {#nothing}

1. **Run the doctor.** `npx youasked doctor` in the project root finds most problems: a missing key, the package not installed, no widget in your code or pages, or a key the API rejects.
2. **Check for a test mode warning.** `[youasked]` in the browser console or `[YouAsked]` in Metro, Xcode or Logcat means the app is in [test mode](/docs/test-mode) and this isn't a development client. Use `localhost` or a debug build, or pick a plan.
3. **Check the trigger.** With `trigger="none"` there is no launcher; something has to open the sheet, like an [entry point](/docs/entry-points) or `open()`.
4. **Check the provider.** Entry points render nothing outside `<YouAsked>` (or `.youAsked()` on iOS, `YouAskedHost` on Android). In Next.js the provider must be in a `"use client"` component.
5. **Seeing sample requests?** The widget has no key, so it's showing a demo. Write it straight into the code. If it comes from a variable, that has to reach the browser: `NEXT_PUBLIC_`, `VITE_`, `REACT_APP_` or `EXPO_PUBLIC_` in front. Restart the dev server after editing an env file.

## The widget works on localhost but not on my domain {#domain}

That's test mode. Claim the app in your workspace (your first app is live free), or pick a plan for more apps; nothing in your code changes. Until then, the API answers `402 test_mode` on any non-local address.

**Do you read the key from an environment variable?** `.env.local` stays on your computer, so the live site doesn't have it. Write the publishable key straight into the code (it's made to be public), or set the variable where you deploy, and in every EAS build profile, then deploy again.

## My site has a Content-Security-Policy {#csp}

A **Content-Security-Policy** (a header, or a `<meta>` tag) tells browsers what a page may load, and they block the widget until it's on the list. The browser console says so. Add:

| Directive | Add | For |
|---|---|---|
| `script-src` | `https://cdn.jsdelivr.net` | The script tag. Not needed with an npm package. |
| `connect-src` | `https://api.youasked.dev` | Requests, votes and replies |
| `img-src` | `https://api.youasked.dev blob: data:` | Screenshots people attach |

If your policy has no `connect-src` or `img-src` line, copy what's in `default-src` first, because a new line replaces it. You don't need `'unsafe-inline'` for us: where styles are restricted, the widget adds its own in a way the policy allows.

Express with `helmet()` sets a policy by default, and so do some hosting templates.

## 403 origin_not_allowed {#origin}

You set **Allowed origins** in the dashboard settings and this website isn't on it. Add the exact origin, with scheme and port (`https://www.acme.app` and `https://acme.app` are different), or clear the list to allow any website.

## It stays anonymous, or ready is stuck {#ready}

- `ready={false}` holds the widget until you set it to `true`. If your identity fetch fails without settling, it stays held. Set `ready` to `true` in both the success and the error path, as in the [identity example](/docs/identity#react).
- `401 bad_signature`: the signature was made with a different secret key (keys are per app), or over a different id than the one you pass in `user.id`. Numbers and strings sign the same (`42` and `"42"`).
- `401 signature_required`: your app passed a user id without its signature. [Sign it on your server](/docs/identity), or leave `user` out and people stay anonymous.

## My secret key ended up in the browser {#leaked-secret}

If `YOUASKED_SECRET_KEY` was ever given a `NEXT_PUBLIC_`, `VITE_`, `REACT_APP_` or `EXPO_PUBLIC_` prefix, it was shipped to the client. Rotate it in the dashboard under **Settings, Secret key**: the old one stops working at once. Then update your server and any MCP setup that uses it.

## npm stops with ERESOLVE {#eresolve}

Packages you already had don't agree with each other, so npm won't add anything, ours included.

- **Expo:** it's mostly `react-dom`. Run `npx expo install react-dom`, then add YouAsked again.
- **Anywhere else:** `npm install --legacy-peer-deps` gets past it. Put `legacy-peer-deps=true` in `.npmrc`, so `npm ci` in your builds does the same.

## Expo warns about storage {#asyncstorage}

Without `@react-native-async-storage/async-storage`, an anonymous person's id lasts only until the app closes. Install it with `npx expo install @react-native-async-storage/async-storage`. Signed-in users aren't affected.

## Vue or Angular warns about unknown elements {#custom-elements}

Tell the compiler that `youasked-` tags are custom elements: `isCustomElement: (tag) => tag.startsWith("youasked-")` in Vue's compiler options, or `CUSTOM_ELEMENTS_SCHEMA` in Angular. See [any website](/docs/web#elements).

## Webhooks don't arrive {#webhooks}

Press **Send test event** in the dashboard: it shows the status code your server answered. Common causes are a redirect (not followed), a slow handler (answer within 10 seconds), or checking the signature against parsed and re-serialised JSON instead of the raw body. See [webhooks](/docs/webhooks).

## closes YA-12 didn't ship anything {#github}

Check that the webhook has **Pushes** and **Pull requests** ticked and shows green deliveries in GitHub, that the commit landed on the default branch (or the pull request was merged), and that the message has a keyword before the ref. See [ship from a commit](/docs/github#keywords).

## Still stuck {#help}

Email [hello@youasked.dev](mailto:hello@youasked.dev), or use the "Ask us" button on this page: it is YouAsked, running on this site.
