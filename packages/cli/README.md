# youasked

Add in-app feature requests and voting to your app in one command.

```sh
npx youasked init            # makes a free test app, saves its keys, adds the widget
npx youasked doctor --send   # sends a test request and removes it again, so you know it works
```

It works out what your project is made with, creates a test app, saves the keys to your env file (and git-ignores it) and puts the widget in, in the colour of your main button. In Next.js, people signed in with Supabase, Clerk, Better Auth or Auth.js are recognised. Every file it touches is listed with what changed. If it can't edit something safely it prints the exact code to paste instead.

**What it sends us:** the app's name, the kind of project (`next-app`, `django`, `expo`…) and which tool ran it. Nothing about your code, and no account, email or card. Add `--dry-run` to see everything it would send and change, without doing it.

Then open the claim link it prints and sign in. Your first app is live for free.

| Project | SDK | What `init` does |
|---|---|---|
| Next.js (app or pages router), Vite + React, TanStack Start, Remix / React Router, Create React App | `@youasked/react` | Installs it and wraps your app |
| Expo / React Native | `@youasked/react-native` | Installs it and wraps your root layout, with the button above your tab bar if you have one |
| Vue, Nuxt, Svelte, SvelteKit, Angular, Astro, plain Vite | `@youasked/js` | Installs it and starts the widget where your app starts |
| Django, Rails, Laravel, Phoenix, Symfony, ASP.NET, Flask, FastAPI, Express, Spring Boot, Go, Rust, PHP, Jekyll, Hugo, Eleventy | A script tag | Adds it to the page your others are built from |
| Plain HTML, WordPress themes | A script tag | Adds it to every page, or to the theme's footer. The keys stay outside the folder, because that's on the web. |
| iOS (an `.xcodeproj`) | Swift package | Adds the package to your app and starts it in your `App` file. With several iPhone apps in one project, an app for the Mac too, or UIKit, XcodeGen or Tuist, it prints the steps |
| Android (a Gradle build) | `com.github.youasked:youasked` | Creates the app and prints the Gradle and Compose steps |

## Commands

| | |
|---|---|
| `youasked init` | Set up this project. Asks for an app name and which entry points to add (floating launcher, ask bar, feature card, settings row, embedded page). |
| `youasked watch` | When someone writes in, Claude Code (or Codex, with `--agent codex`) reads your code and drafts a reply for you to check. Read-only, and nothing is sent until you send it. [How it works](https://youasked.dev/docs/cli#watch) |
| `youasked connect` | Saves the app's secret key in this project: your browser opens and you tap Connect. Nothing to copy. |
| `youasked doctor` | Checks the keys, that the widget is in your code, and that the API accepts the keys. Works in all of the projects above. `--send` also sends a test request, reads it back and removes it. |
| `youasked open` | Prints your dashboard URL. |

Options for `init`: `--readers only-you|everyone` (who can read what people write; only you unless you say so), `--yes` (take every default, no questions), `--dry-run` (show what it would do, and stop), `--keys-only` (make the app and save the keys, leave the code alone), `--name "My App"`, `--no-install`, `--key ya_pub_…` (use an app you already have; your browser opens once for its secret key), `--api <url>`.

Running `init` again is safe: it reuses the keys it finds and skips edits that are already made.

`init` also offers to add a Claude Code skill at `.claude/skills/youasked/SKILL.md` and a short section in `AGENTS.md` if you have one, so your agent knows how to add entry points and ship requests ("closes YA-12"). Pair it with [`@youasked/mcp`](../mcp) to let the agent read the requests.
