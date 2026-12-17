## What it is {#what}

Until your workspace is on a paid plan, every app is in test mode. You can install YouAsked, ask for something in your own app and watch the request reach you, all for free. Visitors on your real domain and people using your store builds see nothing until you pick a plan. Every plan has a 14-day money-back guarantee; see [pricing](/pricing).

## Where it works {#where}

| Client | Counts as development when |
|---|---|
| Web pages | The page's origin is `localhost`, `127.0.0.1`, `[::1]`, `*.localhost` or `*.local` |
| React Native and Expo | `__DEV__` is true (Expo Go, development builds, debug builds) |
| iOS | A debug build |
| Android | A debuggable build |

Native SDKs in development send an `x-youasked-dev: 1` header, which the API accepts only when there is no `Origin` header. A web page always goes by its origin.

Test mode also covers only the first 25 people who use the app. The 26th gets the same answer as a visitor on your real domain.

## What people see {#behaviour}

Outside development, the API answers `402` with `test_mode`:

```json
{ "error": "test_mode", "message": "This app is in test mode. It works on localhost and in dev builds until it's on a paid plan: https://app.youasked.dev" }
```

The SDKs take that quietly: the launcher and every entry point hide themselves, your app carries on as normal, and one warning is logged (`[youasked] …` in the browser console, `[YouAsked] …` in Metro, the Xcode console or Logcat).

## Going live {#going-live}

Pick a plan in the dashboard at [app.youasked.dev](https://app.youasked.dev). If `npx youasked init` made the app, claim it first with the link it printed, or sign in and add it from there. Nothing changes in your code: the same keys start answering everywhere, straight away.

To check an app from the terminal:

```pm
run youasked doctor
```

It says whether the app is **live** or in **test mode**.

## Related errors {#errors}

| Status | `error` | Why |
|---|---|---|
| 402 | `test_mode` | Not on a plan, and not a development client, or past the first 25 people. |
| 403 | `origin_not_allowed` | You set **Allowed origins** in the dashboard settings, and this website isn't on the list. Clear the list to allow any website. |
| 401 | `invalid_key` | The key isn't ours, or the SDK points at a different server (`apiUrl`). |

The full list is in the [API reference](/docs/api#errors).
