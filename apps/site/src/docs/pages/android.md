People open it from a round button in your app, a row in your settings or a screen of its own, whichever suits it. They ask for something, or vote and comment on what someone else already asked for, and see what's planned and what has shipped. They don't need an account. You hear about it in Telegram, Slack, Discord or your dashboard. When you ship it, everyone who asked is told inside your app. One app is free, with unlimited users and votes.

## Add the dependency {#install}

The library is on JitPack. Add the repository in `settings.gradle.kts`:

```kotlin title="settings.gradle.kts"
dependencyResolutionManagement {
    repositories {
        google()
        mavenCentral()
        maven("https://jitpack.io")
    }
}
```

Then the dependency (versions are the [tags](https://github.com/youasked/youasked/tags) on GitHub):

```kotlin title="app/build.gradle.kts"
dependencies {
    implementation("com.github.youasked:youasked:0.4.3")
}
```

Android 7 (API 24) or later, Jetpack Compose, Material 3. It uses `HttpURLConnection` and `org.json`, so no OkHttp or Retrofit. The `INTERNET` permission is added for you. Running `npx youasked init` in a Gradle project creates the app and prints these steps with your key filled in.

## Configure {#configure}

Once, in `Application.onCreate`, with your publishable key. It comes from `npx youasked init`, from [the dashboard](https://app.youasked.dev/start) or from [one request](/install#without-node), and it's safe to ship in the app:

```kotlin title="App.kt"
import android.app.Application
import dev.youasked.YouAsked

class App : Application() {
    override fun onCreate() {
        super.onCreate()
        YouAsked.configure(this, appKey = "ya_pub_…")
    }
}
```

Register it in your manifest with `android:name=".App"` on the `<application>` element.

## Wrap your UI {#wrap}

```kotlin title="MainActivity.kt"
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import dev.youasked.YouAskedHost

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            MyTheme {
                YouAskedHost(appName = "Acme") {   // the launcher, cards, the occasional prompt and the sheet
                    AppContent()
                }
            }
        }
    }
}
```

`enableEdgeToEdge()` lets the sheet sit flush on the keyboard.

## Check it works {#check}

Run a debug build on a device or emulator.

> **You should see:** a round button in the bottom-right corner. Tap it for a Material 3 bottom sheet, ask for something, and it reaches your dashboard at [app.youasked.dev](https://app.youasked.dev).

Debuggable builds count as [test mode](/docs/test-mode), so this works before the app is live. On a release build of an app in test mode the SDK hides itself and logs a `YouAsked` warning to Logcat. See [troubleshooting](/docs/troubleshooting).

## Pick where people ask {#entry-points}

`YouAskedHost(trigger = LauncherTrigger.None)` hides the launcher. Then use these composables anywhere inside it:

```kotlin title="SettingsScreen.kt"
import androidx.compose.runtime.Composable
import dev.youasked.RequestButton
import dev.youasked.RequestButtonVariant

@Composable
fun SettingsScreen() {
    RequestButton(variant = RequestButtonVariant.Row)
}
```

| Composable | Use it for |
|---|---|
| `AskBar()` | A chat-style input at the top of a screen |
| `FeatureCard(limit = 3)` | Top requests with vote buttons |
| `RequestButton(variant = RequestButtonVariant.Pill)`, `Icon`, `Row` | A pill, a round header button with a dot, or a settings row |
| `AskAbout(topic = "charts")` | A quiet link next to a feature |
| `AskForIt(query = searchText)` | Empty search results |
| `FeatureBoard(startOnBoard = true)` | The whole experience inline |

Open it from code with `YouAsked.open()`, `YouAsked.open(topic = "charts")` or `YouAsked.open(OpenOptions(view = OpenView.New, draft = "Export to Excel"))`, and close it with `YouAsked.close()`.

## Sign your users {#identity}

Fetch a signature from your server after sign-in and identify the user. Pass `null` on sign-out:

```kotlin
import dev.youasked.YouAsked
import dev.youasked.YouAskedUser

val identity = api.youAskedIdentity()   // your own call, behind your own auth
YouAsked.identify(YouAskedUser(id = identity.id, name = identity.name), identity.signature)

// signed out
YouAsked.identify(null)
```

Never put the secret key in the app. The server side is on the [identity](/docs/identity) page.

## Match your app {#appearance}

```kotlin
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import dev.youasked.ButtonRadius
import dev.youasked.YouAskedAppearance
import dev.youasked.YouAskedHost

YouAskedHost(
    appearance = YouAskedAppearance(
        accent = Color(0xFF6B45F2),
        radius = 16.dp,
        buttonRadius = ButtonRadius.Pill,
    ),
) { AppContent() }
```

Light and dark follow the system. Every field is on the [theming](/docs/theming#android) page.

## Try it without a backend {#demo}

`YouAsked.configureDemo(this)` runs on sample requests with a pretend team, no key and no network. The [sample app](https://github.com/youasked/youasked/tree/master/packages/android/sample) uses it when no key is set.

## Questions people ask {#questions}

### Can people vote without signing in? {#without-sign-in}

Yes. Each install gets its own random id, so people can ask and vote straight away, one vote per request. If they sign in to your app, [sign their id](#identity) and their requests and votes follow them to their other devices.

### Does my app need a server? {#server}

No. The library talks to YouAsked itself. You only need a server to [sign people in](#identity), because the secret key can't be inside an app.

### What do I answer in Google Play's Data safety form? {#store-privacy}

It sends what people write, an id (a random one per install, or yours if you [sign people in](#identity)), and your app's version, the Android version and the phone model, so you know what a problem happened on. The id and the versions are sent when your app starts YouAsked, also for people who never open it. If everyone can read the requests, what someone types is checked against existing ones as they write, and isn't kept; with [only you](/docs/private-mode), nothing they write is sent before they press Send. In Google's list:

- **Other user-generated content**, **Device or other IDs** and **Diagnostics**, all collected for **App functionality**.
- **User IDs** if you sign people in, and **Name**, **Email address** or **Photos** only if you pass them.
- It's sent over HTTPS, and nothing is used for ads.

### Can I read requests before everyone sees them? {#approve}

Yes. In your app's settings, turn on **Approve requests before they're public**. Spam is turned away and text that looks off waits for you, even with that switched off. In [private mode](/docs/private-mode) people only ever see their own requests.

### What does it cost? {#cost}

One live app is free for good, with unlimited users, requests and votes. It shows a small "Feedback by YouAsked" line, and you're the only one in the dashboard. [Paid plans](/pricing) take the line away and add more apps and teammates.

### Couldn't I build this myself? {#build-it}

The screen, yes: a list with a vote button is quick to make in Compose. What takes longer is what's behind it: a server that keeps one vote per person, spotting two requests that mean the same thing, alerts, replies, and telling each person when theirs ships. If you'd rather keep it all in house, the package is MIT and you can [run the server yourself](/docs/self-host).
