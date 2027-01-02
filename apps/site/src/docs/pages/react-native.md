People open it from a round button in your app, a row in your settings or a screen of its own, whichever suits it. They ask for something, or vote and comment on what someone else already asked for, and see what's planned and what has shipped. They don't need an account. You hear about it in Telegram, Slack, Discord or your dashboard. When you ship it, everyone who asked is told inside your app. One app is free, with unlimited users and votes.

## Install the package {#install}

```pm
install @youasked/react-native
```

`@youasked/react-native` is drawn with plain React Native views and has no native code, so there is nothing to link. It needs React Native 0.72 or later and React 18 or later. Using Expo? Follow the [Expo guide](/docs/expo) instead.

Optional, and recommended:

```pm
install @react-native-async-storage/async-storage
cd ios && pod install
```

AsyncStorage keeps an anonymous person's id between launches. Without it the id lasts until the app closes, and the SDK logs a warning. `react-native-safe-area-context` is used for insets when it's installed.

## Wrap your app {#wrap}

Put the provider once, around your root component. The publishable key is safe to keep in the app:

```tsx title="App.tsx"
import { YouAsked } from "@youasked/react-native";
import { Navigation } from "./Navigation";

export default function App() {
  return (
    <YouAsked appKey="ya_pub_…">
      <Navigation />
    </YouAsked>
  );
}
```

## Check it works {#check}

Run a debug build with `npx react-native run-ios` or `run-android`.

> **You should see:** a round button in the bottom-right corner. Tap it to open a bottom sheet you can swipe away, ask for something, and it reaches your dashboard at [app.youasked.dev](https://app.youasked.dev).

Debug builds (`__DEV__`) count as [test mode](/docs/test-mode), so this works before the app is live. Release builds stay hidden until it is (your first claimed app is live free). Nothing there? Look for a `[YouAsked]` warning in the Metro logs and see [troubleshooting](/docs/troubleshooting).

## Pick where people ask {#entry-points}

The same components as the web package, drawn natively: `AskBar`, `FeatureCard`, `RequestButton` (`pill`, `icon` or `row`), `AskAbout`, `AskForIt` and `FeatureBoard`. Pass `trigger="none"` to hide the launcher, or `offset` to lift it above a tab bar. See [entry points](/docs/entry-points).

```tsx title="SettingsScreen.tsx"
import { RequestButton } from "@youasked/react-native";

export function SettingsScreen() {
  return <RequestButton variant="row" />;
}
```

The React Native provider also takes:

| Prop | Type | What it does |
|---|---|---|
| `captureScreenshot` | `() => Promise<{ uri: string } \| null>` | Shows the "Show us" button; return a screenshot you took. |
| `pickImage` | `() => Promise<{ uri: string } \| null>` | Lets people attach pictures to replies (up to 4, PNG, JPEG or WebP, 2 MB). |
| `appIcon` | `string \| ImageSourcePropType \| false` | A URL or `require("./icon.png")`. |
| `offset` | `number` | Points from the bottom edge, above the safe area. Default 20. |

The corner message and nudge are web only for now. Your app's version, the OS and the device model are sent with each request automatically.

## Sign your users {#identity}

Sign the user's id on your server with `signUser` and pass `user`, `signature` and `ready` to the provider. See [identity](/docs/identity#react-native).

## Questions people ask {#questions}

### Is it a WebView? {#webview}

No. It's drawn with React Native's own views: a sheet people can swipe away, that follows the phone's light or dark setting and works with the Android back button.

### Can people vote without signing in? {#without-sign-in}

Yes. Each install gets its own random id, so people can ask and vote straight away, one vote per request. If they sign in to your app, [sign their id](#identity) and their requests and votes follow them to their other devices.

### What do I answer in the App Store's and Google Play's privacy questions? {#store-privacy}

It sends what people write, an id (a random one per install, or yours if you [sign people in](#identity)), and your app's version, the system version and the phone model, so you know what a problem happened on. The id and the versions are sent when your app starts YouAsked, also for people who never open it. If everyone can read the requests, what someone types is checked against existing ones as they write, and isn't kept; with [only you](/docs/private-mode), nothing they write is sent before they press Send. None of it is for tracking or ads.

| | App Store Connect | Google Play |
|---|---|---|
| What people write | Other User Content | Other user-generated content |
| The id | User ID | Device or other IDs, and User IDs if you sign people in |
| Version and phone model | Other Diagnostic Data | Diagnostics |
| Only if you pass them | Name, Email Address, Photos or Videos | Name, Email address, Photos |

In both, the purpose is App functionality.

### Can I read requests before everyone sees them? {#approve}

Yes. In your app's settings, turn on **Approve requests before they're public**. Spam is turned away and text that looks off waits for you, even with that switched off. In [private mode](/docs/private-mode) people only ever see their own requests.

### What does it cost? {#cost}

One live app is free for good, with unlimited users, requests and votes. It shows a small "Feedback by YouAsked" line, and you're the only one in the dashboard. [Paid plans](/pricing) take the line away and add more apps and teammates.

### Couldn't I build this myself? {#build-it}

The screen, yes: a list with a vote button is quick to make in React Native. What takes longer is what's behind it: a server that keeps one vote per person, spotting two requests that mean the same thing, alerts, replies, and telling each person when theirs ships. If you'd rather keep it all in house, the package is MIT and you can [run the server yourself](/docs/self-host).

## Next steps {#next}

- [Other ways to collect feedback in Expo](/guides/expo-in-app-feedback): your own table, Expo Observe or Sentry, with the code
- [Theme it](/docs/theming)
- [Webhooks](/docs/webhooks), to send a push notification when you reply
- [Example app](https://github.com/youasked/youasked/tree/master/packages/react-native/example) with every component in demo mode
