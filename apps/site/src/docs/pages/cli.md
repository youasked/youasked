## Commands {#commands}

```pm
run youasked init
```

| Command | What it does |
|---|---|
| `youasked init` | Sets up this project, [whatever it's made with](#per-project): creates a free test app (or reuses your keys), saves the keys and puts the widget in. Safe to run again. `--dry-run` shows what it would do first. |
| `youasked watch` | When someone writes in, your coding agent finds the likely cause and drafts a reply for you to check. See [below](#watch). |
| `youasked connect` | Saves the app's secret key where this project keeps its keys. Your browser opens, you tap **Connect**, and it's there. |
| `youasked doctor` | Checks the keys, that the widget is in your code, and that the API accepts the keys. Says whether the app is live or in test mode. `--send` also sends a test request and removes it. Exits with 1 if something is wrong. |
| `youasked open` | Prints your dashboard address, `https://app.youasked.dev`. |
| `youasked help` | Lists the commands and flags. |

It runs on Node 18 or later, also when your project isn't JavaScript. Without Node, [one request](/install#without-node) makes the app. In a JavaScript project it uses your package manager, going by `packageManager` in `package.json` or your lock file (pnpm, yarn, bun, npm), also when that's at the root of a monorepo.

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
| `--yes`, `-y` | Take every default: the app name from your project or its folder, the floating launcher, signed-in users if it recognises your auth library (anonymous otherwise), and the agent files. |
| `--dry-run` | Show what it would send and change, line by line, and stop. Nothing is sent or written. |
| `--keys-only` | Create the app and save its keys, in any folder. Doesn't install anything or touch your code. It prints what to add yourself, and the colour that makes the widget match. |
| `--name "My App"` | The app's name, which your users see. The default is what your site calls itself, or the name of the project or its folder. |
| `--readers only-you` or `--readers everyone` | [Who can read what people write](/docs/private-mode). `only-you` when you leave it out: each person has their own conversation with you. `everyone` makes a shared list people can read and vote on. |
| `--no-install` | Don't install the package; print the command instead. |
| `--key ya_pub_…` | Use an app you already have, instead of creating one. When the rest is done your browser opens once: tap **Connect** and its secret key is saved too, so nobody copies it anywhere. |
| `--secret ya_sec_…` | Its secret key, if you'd rather pass it yourself. |
| `--api <url>` | A different API server, for [self-hosting](/docs/self-host). Also read from `YOUASKED_API_URL`. |

## What init sends to YouAsked {#sends}

One request, to `POST https://api.youasked.dev/v1/signup`, with four things: the app's name, who can read what people write, the kind of project it found (`next-app`, `django`, `expo`…) and which tool ran it (`claude-code`, `codex`, `person`…). Nothing about your code, your files or you, and it needs no account, email or card. Like any website, we see the network address the request came from. We use it to limit how many apps one address can make in a day, then delete it.

What comes back is a **test app**: a publishable key, a secret key and a claim link. It costs nothing and answers on `localhost` and in development builds only. Whoever opens the claim link and signs in owns it, and that turns it on for the people who use the app. An app nobody claims just stays a test app.

With `--key`, `init` uses that app and creates nothing. If nobody taps **Connect** (a coding agent waits 90 seconds, a person gets 10 minutes), or there's no browser on that computer, the setup still finishes: the widget only needs the publishable key. Run `npx youasked connect` for the secret one later.

## What init does per project {#per-project}

| Project | Package | Keys saved in | What it changes |
|---|---|---|---|
| Next.js App Router | `@youasked/react` | `.env.local` | Writes `components/feature-requests.tsx`, wraps `{children}` in `app/layout.tsx`; with sign-in, `app/api/youasked/identity/route.ts`, complete for Supabase, Clerk, Better Auth and Auth.js; optionally a `/feedback` page |
| Next.js Pages Router | `@youasked/react` | `.env.local` | Wraps `<Component />` in `pages/_app.tsx`; identity route `pages/api/youasked/identity.ts`. With pages in both `app` and `pages`, both are done |
| Vite | `@youasked/react` | `.env.local` | Wraps `<App />`, `<RouterProvider />` or whatever else `src/main.tsx` renders |
| TanStack Start | `@youasked/react` | `.env.local` | Wraps `{children}` in `src/routes/__root.tsx` |
| Remix, React Router | `@youasked/react` | `.env` | Wraps `<Outlet />` in `app/root.tsx` |
| Create React App | `@youasked/react` | `.env.local` | Wraps `<App />` in `src/index` |
| React 16 or 17 | `@youasked/js` | As above | Starts the widget at the end of the file that starts your app. This build brings its own renderer, so your React version doesn't matter |
| Expo, React Native | `@youasked/react-native` | `.env.local` | Installs AsyncStorage and expo-haptics, writes `components/FeatureRequests.tsx` and wraps what `app/_layout.tsx` (or `App.tsx`) returns in it |
| Vue, Svelte, Angular, plain Vite | `@youasked/js` | `.env` | Starts the widget at the end of the file that starts your app, like `src/main.ts` |
| SvelteKit, Nuxt | `@youasked/js` | `.env` | Starts it in `src/hooks.client.ts`, or a client plugin |
| Astro | `@youasked/js` | `.env` | A `<script>` in your base layout |
| Django, Rails, Laravel, Phoenix, Symfony, ASP.NET, Flask, FastAPI, Express, Spring Boot, Go, Rust | None | `.env` | One script tag in the page the others are built from: `base.html`, `application.html.erb`, `app.blade.php` and so on. If every page is whole by itself, one in each |
| PHP | None | `~/.config/youasked`, or `.env` if the site is in a folder like `public` | One script tag in every whole page, or in the footer they share. Emails and exports are left out |
| Jekyll, Hugo, Eleventy | None | `.env` | One script tag in the base layout |
| Plain HTML | None | `~/.config/youasked` | One script tag in every page, except error pages. Run it again after adding pages. |
| Electron | As above | `~/.config/youasked` | The same as for a website made that way |
| WordPress theme | None | `~/.config/youasked` | One script tag in `footer.php`. Block themes have no such file, so there it's a few lines in `functions.php` |
| Xcode project | Swift package | `.env` | Adds the package to your app's target and starts it in your `App` file. With several iPhone apps in one project, an app for the Mac too, an `App` file that an extension also compiles, or UIKit, XcodeGen or Tuist, it prints the steps |
| Android (Gradle) project | JitPack | `.env` | Creates the app and prints the steps |

The keys are named `YOUASKED_SECRET_KEY` and `YOUASKED_KEY`, with `NEXT_PUBLIC_`, `VITE_`, `REACT_APP_` or `EXPO_PUBLIC_` in front of the second where a framework asks for it. The publishable one is also written into the code, so a deploy or an EAS build works without setting anything.

`init` never overwrites a value that is already set, and adds the env file to `.gitignore`. After a fresh clone it finds the publishable key in the code and stays with that app, and a widget you've moved somewhere else stays where you put it. A secret key never goes in a file that git has: if your project has its `.env` in git, as Symfony does, the keys go in `.env.local`. Some folders get handed out as they are. Anyone can open the files of a plain HTML site, a WordPress theme, a PHP site without a `public` folder, or a server project with its `index.html` right at the top. Electron and Flutter can pack the whole folder into your app. There the keys are kept in your home folder instead.

If the package can't be installed, `init` stops before it touches your code, and the next run goes on with the same app. Does your project already have a component called `FeatureRequests`? Then it leaves your code alone and prints what to add, under another name. There's no widget for Flutter or Mac apps yet, and it says so before making anything.

When it can't be sure where something goes (two base templates, say, or an entry file that isn't in the usual place), it leaves the file alone and prints the exact code to paste. If your site has a [Content-Security-Policy](/docs/troubleshooting#csp), it says what to allow. The widget comes out in the colour of your app's main button, wherever that's set: a Tailwind class, a CSS rule, or a MUI, Ant Design, Chakra or Expo theme. If your page names its main colour, as shadcn/ui does, there's nothing to write because the widget [reads it by itself](/docs/theming#auto).

`init` can also add a Claude Code skill (`.claude/skills/youasked/SKILL.md`) and a short YouAsked section in `AGENTS.md`, so your agent knows how the widget is set up.

A new app made by `init` starts in [test mode](/docs/test-mode). Claim it with the link `init` prints to see it in the dashboard. The link is also saved as a comment above the keys in the env file, and `youasked doctor` shows it again, even if that comment is gone.

## What doctor checks {#doctor}

1. The publishable key is set (a failure) and the secret key is set (a warning: you only need it for signed-in users and for your agent; `youasked connect` saves it).
2. In a JavaScript project: the SDK package is in `package.json` and installed.
3. The widget is in your code, and which file it's in: `<YouAsked>` or `<FeatureRequests>`, a call to `init`, the script tag, or `YouAsked.configure` in Swift and Kotlin. If `init` wrote a component and nothing uses it yet, it says so. The key it uses has to be the one you saved. In a Next.js app with pages in both `app` and `pages`, it tells you if only one of them has it. For an iPhone or Android app it also checks that the package is in your project, that something opens the widget, and that a file you share with a Mac app or an extension still builds there.
4. The API accepts the publishable key, and whether the app is live or in test mode.
5. The API accepts the secret key.
6. With `--send`: a real request goes through. It sends one the way the widget does on `localhost`, reads it back with your secret key and removes it. The request is private, so it never shows on a public board. If you connected Telegram, Slack or Discord, you'll get the usual ping.
