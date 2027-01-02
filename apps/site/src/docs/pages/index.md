## Quickstart {#quickstart}

In the folder of your website or app, run:

```pm
run youasked init
```

It works out what your project is made with, creates a free test app, saves the keys and adds the widget. That covers Next.js, React, Vue, Svelte, Angular, Expo, Django, Rails, Laravel, WordPress, plain HTML and [more](/docs/cli#per-project). No account, email or card is needed, and it sends nothing about your code ([what it sends](/docs/cli#sends)). Only `localhost` and development builds get answers until you open the link it prints and sign in. Then:

1. Start your app on `localhost`, or a development build on a phone or simulator.
2. Tap the round button in the corner (or the entry point you picked) and ask for something.
3. The request lands in your dashboard at [app.youasked.dev](https://app.youasked.dev). Connect [Telegram, Slack or Discord](/docs/integrations) to get it on your phone.

Not sure it worked? `npx youasked doctor --send` checks the keys and the code, sends a test request and removes it again.

A SwiftUI app? The same command, in the folder with your Xcode project: see [iOS](/docs/ios). For Kotlin, `youasked init` makes the app and prints the steps, which are in the [Android](/docs/android) guide.

## Let your coding agent do it {#agent}

Paste this into Claude Code, Codex or Cursor. The agent reads the [install guide](/install), proposes where the entry points go, and waits for your OK before changing anything.

```text
Add YouAsked to this app so people can ask for features, tell me what's broken, and hear when it's live.

Read https://youasked.dev/install and follow it from start to finish.
```

## How it fits together {#concepts}

- **Two keys.** The publishable key (`ya_pub_…`) goes in your app. The secret key (`ya_sec_…`) stays on your server, where it signs users and calls the [admin API](/docs/api#admin-api).
- **People.** Visitors are anonymous by default, one id per device. If your app has sign-in, [sign each user's id](/docs/identity) so their requests and votes follow them.
- **Requests.** Each one gets a number like `YA-12`, votes, comments and a status: open, planned, in progress, shipped or declined.
- **Who can read them.** You choose when you set the app up. **Only you**: each person has their own conversation with you. **Everyone**: a shared list people can read, vote on and join in. See [who can read it](/docs/private-mode).
- **Shipping.** Mark a request shipped in the dashboard, from Telegram, through the API, or by writing [closes YA-12](/docs/github) in a commit. Everyone who asked or voted is told in your app, by email if you signed their email, and through your [webhook](/docs/webhooks).
- **Fixing something.** When you mark it shipped, choose **It was broken**. Your web app, React Native app (from 0.4.5) or Android app (from 0.4.3) then asks the people who told you "Is it working now?". A no opens the request again, with what they see. Swift apps only say it's live for now.
- **Free plan and test mode.** Your first app is live free. An unclaimed app, or one beyond your plan, answers only on localhost and in development builds for its first 25 people. See [test mode](/docs/test-mode).

## Example apps {#examples}

Every SDK has a runnable example in the [repo](https://github.com/youasked/youasked):

| Example | What it shows | Run it |
|---|---|---|
| [`packages/react-native/example`](https://github.com/youasked/youasked/tree/master/packages/react-native/example) | Every React Native component, in demo mode (no key needed) | `npm install` then `npm start` in that folder |
| [`packages/swift/Example`](https://github.com/youasked/youasked/tree/master/packages/swift/Example) | Every SwiftUI entry point on the demo backend | `xcodegen generate`, then open `YouAskedExample.xcodeproj` |
| [`packages/android/sample`](https://github.com/youasked/youasked/tree/master/packages/android/sample) | `YouAskedHost` and every composable, demo mode without a key | `./gradlew :sample:installDebug` in `packages/android` |
| [`packages/react/playground`](https://github.com/youasked/youasked/tree/master/packages/react/playground) | Every React entry point against a local API | Run the API locally, `node packages/react/playground/seed.mjs`, then `npm run playground -w @youasked/react` |

To try the web or React Native widget without any setup, add `<YouAsked>` and leave out the key. On `localhost` and in development builds it runs on sample requests, and nothing leaves the page. Pass `demo` to get the same anywhere, with a pretend team that replies.

## Who it is for, and limits {#limits}

- Apps with users who would ask you for things: SaaS, mobile apps, side projects. It works best when you reply and ship.
- One live app is free for good, with unlimited users. Paid plans add more apps, teammates and no badge, with a 14-day money-back guarantee. See [pricing](/pricing).
- YouAsked is new: out since October 2026, and already running in live apps, starting with our own. In the 30 days to 24 December 2026 the API answered about 54,000 requests without a server error. If it can't be reached, your app carries on as normal.
- Your data is yours: export every request from the dashboard at any time, or [run the server yourself](/docs/self-host).
- People can tell you what's broken too, and you answer them in your app. In a new app only you can read it, unless you choose [Everyone](/docs/private-mode).
- It isn't a help desk with tickets, and it doesn't collect crashes, error logs or analytics.
