## Commands {#commands}

```pm
run youasked init
```

| Command | What it does |
|---|---|
| `youasked init` | Sets up this project: creates a free test app (or reuses your keys), saves the keys, installs the package and wires it in. Safe to run again. `--dry-run` shows what it would do first. |
| `youasked watch` | When someone writes in, your coding agent finds the likely cause and drafts a reply for you to check. See [below](#watch). |
| `youasked connect` | Saves the app's secret key in this project. Your browser opens, you tap **Connect**, and it lands in the env file. |
| `youasked doctor` | Checks the keys, the install, the wiring and that the API accepts the keys. Says whether the app is live or in test mode. `--send` also sends a test request and removes it. Exits with 1 if something is wrong. |
| `youasked open` | Prints your dashboard address, `https://app.youasked.dev`. |
| `youasked help` | Lists the commands and flags. |

Node 18 or later. The CLI picks your package manager from `packageManager` in `package.json` or your lock file (pnpm, yarn, bun, npm).

## Let your agent draft replies {#watch}

```pm
run youasked watch
```

Run it in your app's git repository and leave it open. When someone writes in, Claude Code reads the message, looks through your code, and leaves the likely cause and a reply on your **Today** screen (and in Telegram, if you connected it). You check it and send it. Nothing goes to a user by itself.

The first time, it opens your browser: pick the app, tap **Connect**, and it saves the app's secret key in `.env.local`, which it makes sure git ignores. If the project already has `YOUASKED_SECRET_KEY`, it uses that. On a server without a browser, set that variable yourself.

It uses the Claude Code you already have, on your own plan. YouAsked never sees your code.

| Flag | Meaning |
|---|---|
| `--agent codex` | Use Codex instead of Claude Code. |
| `--since 3d` | Also look at messages from the last 3 days (`12h`, `2w`). The default is 24 hours, so a first run doesn't work through your whole backlog. |
| `--once` | Handle what is waiting, then stop. |

Messages come from strangers, so the agent is kept on a short lead:

- It works in a temporary copy of your last commit. Uncommitted files, `.env` files and key files aren't in it, and the copy is deleted when you stop.
- Claude Code gets three tools: read, search and list files. It can't run commands, change files, go online or use your other MCP servers.
- Codex runs in its read-only sandbox. That stops it changing anything, but it can read other files on your computer, so Claude Code is the safer choice.
- A draft that contains anything that looks like a key is thrown away.
- It stops at 12 messages an hour, so a busy day can't use up your plan.

It only runs while your computer is awake. Messages that arrive in between wait for you, and it picks up the last 24 hours when you start it again.

## init flags {#flags}

| Flag | Meaning |
|---|---|
| `--yes`, `-y` | Take every default: the app name from `package.json`, the floating launcher, signed-in users if it recognises your auth library (anonymous otherwise), and the agent files. |
| `--dry-run` | Show what it would send and change, line by line, and stop. Nothing is sent or written. |
| `--keys-only` | Create the app and save its keys. Doesn't install anything or touch your code, and prints the colour to pass so the widget matches. |
| `--name "My App"` | The app's name. The default comes from `package.json`. |
| `--no-install` | Don't install the package; print the command instead. |
| `--key ya_pub_…` | Use an app you already have, instead of creating one. When the rest is done your browser opens once: tap **Connect** and its secret key is saved too, so nobody copies it anywhere. |
| `--secret ya_sec_…` | Its secret key, if you'd rather pass it yourself. |
| `--api <url>` | A different API server, for [self-hosting](/docs/self-host). Also read from `YOUASKED_API_URL`. |

## What init sends to YouAsked {#sends}

One request, to `POST https://api.youasked.dev/v1/signup`, with three things: the app's name, the kind of project it found (`next-app`, `vite`, `expo`…) and which tool ran it (`claude-code`, `codex`, `person`…). Nothing about your code, your files or you, and it needs no account, email or card. Like any website, we see the network address the request came from. We use it to limit how many apps one address can make in a day, then delete it.

What comes back is a **test app**: a publishable key, a secret key and a claim link. It costs nothing and answers on `localhost` and in development builds only. Whoever opens the claim link and signs in owns it, and that turns it on for the people who use the app. An app nobody claims just stays a test app.

With `--key`, `init` uses that app and creates nothing. If nobody taps **Connect** (a coding agent waits 90 seconds, a person gets 10 minutes), or there's no browser on that computer, the setup still finishes: the widget only needs the publishable key. Run `npx youasked connect` for the secret one later.

## What init does per project {#per-project}

| Project | Package | Env file and key | What it changes |
|---|---|---|---|
| Next.js App Router | `@youasked/react` | `.env.local`, `NEXT_PUBLIC_YOUASKED_KEY` | Writes `components/feature-requests.tsx`, wraps `{children}` in `app/layout.tsx`; with sign-in, `app/api/youasked/identity/route.ts`, complete for Supabase, Clerk, Better Auth and Auth.js; optionally a `/feedback` page |
| Next.js Pages Router | `@youasked/react` | `.env.local`, `NEXT_PUBLIC_YOUASKED_KEY` | Wraps `<Component />` in `pages/_app.tsx`; identity route `pages/api/youasked/identity.ts` |
| Vite, Remix, React Router | `@youasked/react` | `.env.local` (`.env` in Remix and React Router), `VITE_YOUASKED_KEY` | Wraps `<App />` in `src/main.tsx` (Remix: `<Outlet />` in `app/root.tsx`) |
| Create React App | `@youasked/react` | `.env.local`, `REACT_APP_YOUASKED_KEY` | Wraps `<App />` in `src/index` |
| Expo, React Native | `@youasked/react-native` | `.env.local`, `EXPO_PUBLIC_YOUASKED_KEY` | Installs AsyncStorage and expo-haptics, writes `components/FeatureRequests.tsx`, prints the wrap for your root layout |
| Vue, Nuxt, Svelte, Angular, Astro | `@youasked/js` | `.env`, `YOUASKED_KEY` | Prints where to call `init` for your framework |
| Xcode project | Swift package | `.env`, `YOUASKED_KEY` | Creates the app and prints the steps |
| Gradle project | JitPack | `.env`, `YOUASKED_KEY` | Creates the app and prints the steps |

Every project's secret key goes in `YOUASKED_SECRET_KEY`. `init` never overwrites a value that is already set, and adds the env file to `.gitignore`. The widget comes out in the colour of your app's main button, wherever that's set: a Tailwind class, a CSS rule, or a MUI, Ant Design, Chakra or Expo theme. If your page names its main colour, as shadcn/ui does, there's nothing to write because the widget [reads it by itself](/docs/theming#auto).

`init` can also add a Claude Code skill (`.claude/skills/youasked/SKILL.md`) and a short YouAsked section in `AGENTS.md`, so your agent knows how the widget is set up.

A new app made by `init` starts in [test mode](/docs/test-mode). Claim it with the link `init` prints to see it in the dashboard. The link is also saved as a comment above the keys in the env file, and `youasked doctor` shows it again, even if that comment is gone.

## What doctor checks {#doctor}

1. The publishable key is set (a failure) and the secret key is set (a warning: you only need it for signed-in users and for your agent; `youasked connect` saves it).
2. The SDK package is in `package.json` and installed.
3. `<YouAsked>` or `<FeatureRequests>` appears in `app`, `src`, `pages` or `components`. With `@youasked/js` it can't see your `init` call, so this is only a warning.
4. The API accepts the publishable key, and whether the app is live or in test mode.
5. The API accepts the secret key.
6. With `--send`: a real request goes through. It sends one the way the widget does on `localhost`, reads it back with your secret key and removes it. The request is private, so it never shows on a public board. If you connected Telegram, Slack or Discord, you'll get the usual ping.

`doctor` needs a `package.json`, so it doesn't check Swift or Kotlin projects.
