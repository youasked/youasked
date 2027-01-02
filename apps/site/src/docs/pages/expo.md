People open it from a round button in your app, a row in your settings or a screen of its own, whichever suits it. They ask for something, or vote and comment on what someone else already asked for, and see what's planned and what has shipped. They don't need an account. You hear about it in Telegram, Slack, Discord or your dashboard. When you ship it, everyone who asked is told inside your app. One app is free, with unlimited users and votes.

## Set it up with one command {#init}

In the project root:

```pm
run youasked init
```

It creates a free test app, writes `EXPO_PUBLIC_YOUASKED_KEY` to `.env.local`, installs `@youasked/react-native` plus the two optional helpers below, writes a `FeatureRequests` wrapper in `components/FeatureRequests.tsx`, in your theme's main colour, and puts it around your root layout. If your app has a tab bar, the round button sits above it. Skip to [check it works](#check).

**No account, email or card.** It sends us your app's name, the kind of project and which tool ran it, and nothing about your code. The test app it makes answers in development builds only, until you open the link it prints and sign in. `--dry-run` shows every step and stops there, and `--keys-only` leaves your code alone.

## Install the package {#install}

```pm
install @youasked/react-native
npx expo install @react-native-async-storage/async-storage expo-haptics   # optional
```

The package is plain React Native views with no native modules of its own, so it runs in Expo Go, and in the web version of your app through `react-native-web`. Both helpers are optional: AsyncStorage remembers an anonymous person's id between launches (without it the id lasts until the app closes, and you'll see a warning), and `expo-haptics` adds taps. `react-native-safe-area-context` is used when it's installed. Needs React Native 0.72 or later.

**npm stops with `ERESOLVE`?** It can do that for any package when your project uses Expo Router and has no `react-dom` of its own: npm picks one that's too new for your React. `npx expo install react-dom` gets the one that fits, and your EAS builds work too.

## Add your key {#keys}

`npx youasked init --keys-only` makes the app and saves its keys, or make it [in the dashboard](https://app.youasked.dev/start). Write the publishable key (`ya_pub_…`) straight into the code below. It's made to be public, and it's then in every EAS build with nothing to set up.

The secret key never goes in the app. It signs users on your server.

**A different app for staging?** Use `process.env.EXPO_PUBLIC_YOUASKED_KEY`, and set it for every EAS build profile: `.env.local` doesn't reach EAS.

**No key yet?** Leave `appKey` out. Development builds show sample requests to try, and nothing leaves the device. A released app shows nothing until there's a key.

## Wrap your app {#wrap}

In Expo Router, wrap the root `Stack` (or `Tabs`) in `app/_layout.tsx`:

```tsx title="app/_layout.tsx"
import { Stack } from "expo-router";
import { YouAsked } from "@youasked/react-native";

export default function RootLayout() {
  return (
    <YouAsked appKey="ya_pub_…">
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
  appKey="ya_pub_…"
  user={identity?.user}
  signature={identity?.signature}
  ready={identity !== undefined}
>
  <Stack />
</YouAsked>
```

The server side and the fetch are on the [identity](/docs/identity#react-native) page.

## Questions people ask {#questions}

### Is it a WebView? {#webview}

No. It's drawn with React Native's own views: a sheet people can swipe away, that follows the phone's light or dark setting.

### Do I need a new build? {#new-build}

Not for the package itself. It has no native code, so it runs in Expo Go and in the development build you already have. The two optional helpers do have native code: Expo Go includes them, and a development build needs them built in once.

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
- [Theme it](/docs/theming): colours, radius and your font
- [Open it from a push notification](/docs/entry-points#from-code) with `openYouAsked`
- [Webhooks](/docs/webhooks) to send your own push when you reply
