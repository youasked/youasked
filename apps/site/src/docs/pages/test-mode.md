## What it is {#what}

Your first app in a workspace is **live**: YouAsked works in it for everyone, on the free plan. Test mode is for the other cases:

- an app made by `npx youasked init` that you haven't claimed in a workspace yet, and
- extra apps beyond your plan, for example a second app on the free plan, or apps left over after a paid plan ends.

In test mode you can still install YouAsked, ask for something in your own app and watch the request reach you. Visitors on your real domain and people using your store builds see nothing until the app is live. See [pricing](/pricing).

## Where it works {#where}

| Client | Counts as development when |
|---|---|
| Web pages | The page is on `localhost`, `127.0.0.1`, `[::1]`, `*.localhost` or `*.local`, or it's a file you opened with a double-click |
| Electron | The app opens its page from a file, as `loadFile` does, or from `localhost` |
| React Native and Expo | `__DEV__` is true (Expo Go, development builds, debug builds) |
| iOS | A debug build |
| Android | A debuggable build |

Native SDKs in development send an `x-youasked-dev: 1` header, which the API accepts only when there is no `Origin` header. A web page always goes by its origin.

Test mode also covers only the first 25 people who use the app. The 26th gets the same answer as a visitor on your real domain.

## What people see {#behaviour}

Outside development, the API answers `402` with `test_mode`:

```json
{ "error": "test_mode", "message": "This app is in test mode. It works on localhost and in dev builds until it's claimed in a workspace or on a paid plan: https://app.youasked.dev" }
```

The SDKs take that quietly: the launcher and every entry point hide themselves, your app carries on as normal, and one warning is logged (`[youasked] …` in the browser console, `[YouAsked] …` in Metro, the Xcode console or Logcat).

With no key at all, the web and React Native packages do the same on a live site or in a released app. On `localhost` and in development builds they show sample requests instead, so you can look around before you connect anything.

## Going live {#going-live}

If `npx youasked init` made the app, open the link it printed, sign in and tap **Turn on YouAsked**. Lost the link? `npx youasked doctor` prints it again. Your first app is free. For more apps, pick a plan in the dashboard. Nothing changes in your code: the same keys start answering everywhere, straight away.

To check an app from the terminal:

```pm
run youasked doctor
```

It says whether the app is **live** or in **test mode**.

## Related errors {#errors}

| Status | `error` | Why |
|---|---|---|
| 402 | `test_mode` | Not live (unclaimed, or beyond your plan's apps), and not a development client, or past the first 25 people. |
| 403 | `origin_not_allowed` | You set **Allowed origins** in the dashboard settings, and this website isn't on the list. Clear the list to allow any website. |
| 401 | `invalid_key` | The key isn't ours, or the SDK points at a different server (`apiUrl`). |

The full list is in the [API reference](/docs/api#errors).
