## Commands {#commands}

```pm
run youasked init
```

| Command | What it does |
|---|---|
| `youasked init` | Sets up this project: creates the app (or reuses your keys), saves the keys, installs the package and wires it in. Safe to run again. |
| `youasked watch` | When someone writes in, your coding agent finds the likely cause and drafts a reply for you to check. See [below](#watch). |
| `youasked doctor` | Checks the keys, the install, the wiring and that the API accepts the keys. Says whether the app is live or in test mode. Exits with 1 if something is wrong. |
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
| `--yes`, `-y` | Take every default: the app name from `package.json`, the floating launcher, anonymous users, and the agent files. |
| `--no-install` | Don't install the package; print the command instead. |
| `--key ya_pub_…` | Reuse an existing app instead of creating one. |
| `--secret ya_sec_…` | Its secret key. |
| `--api <url>` | A different API server, for [self-hosting](/docs/self-host). Also read from `YOUASKED_API_URL`. |

## What init does per project {#per-project}

| Project | Package | Env file and key | What it changes |
|---|---|---|---|
| Next.js App Router | `@youasked/react` | `.env.local`, `NEXT_PUBLIC_YOUASKED_KEY` | Writes `components/feature-requests.tsx`, wraps `{children}` in `app/layout.tsx`; with sign-in, `app/api/youasked/identity/route.ts`; optionally a `/feedback` page |
| Next.js Pages Router | `@youasked/react` | `.env.local`, `NEXT_PUBLIC_YOUASKED_KEY` | Wraps `<Component />` in `pages/_app.tsx`; identity route `pages/api/youasked/identity.ts` |
| Vite, Remix, React Router | `@youasked/react` | `.env`, `VITE_YOUASKED_KEY` | Wraps `<App />` in `src/main.tsx` (Remix: `<Outlet />` in `app/root.tsx`) |
| Create React App | `@youasked/react` | `.env`, `REACT_APP_YOUASKED_KEY` | Wraps `<App />` in `src/index` |
| Expo, React Native | `@youasked/react-native` | `.env`, `EXPO_PUBLIC_YOUASKED_KEY` | Installs AsyncStorage and expo-haptics, writes `components/FeatureRequests.tsx`, prints the wrap for your root layout |
| Vue, Nuxt, Svelte, Angular, Astro | `@youasked/js` | `.env`, `YOUASKED_KEY` | Prints where to call `init` for your framework |
| Xcode project | Swift package | `.env`, `YOUASKED_KEY` | Creates the app and prints the steps |
| Gradle project | JitPack | `.env`, `YOUASKED_KEY` | Creates the app and prints the steps |

Every project's secret key goes in `YOUASKED_SECRET_KEY`. `init` never overwrites a value that is already set, and adds the env file to `.gitignore`. It can also add a Claude Code skill (`.claude/skills/youasked/SKILL.md`) and a short YouAsked section in `AGENTS.md`, so your agent knows how the widget is set up.

A new app made by `init` starts in [test mode](/docs/test-mode). Claim it with the link `init` prints to see it in the dashboard.

## What doctor checks {#doctor}

1. The publishable key is set (a failure) and the secret key is set (a warning: you only need it to sign users and for the MCP server).
2. The SDK package is in `package.json` and installed.
3. `<YouAsked>` or `<FeatureRequests>` appears in `app`, `src`, `pages` or `components`. With `@youasked/js` it can't see your `init` call, so this is only a warning.
4. The API accepts the publishable key, and whether the app is live or in test mode.
5. The API accepts the secret key.

`doctor` needs a `package.json`, so it doesn't check Swift or Kotlin projects.
