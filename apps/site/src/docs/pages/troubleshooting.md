## Nothing appears {#nothing}

1. **Run the doctor.** `npx youasked doctor` in the project root finds most problems: a missing key, the package not installed, the provider not in your source, or a key the API rejects.
2. **Check for a test mode warning.** `[youasked]` in the browser console or `[YouAsked]` in Metro, Xcode or Logcat means the app is in [test mode](/docs/test-mode) and this isn't a development client. Use `localhost` or a debug build, or pick a plan.
3. **Check the trigger.** With `trigger="none"` there is no launcher; something has to open the sheet, like an [entry point](/docs/entry-points) or `open()`.
4. **Check the provider.** Entry points render nothing outside `<YouAsked>` (or `.youAsked()` on iOS, `YouAskedHost` on Android). In Next.js the provider must be in a `"use client"` component.
5. **Seeing sample requests?** The widget has no key, so it's showing a demo. **Check the key's variable name.** It must reach client code: `NEXT_PUBLIC_`, `VITE_`, `REACT_APP_` or `EXPO_PUBLIC_`. Restart the dev server after editing an env file.

## The widget works on localhost but not on my domain {#domain}

That's test mode. Claim the app in your workspace (your first app is live free), or pick a plan for more apps; nothing in your code changes. Until then, the API answers `402 test_mode` on any non-local address.

## 403 origin_not_allowed {#origin}

You set **Allowed origins** in the dashboard settings and this website isn't on it. Add the exact origin, with scheme and port (`https://www.acme.app` and `https://acme.app` are different), or clear the list to allow any website.

## It stays anonymous, or ready is stuck {#ready}

- `ready={false}` holds the widget until you set it to `true`. If your identity fetch fails without settling, it stays held. Set `ready` to `true` in both the success and the error path, as in the [identity example](/docs/identity#react).
- `401 bad_signature`: the signature was made with a different secret key (keys are per app), or over a different id than the one you pass in `user.id`. Numbers and strings sign the same (`42` and `"42"`).
- `401 signature_required`: **Require signed users** is on and this user has no signature.

## My secret key ended up in the browser {#leaked-secret}

If `YOUASKED_SECRET_KEY` was ever given a `NEXT_PUBLIC_`, `VITE_`, `REACT_APP_` or `EXPO_PUBLIC_` prefix, it was shipped to the client. Rotate it in the dashboard under **Settings, Secret key**: the old one stops working at once. Then update your server and any MCP setup that uses it.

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
