People open it from a round button in your app, a row in your settings or a screen of its own, whichever suits it. They ask for something, or vote and comment on what someone else already asked for, and see what's planned and what has shipped. They don't need an account. You hear about it in Telegram, Slack, Discord or your dashboard. When you ship it, everyone who asked is told inside your app. One app is free, with unlimited users and votes.

## Set it up with one command {#init}

In the folder with your Xcode project:

```pm
run youasked init
```

It makes a free test app, adds the Swift package to your project and starts YouAsked in your `App` file, in your accent colour. No account, email or card. `--dry-run` shows every change first.

> **You should see:** build and run, and there's a round button in the bottom-right corner. Tap it, ask for something, and it's in your dashboard once you've opened the link `init` printed.

It needs Node 18 or later. No Node on this Mac? [One request](/install#without-node) makes the test app, and the steps below do the rest. When a project has more than one iPhone app in it, also runs [on the Mac](#mac), is made by XcodeGen or Tuist, or uses UIKit, `init` leaves the code alone and prints the steps below with your key filled in.

## Or add the package yourself {#install}

In Xcode, choose **File > Add Package Dependencies…** and enter:

```text
https://github.com/youasked/youasked
```

Add the `YouAsked` library to your app target. Or, in `Package.swift`:

```swift title="Package.swift"
.package(url: "https://github.com/youasked/youasked", from: "0.4.3"),
// and on your target:
.product(name: "YouAsked", package: "youasked"),
```

iOS 15 or later, SwiftUI, no third-party dependencies. Tested on iOS 18 and 26.

## Configure and attach {#configure}

Configure once with your publishable key, then put `.youAsked()` on your root view. The key comes from `npx youasked init`, from [the dashboard](https://app.youasked.dev/start) or from [one request](/install#without-node), and it's safe to ship in the app:

```swift title="MyApp.swift"
import SwiftUI
import YouAsked

@main
struct MyApp: App {
    init() {
        YouAsked.configure(appKey: "ya_pub_…")
    }

    var body: some Scene {
        WindowGroup {
            ContentView()
                .youAsked()   // the launcher, cards, the occasional prompt and the sheet
        }
    }
}
```

`.youAsked()` takes `trigger` (`.floating` or `.none`), `position` (`.bottomTrailing` or `.bottomLeading`), `label`, `offset` (points, default 20, to clear a tab bar) and `cards`. Prefer a container? `YouAskedHostView { ContentView() }` takes the same options.

## Check it works {#check}

Run a debug build in the simulator.

> **You should see:** a round button in the bottom-right corner. Tap it for a native sheet, ask for something, and it reaches your dashboard at [app.youasked.dev](https://app.youasked.dev).

Debug builds count as [test mode](/docs/test-mode), so this works before the app is live. If the app is in test mode on a release build, the SDK hides itself and prints `[YouAsked] This app is in test mode…` to the console. See [troubleshooting](/docs/troubleshooting).

## Pick where people ask {#entry-points}

Pass `.youAsked(trigger: .none)` to hide the launcher and place these views yourself:

```swift title="SettingsView.swift"
import SwiftUI
import YouAsked

struct SettingsView: View {
    var body: some View {
        List {
            YARequestButton(.row)
                .listRowInsets(EdgeInsets()) // the row brings its own padding
        }
    }
}
```

The row has the same background as the sheet. In dark mode, `background: Color(.secondarySystemGroupedBackground)` in your [appearance](#appearance) makes both match the rest of a grouped list.

| View | Use it for |
|---|---|
| `YAAskBar()` | A chat-style input at the top of a screen |
| `YAFeatureCard(limit: 3)` | Top requests with vote buttons |
| `YARequestButton(.pill)`, `(.icon)`, `(.row)` | A pill, a round header button with a dot, or a settings row |
| `YAAskAbout(topic: "charts")` | A quiet link next to a feature |
| `YAAskForIt(query: searchText)` | Empty search results |
| `YAFeatureBoard(start: .board)` | The whole experience inline |

Open it from code with `YouAsked.open()`, `YouAsked.open(topic: "charts")`, `YouAsked.open(.new, draft: "Export to Excel")` or `YouAsked.open(requestId:)`, and close it with `YouAsked.close()`. `YouAsked.unseenCount` is the number of unseen replies and ship notices, for your own badge.

## Sign your users {#identity}

After sign-in, fetch a signature from your server and identify the user before the sheet opens. Pass `nil` on sign-out:

```swift
import YouAsked

let identity = try await api.youAskedIdentity()   // your own call, behind your own auth
YouAsked.identify(user: YouAskedUser(id: identity.userId, name: identity.name), signature: identity.signature)

// signed out
YouAsked.identify(user: nil, signature: nil)
```

Never put the secret key in the app. The server side is on the [identity](/docs/identity) page.

## Match your app {#appearance}

```swift
YouAsked.appearance = Appearance(
    accent: Color(red: 0.42, green: 0.27, blue: 0.95),
    radius: 16,
    buttonRadius: .pill,
    font: "Inter"
)
```

Light and dark follow the phone. `YouAsked.appName`, `appIcon`, `greeting` and `title` change the words and the icon in the sheet. Every field is on the [theming](/docs/theming#swift) page.

## Try it without a backend {#demo}

`YouAsked.configureDemo(appName: "Acme")` runs on sample requests with a pretend team that replies, with no key and no network. Good for SwiftUI previews and screenshots. The [example app](https://github.com/youasked/youasked/tree/master/packages/swift/Example) uses it.

## Questions people ask {#questions}

### Can people vote without signing in? {#without-sign-in}

Yes. Each install gets its own random id, so people can ask and vote straight away, one vote per request. If they sign in to your app, [sign their id](#identity) and their requests and votes follow them to their other devices.

### Does my app need a server? {#server}

No. The package talks to YouAsked itself. You only need a server to [sign people in](#identity), because the secret key can't be inside an app.

### My app is UIKit. Does it work? {#uikit}

Yes. Call `YouAsked.configure(appKey:)` in your app delegate, then show the whole thing from any view controller:

```swift
import SwiftUI
import YouAsked

present(UIHostingController(rootView: YAFeatureBoard()), animated: true)
```

### Does it work in a Mac app? {#mac}

Not yet: the package is for iPhone and iPad. If one target makes both apps, set the filter next to YouAsked to **iOS** under **General > Frameworks, Libraries, and Embedded Content**, and keep our code inside `#if os(iOS)`:

```swift title="MyApp.swift"
import SwiftUI
#if os(iOS)
import YouAsked
#endif

@main
struct MyApp: App {
    init() {
        #if os(iOS)
        YouAsked.configure(appKey: "ya_pub_…")
        #endif
    }

    var body: some Scene {
        WindowGroup {
            ContentView()
                #if os(iOS)
                .youAsked()
                #endif
        }
    }
}
```

For the Mac, put [the widget](/docs/web) on a page of your website and open that page from your Help menu.

### What do I answer in App Store Connect's privacy questions? {#store-privacy}

It sends what people write, an id (a random one per install, or yours if you [sign people in](#identity)), and your app's version, the iOS version and the phone model, so you know what a problem happened on. The id and the versions are sent when your app starts YouAsked, also for people who never open it. If everyone can read the requests, what someone types is checked against existing ones as they write, and isn't kept; with [only you](/docs/private-mode), nothing they write is sent before they press Send. In Apple's list:

- **Other User Content**, **User ID** and **Other Diagnostic Data**, all for **App Functionality**. Answer that they're linked to the person, since every request keeps its id.
- **Name**, **Email Address** and **Photos or Videos** only if you pass them.
- Nothing is used for tracking.

### Can I read requests before everyone sees them? {#approve}

Yes. In your app's settings, turn on **Approve requests before they're public**. Spam is turned away and text that looks off waits for you, even with that switched off. In [private mode](/docs/private-mode) people only ever see their own requests.

### My app is still in TestFlight. Do I need this yet? {#testflight}

Not for your testers: TestFlight already takes their screenshots and comments. [This free script](/guides/testflight-feedback-api) saves them as files your coding agent can read. YouAsked is for everyone who has the app after that.

### What does it cost? {#cost}

One live app is free for good, with unlimited users, requests and votes. It shows a small "Feedback by YouAsked" line, and you're the only one in the dashboard. [Paid plans](/pricing) take the line away and add more apps and teammates.

### How is it different from WishKit? {#wishkit}

WishKit covers more of Apple's platforms: Mac, Vision Pro, Apple Watch and Apple TV as well as iPhone. YouAsked is for iPhone and iPad there, and the same board also runs on Android, React Native and the web. Both have votes, comments and a free plan. Ours shows you every request, WishKit's the first five (checked 28 December 2026). [Side by side](/alternatives/wishkit)

### Couldn't I build this myself? {#build-it}

The screen, yes: a list with a vote button is quick to make in SwiftUI. What takes longer is what's behind it: a server that keeps one vote per person, spotting two requests that mean the same thing, alerts, replies, and telling each person when theirs ships. If you'd rather keep it all in house, the package is MIT and you can [run the server yourself](/docs/self-host).
