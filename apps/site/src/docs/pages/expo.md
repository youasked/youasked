## Set it up with one command {#init}

In the project root:

```pm
run youasked init
```

It creates a free test app, writes `EXPO_PUBLIC_YOUASKED_KEY` to `.env.local`, installs `@youasked/react-native` plus the two optional helpers below, and writes a `FeatureRequests` wrapper in `components/FeatureRequests.tsx`, in your theme's main colour. It prints the line to add to your root layout rather than editing it, so do the [wrap step](#wrap) yourself.

**No account, email or card.** It sends us your app's name, the kind of project and which tool ran it, and nothing about your code. The test app it makes answers in development builds only, until you open the link it prints and sign in. `--dry-run` shows every step and stops there, and `--keys-only` leaves your code alone.

## Install the package {#install}

```pm
install @youasked/react-native
npx expo install @react-native-async-storage/async-storage expo-haptics   # optional
```

The package is plain React Native views with no native modules of its own, so it runs in Expo Go, and in the web version of your app through `react-native-web`. Both helpers are optional: AsyncStorage remembers an anonymous person's id between launches (without it the id lasts until the app closes, and you'll see a warning), and `expo-haptics` adds taps. `react-native-safe-area-context` is used when it's installed. Needs React Native 0.72 or later.

## Add your key {#keys}

```env title=".env.local"
EXPO_PUBLIC_YOUASKED_KEY=ya_pub_…
```

Only the publishable key goes in the app. The secret key signs users on your server.

**No key yet?** Leave `appKey` out. Development builds show sample requests to try, and nothing leaves the device. A released app shows nothing until there's a key.

## Wrap your app {#wrap}

In Expo Router, wrap the root `Stack` (or `Tabs`) in `app/_layout.tsx`:

```tsx title="app/_layout.tsx"
import { Stack } from "expo-router";
import { YouAsked } from "@youasked/react-native";

export default function RootLayout() {
  return (
    <YouAsked appKey={process.env.EXPO_PUBLIC_YOUASKED_KEY!}>
      <Stack />
    </YouAsked>
  );
}
```

Without Expo Router, wrap your root component in `App.tsx` the same way.

## Check it works {#check}

Run `npx expo start` and open the app in Expo Go or a development build.

> **You should see:** a round button in the bottom-right corner of the app. Tap it, ask for something, and it reaches your dashboard at [app.youasked.dev](https://app.youasked.dev).

Development builds count as [test mode](/docs/test-mode), so this works before the app is live. Nothing there? Run `npx youasked doctor` in the project root, and look for a `[YouAsked]` line in the Metro logs. More in [troubleshooting](/docs/troubleshooting).

## Pick where people ask {#entry-points}

With a bottom tab bar, lift the launcher above it with `offset` (points from the bottom, default 20), or pass `trigger="none"` and use entry points instead:

```tsx title="app/(tabs)/settings.tsx"
import { RequestButton } from "@youasked/react-native";

export default function Settings() {
  return <RequestButton variant="row" />;
}
```

`<RequestButton variant="icon" />` fits a header, and `<FeatureCard />` a home screen. All of them are on the [entry points](/docs/entry-points) page. To let people attach a screenshot ("Show us"), pass `captureScreenshot`, for example with `react-native-view-shot`.

## Sign your users {#identity}

Sign each user's id on your server, never in the app, and pass the result in:

```tsx title="app/_layout.tsx"
<YouAsked
  appKey={process.env.EXPO_PUBLIC_YOUASKED_KEY!}
  user={identity?.user}
  signature={identity?.signature}
  ready={identity !== undefined}
>
  <Stack />
</YouAsked>
```

The server side and the fetch are on the [identity](/docs/identity#react-native) page.

## Next steps {#next}

- [Theme it](/docs/theming): colours, radius and your font
- [Open it from a push notification](/docs/entry-points#from-code) with `openYouAsked`
- [Webhooks](/docs/webhooks) to send your own push when you reply
