People open it from a round button in your app, a row in your settings or a page of its own, whichever you like. They ask for something, or vote and comment on what someone else already asked for, and see what's planned and what has shipped. They don't need an account. You hear about it in Telegram, Slack, Discord or your dashboard. When you ship it, everyone who asked is told inside your app. One app is free, with unlimited users and votes.

## Set it up with one command {#init}

In the project root:

```pm
run youasked init
```

It recognises Vite, TanStack Start, Remix, React Router and Create React App, creates a free test app, writes the keys to `.env.local` (`.env` in Remix and React Router), installs `@youasked/react` and wraps your app where it starts, like `<App />` or `<RouterProvider />` in `src/main.tsx`. The widget comes in the colour of your main button. Skip to [check it works](#check).

**No account, email or card.** It sends us your app's name, the kind of project and which tool ran it, and nothing about your code. The test app it makes answers on `localhost` only, until you open the link it prints and sign in. `--dry-run` shows every step and stops there, and `--keys-only` leaves your code alone.

## Install the package {#install}

```pm
install @youasked/react
```

React 18 or later. The package is ESM and works in any bundler. On React 16 or 17, use [`@youasked/js`](/docs/web) instead: it brings its own renderer, and `npx youasked init` picks it for you.

On shadcn/ui, this installs it and adds a `FeatureRequests` component to wrap your app in. It follows your theme [on its own](/docs/theming#auto):

```pm
run shadcn@latest add https://youasked.dev/r/feature-requests.json
```

## Add your key {#keys}

`npx youasked init --keys-only` makes the app and saves its keys, or make it [in the dashboard](https://app.youasked.dev/start). The publishable key (`ya_pub_…`) goes straight into the code below. It's made to be public, and there's then nothing to set where you deploy.

The secret key (`YOUASKED_SECRET_KEY`) belongs on your server only.

**A different app for staging?** Read the key from a variable that reaches the browser:

| Build tool | File | Read it with |
|---|---|---|
| Vite | `.env.local` | `import.meta.env.VITE_YOUASKED_KEY` |
| Remix, React Router | `.env` | `import.meta.env.VITE_YOUASKED_KEY` |
| Create React App | `.env.local` | `process.env.REACT_APP_YOUASKED_KEY` |

Set it on your host as well, because `.env.local` stays on your computer. Never give the secret key one of these prefixes.

**No key yet?** Leave `appKey` out. On `localhost` you get sample requests to try, and nothing leaves the page. On a live site nothing shows until there's a key.

## Wrap your app {#wrap}

Put the provider once, around your app:

```tsx title="src/main.tsx"
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { YouAsked } from "@youasked/react";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <YouAsked appKey="ya_pub_…">
      <App />
    </YouAsked>
  </StrictMode>,
);
```

In Remix or React Router, wrap `<Outlet />` in `app/root.tsx` the same way. In TanStack Start, wrap `{children}` in `src/routes/__root.tsx`.

## Check it works {#check}

Start the dev server and open the app on `localhost`.

> **You should see:** a round chat-bubble button in the bottom-right corner. Tap it, ask for something, and the request appears in your dashboard at [app.youasked.dev](https://app.youasked.dev).

Nothing there? Run `npx youasked doctor` in the project root. It checks the key, the install, that `<YouAsked>` is in your source and that the API accepts the key. See [troubleshooting](/docs/troubleshooting) for the rest.

## Pick where people ask {#entry-points}

`trigger="floating"` (the default) gives you the launcher. Pass `trigger="none"` to place entry points yourself, for example a card on a dashboard:

```tsx title="src/Dashboard.tsx"
import { FeatureCard } from "@youasked/react";

export function Dashboard() {
  return <FeatureCard limit={3} />;
}
```

Or open the sheet from any button:

```tsx
import { useYouAsked } from "@youasked/react";

function ExportButton() {
  const { open } = useYouAsked();
  return <button onClick={() => open({ view: "new", draft: "Export to Excel", topic: "locked" })}>Export</button>;
}
```

Every component and option is on the [entry points](/docs/entry-points) page.

## Sign your users {#identity}

Sign each user's id on your server with `signUser` from `@youasked/react/server` (any server that runs JavaScript: Node 18+, Bun, Deno, edge functions), return it to the browser, and pass it in:

```tsx
<YouAsked
  appKey="ya_pub_…"
  user={identity?.user}
  signature={identity?.signature}
  ready={identity !== undefined}
>
  <App />
</YouAsked>
```

The full server and client code is on the [identity](/docs/identity) page.

## Questions people ask {#questions}

### Can people vote without signing in? {#without-sign-in}

Yes. Each browser gets its own random id, so people can ask and vote straight away, one vote per request. If they sign in to your app, [sign their id](#identity) and their requests and votes follow them to their other devices.

### Can it be a page instead of a button? {#own-page}

Yes. Put `<FeatureBoard start="board" />` on any route. With `trigger="none"` on `<YouAsked>`, the round button goes away.

### Does it slow my app down? {#size}

Hardly. It adds about 33 KB of JavaScript (gzipped) and makes one small request when your app opens. The list loads when someone opens it.

### Can I read requests before everyone sees them? {#approve}

Yes. In your app's settings, turn on **Approve requests before they're public**. Spam is turned away and text that looks off waits for you, even with that switched off. In [private mode](/docs/private-mode) people only ever see their own requests.

### Can people report bugs with it too? {#bugs}

Yes. They can write what went wrong, mark the spot on a screenshot, and read your answer right there. It doesn't collect crashes or error logs, so keep something like Sentry for those.

### What does it cost? {#cost}

One live app is free for good, with unlimited users, requests and votes. It shows a small "Feedback by YouAsked" line, and you're the only one in the dashboard. [Paid plans](/pricing) take the line away and add more apps and teammates.

### Couldn't I build this myself? {#build-it}

The basics, yes: two tables and a page, and [we give you the code](/guides/feature-requests-for-vibe-coded-apps#build-it-yourself). What takes longer is telling each person when theirs ships, spotting two requests that mean the same thing, replies, alerts, and doing it all again for your phone app.

## Next steps {#next}

- [Match your theme](/docs/theming)
- [Ship from a commit](/docs/github) with `closes YA-12`
- [Webhooks](/docs/webhooks) to tell users your own way
