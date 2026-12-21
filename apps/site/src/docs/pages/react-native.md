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

## Next steps {#next}

- [Theme it](/docs/theming)
- [Webhooks](/docs/webhooks), to send a push notification when you reply
- [Example app](https://github.com/youasked/youasked/tree/master/packages/react-native/example) with every component in demo mode
