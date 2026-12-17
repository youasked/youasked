## Add the package {#install}

In Xcode, choose **File > Add Package Dependencies…** and enter:

```text
https://github.com/youasked/youasked
```

Add the `YouAsked` library to your app target. Or, in `Package.swift`:

```swift title="Package.swift"
.package(url: "https://github.com/youasked/youasked", from: "0.1.0"),
// and on your target:
.product(name: "YouAsked", package: "youasked"),
```

iOS 15 or later, SwiftUI, no third-party dependencies. Tested on iOS 18 and 26. Running `npx youasked init` in a folder with an Xcode project creates the app and prints these steps with your key filled in.

## Configure and attach {#configure}

Configure once with your publishable key (safe to ship in the app), then put `.youAsked()` on your root view:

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

Debug builds count as [test mode](/docs/test-mode), so this works before you pick a plan. If the app is in test mode on a release build, the SDK hides itself and prints `[YouAsked] This app is in test mode…` to the console. See [troubleshooting](/docs/troubleshooting).

## Pick where people ask {#entry-points}

Pass `.youAsked(trigger: .none)` to hide the launcher and place these views yourself:

```swift title="SettingsView.swift"
import SwiftUI
import YouAsked

struct SettingsView: View {
    var body: some View {
        List {
            YARequestButton(.row)
        }
    }
}
```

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
