## Commands {#commands}

```pm
run youasked init
```

| Command | What it does |
|---|---|
| `youasked init` | Sets up this project: creates the app (or reuses your keys), saves the keys, installs the package and wires it in. Safe to run again. |
| `youasked doctor` | Checks the keys, the install, the wiring and that the API accepts the keys. Says whether the app is live or in test mode. Exits with 1 if something is wrong. |
| `youasked open` | Prints your dashboard address, `https://app.youasked.dev`. |
| `youasked help` | Lists the commands and flags. |

Node 18 or later. The CLI picks your package manager from `packageManager` in `package.json` or your lock file (pnpm, yarn, bun, npm).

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
