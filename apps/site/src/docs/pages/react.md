## Set it up with one command {#init}

In the project root:

```pm
run youasked init
```

It detects Vite, Remix (and React Router) or Create React App, creates a free test app, writes the keys to `.env.local` (`.env` in Remix and React Router), installs `@youasked/react` and wraps `<App />` in `src/main.tsx` (or `<Outlet />` in Remix's `app/root.tsx`). Skip to [check it works](#check).

## Install the package {#install}

```pm
install @youasked/react
```

React 18 or later. The package is ESM and works in any bundler.

On shadcn/ui, `npx shadcn@latest add https://youasked.dev/r/feature-requests.json` installs it and adds a `FeatureRequests` component to wrap your app in. It follows your theme [on its own](/docs/theming).

## Add your key {#keys}

The variable name depends on your build tool, so the key reaches client code:

| Build tool | File | Variable | Read it with |
|---|---|---|---|
| Vite | `.env.local` | `VITE_YOUASKED_KEY` | `import.meta.env.VITE_YOUASKED_KEY` |
| Remix, React Router | `.env` | `VITE_YOUASKED_KEY` | `import.meta.env.VITE_YOUASKED_KEY` |
| Create React App | `.env.local` | `REACT_APP_YOUASKED_KEY` | `process.env.REACT_APP_YOUASKED_KEY` |

The secret key (`YOUASKED_SECRET_KEY`) belongs on your server only. Never give it one of these prefixes.

## Wrap your app {#wrap}

Put the provider once, around your app:

```tsx title="src/main.tsx"
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { YouAsked } from "@youasked/react";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <YouAsked appKey={import.meta.env.VITE_YOUASKED_KEY}>
      <App />
    </YouAsked>
  </StrictMode>,
);
```

In Remix or React Router, wrap `<Outlet />` in `app/root.tsx` the same way.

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
  appKey={import.meta.env.VITE_YOUASKED_KEY}
  user={identity?.user}
  signature={identity?.signature}
  ready={identity !== undefined}
>
  <App />
</YouAsked>
```

The full server and client code is on the [identity](/docs/identity) page.

## Next steps {#next}

- [Match your theme](/docs/theming)
- [Ship from a commit](/docs/github) with `closes YA-12`
- [Webhooks](/docs/webhooks) to tell users your own way
