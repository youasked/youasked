## The launcher {#launcher}

The provider adds a round launcher in the corner by default (`trigger="floating"`). It opens a chat-style sheet with a greeting and a box to write in. Below that are the person's own conversations, or popular requests and what shipped recently when [everyone](/docs/private-mode) can read. Use `position` for the corner, `label` for text next to the icon and `offset` to lift it above a tab bar.

Pass `trigger="none"` when you'd rather place the entry points yourself. They all open the same sheet.

## Components {#components}

| Web and React Native | iOS (SwiftUI) | Android (Compose) | Use it for |
|---|---|---|---|
| `<AskBar />` | `YAAskBar()` | `AskBar()` | A chat-style input at the top of a home screen or under an empty state |
| `<FeatureCard limit={3} />` | `YAFeatureCard(limit: 3)` | `FeatureCard(limit = 3)` | Top requests with vote buttons, on a dashboard |
| `<RequestButton variant="icon" />` | `YARequestButton(.icon)` | `RequestButton(variant = Icon)` | A round header button, with a dot when something ships |
| `<RequestButton variant="row" />` | `YARequestButton(.row)` | `RequestButton(variant = Row)` | A row in a settings menu, with a badge |
| `<RequestButton variant="pill" />` | `YARequestButton(.pill)` | `RequestButton(variant = Pill)` | A tinted pill anywhere |
| `<AskAbout topic="charts" />` | `YAAskAbout(topic: "charts")` | `AskAbout(topic = "charts")` | A quiet link next to a feature |
| `<AskForIt query={q} />` | `YAAskForIt(query: q)` | `AskForIt(query = q)` | Empty search results |
| `<FeatureBoard />` | `YAFeatureBoard()` | `FeatureBoard()` | The whole experience inline, on a /feedback page |

On a website without React, the same entry points are [custom elements](/docs/web#elements) like `<youasked-feature-card>`.

### Their options {#options}

| Component | Options (defaults) |
|---|---|
| `AskBar` | `placeholder` ("An idea, or what's not working…") |
| `FeatureCard` | `heading` ("Shape what's next"), `description` ("Vote on ideas or suggest your own"), `limit` (3) |
| `RequestButton` | `variant` (`pill`, `icon` or `row`; default `pill`), `label` ("Request a feature"), `sublabel` ("Vote on what we build next", shown by `row`) |
| `AskAbout` | `topic` (required), `prompt` ("Want more from charts?") |
| `AskForIt` | `query` (required). Shows "Can't find "export"? Ask for it". |
| `FeatureBoard` | `start` (`home` or `board`), `height` (web default `min(720px, 80vh)`; native fills its parent). On Android, `startOnBoard = true`. |

On the web, every component also takes `className` and `style`; in React Native, `style`. When [only you](/docs/private-mode) can read what people write, they show a person their own conversations instead of other people's requests, and switch to wording like "Message the team".

## Open it from code {#from-code}

From any button, for example a locked feature:

```tsx
import { useYouAsked } from "@youasked/react"; // or @youasked/react-native

const { open, close, isOpen, unseenCount } = useYouAsked();
open({ view: "new", draft: "Export to Excel", topic: "locked" });
```

Outside React (a push notification handler, a plain script), use `openYouAsked(options)`, which works anywhere once the provider is mounted. On the web it is also `open()` from `@youasked/js`. Natively it is `YouAsked.open(…)` on iOS and Android.

| Option | What it does |
|---|---|
| `view` | `home` (default), `new` (composer focused), `board`, `shipped` or `mine` |
| `requestId` | Open one request. Wins over `view`. |
| `draft` | Prefill the composer. |
| `topic` | Saved with the request; the composer asks "What would make charts better?" |
| `placeholder` | Your own composer placeholder. |
| `private` | Web only: a private message to your team, even on a public board. |

`unseenCount` is the number of unseen replies and ship notices, for a badge of your own.

## More ways to ask {#more-ways}

- **Show us.** On the web, the composer has a button that lets people drag boxes over what they mean on your page; a screenshot goes with their message. The screenshot code loads only when someone taps it. In React Native, iOS and Android, pass `captureScreenshot` to turn it on.
- **What's new.** When people open the sheet they see what shipped since they last looked, with a small celebration if it was theirs. A card in the corner tells them about replies and ships (`cards={false}` turns it off).
- **Credit and early access.** Signed-in people with a name can tick "Credit me when it ships", and voters on planned requests can tap "Try it early". The admin API lists who asked for early access on each request.
- **Demo mode.** `<YouAsked demo />` (and `configureDemo` natively) needs no key and no network: sample requests and a pretend team that replies. For docs, Storybook, previews and landing pages. On `localhost` and in development builds, leaving out `appKey` does the same and says how to connect your app.
- **The corner message.** On the web, a short message from you can pop up now and then. See [theming and messages](/docs/theming#message).
