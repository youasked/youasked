## It matches on its own {#auto}

On the web, YouAsked takes after the page it's on:

- **Your main colour**, when the page names it. That's `--primary` in shadcn/ui, `--color-primary` or `--color-brand` in Tailwind 4, and the main colour of Nuxt UI, DaisyUI, Bootstrap, MUI (with CSS variables on), Mantine, Ionic, Vuetify, Element Plus, PrimeVue, Quasar, Bulma, Pico, Carbon, Web Awesome and Shoelace.
- **shadcn/ui's other tokens:** `--background`, `--card`, `--popover`, `--muted`, `--border`, `--radius` and their foregrounds.
- **Your font.**
- **Light or dark.** A `dark` or `light` class or `data-theme` on `<html>` or `<body>` decides. Without one it goes by how dark your page is, whichever element paints it, and it keeps up when that changes.

Any way of writing a colour works: hex, `oklch()`, bare channels like `222 47% 11%`. Links and small labels use a shade of your colour that stays readable, so a yellow brand is fine.

If your page doesn't name its main colour, the widget is blue until you pass `accent`. `npx youasked init` looks for the colour your buttons use and writes it in for you.

On iOS, Android and React Native, light and dark follow the phone. Everything else comes from `appearance`.

## The appearance object {#appearance}

```tsx title="App.tsx"
<YouAsked
  appKey="ya_pub_…"
  appearance={{
    accent: "var(--accent)",
    background: "var(--card)",
    radius: 16,           // cards, rows and the sheet
    buttonRadius: "pill", // buttons, the ask bar, the composer and chips
    fontFamily: "inherit",
  }}
>
  <App />
</YouAsked>
```

| Field | Web (React, `@youasked/js`) | React Native | Default |
|---|---|---|---|
| `mode` | `"auto"`, `"light"`, `"dark"` | same | `"auto"` |
| `accent` | Any CSS colour, including `var(--x)` | Hex, `rgb()`, `hsl()` | `#2B4BEE` (dark `#7D93FF`), or your page's main colour |
| `accentForeground` | CSS colour | colour | White, or near-black on an accent as light as yellow |
| `background` | CSS colour | colour | `#FFFFFF` (dark `#161D31`), or your `--popover`, `--card`, `--background` |
| `foreground` | CSS colour | colour | `#141B2D` (dark `#F4F6FA`), or your `--foreground` |
| `muted`, `surface`, `border` | CSS colours | colours | Your tokens, or mixed from the colours above |
| `radius` | Number (px) or CSS length | Number (points) | 14, or your `--radius` |
| `buttonRadius` | Number, CSS length or `"pill"` | Number or `"pill"` | Buttons follow `radius`; the ask bar and chips are round |
| `fontFamily` | CSS font family | Font name, e.g. `"Inter_600SemiBold"` | Your page's font (`inherit`) |
| `inherit` | `false` ignores your page's own theme | n/a | `true` |

In React Native, CSS variables and lengths like `"1rem"` don't apply; use colours and numbers. Leave `buttonRadius` out and each control keeps its own shape.

The script tag takes the common ones as attributes: `data-accent`, `data-mode`, `data-radius`, `data-button-radius` and `data-font`.

### iOS (Swift) {#swift}

```swift
import SwiftUI
import YouAsked

YouAsked.appearance = Appearance(
    mode: .auto,
    accent: Color(red: 0.42, green: 0.27, blue: 0.95),
    radius: 16,
    buttonRadius: .pill,   // or a number of points
    font: "Inter"          // a font name; nil is the system font
)
```

The fields are `mode`, `accent`, `accentForeground`, `background`, `foreground`, `muted`, `surface`, `border`, `radius`, `buttonRadius` and `font`. Set it before the sheet opens. `YouAsked.appName`, `appIcon` (`.url`, `.image` or `.asset("AppIcon")`), `greeting` and `title` change the words and the icon in the sheet.

### Android (Compose) {#android}

```kotlin
YouAskedHost(
    appearance = YouAskedAppearance(
        mode = YouAskedMode.Auto,
        accent = Color(0xFF6B45F2),
        radius = 16.dp,
        buttonRadius = ButtonRadius.Pill,   // or ButtonRadius.Of(10.dp)
        fontFamily = FontFamily(Font(R.font.inter)),
    ),
    appName = "Acme",
    appIcon = YouAskedIcon.Resource(R.mipmap.ic_launcher),
) { AppContent() }
```

The colour fields are the same as above; leave any at `Color.Unspecified` to derive it. `YouAskedHost` also takes `greeting`, `title`, `label`, `position` and `offset`.

## Words and the icon {#copy}

On the web and in React Native, the provider takes `appName` (in the greeting, defaulting to the name you gave the app), `appIcon` (found from your page's `apple-touch-icon` on the web; `false` hides it), `greeting` (the first message on the home screen) and `title` (the heading of the full list, default "Feature requests").

## Other languages {#languages}

On the web, everything the widget says can be in your users' language. Pass your words as `strings` and the language as `locale`, which sets how dates, times and plurals read:

```tsx
<YouAsked
  appKey="ya_pub_…"
  locale="es"
  strings={{
    reply: "Responder",
    workingNow: "¿Ya funciona?",
    working: "Ya funciona",
    stuck: "Sigue igual",
    votes_one: "{n} voto",
    votes_other: "{n} votos",
  }}
/>
```

Keep the parts in curly brackets; they can go anywhere in the sentence. Whatever you leave out stays in English, and both props can change while the page is open. `WORDS` is the full list in English, so you can hand it to your coding agent to translate:

```ts
import { WORDS } from "@youasked/react"; // or "@youasked/js"
```

Languages with more plural forms can add them, like `votes_few`. With the script tag, set `window.YouAskedOptions = { appKey: "ya_pub_…", locale: "es", strings: { … } }` in an inline `<script>` above ours. What you wrote in the dashboard, such as your welcome note, is shown as you wrote it.

Needs `@youasked/react` 0.14 or `@youasked/js` 0.7 or later. The React Native, iOS and Android packages are English only for now.

## A message from you {#message}

On the web, a short message from you can pop up in the corner now and then, like a text: your photo, your name and a line you wrote, with a reply box under it. Tapping it opens the chat, where your welcome note says who you are and how quickly you reply. People write back to a person, not a form.

Set it up in the dashboard under **Your message**, with a live preview as you type. Or set it in code; props win over the dashboard:

```tsx
<YouAsked
  appKey="ya_pub_…"
  persona={{
    name: "Sam",
    role: "Made Acme",
    avatar: "https://acme.app/sam.jpg",
    intro: "I built Acme because I kept losing track of my own projects. I read every message myself.",
  }}
  nudge={{ message: "Hey! Anything I can help with?", activeSeconds: 60 }}
/>
```

`persona={false}` goes back to your app's icon and name, and `nudge={false}` turns the corner message off. Needs `@youasked/react` 0.9 or `@youasked/js` 0.3 or later.

## Nudge timing {#nudge}

The corner message (the nudge) is off until you turn it on in the dashboard or pass `nudge`. Once on:

| Setting | Default | Meaning |
|---|---|---|
| `everyDays` | 7 | Show it at most once every this many days |
| `activeSeconds` | 30 | Seconds someone has the app open on this visit before it shows |
| `skipVisits` | 1 | Visits to skip before the first time |
| `message` | none | Your line. Without one: "Got an idea for Acme?" |
| `position` | `"bottom"` | `"bottom"` or `"top"` |

Each time someone closes it, the wait doubles (up to eight times longer). It never shows while the sheet or a reply card is open, and opening the sheet any other way counts as seen.

iOS and Android show the same prompt: `YouAsked.nudge = .off`, `.on` or `.custom(NudgeSettings(…))` on iOS (custom replaces the dashboard settings), and `YouAskedHost(nudge = YouAskedNudge.Off)` or `YouAskedNudge.Custom(…)` on Android (fields you leave out come from the dashboard).
