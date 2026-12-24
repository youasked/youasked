# youasked

Add in-app feature requests and voting to your app in one command.

```sh
npx youasked init            # makes a free test app, saves its keys, installs the SDK, adds the widget
npx youasked doctor --send   # sends a test request and removes it again, so you know it works
```

It works out what you're running, creates a test app, saves the keys to your env file (and git-ignores it), installs the right SDK and wires it in. People signed in with Supabase, Clerk, Better Auth or Auth.js are recognised. Every file it touches is listed with what changed. If it can't edit something safely it prints the exact code to paste instead.

**What it sends us:** the app's name, the kind of project (`next-app`, `vite`, `expo`…) and which tool ran it. Nothing about your code, and no account, email or card. Add `--dry-run` to see everything it would send and change, without doing it.

Then open the claim link it prints and sign in. Your first app is live for free.

| Project | SDK | What `init` does |
|---|---|---|
| Next.js (app or pages router), Vite + React, Remix / React Router, Create React App | `@youasked/react` | Installs it and wraps your app |
| Expo / React Native | `@youasked/react-native` | Installs it, adds the provider, and prints where each entry point goes |
| Vue, Nuxt, Svelte, SvelteKit, Angular, Astro, plain Vite | `@youasked/js` | Installs it and prints the `init` call and elements for your framework |
| iOS (an `.xcodeproj` or `Package.swift`) | Swift package | Creates the app and prints the Swift Package and SwiftUI steps |
| Android (a Gradle build) | `com.github.youasked:youasked` | Creates the app and prints the Gradle and Compose steps |

## Commands

| | |
|---|---|
| `youasked init` | Set up this project. Asks for an app name and which entry points to add (floating launcher, ask bar, feature card, settings row, embedded page). |
| `youasked watch` | When someone writes in, Claude Code (or Codex, with `--agent codex`) reads your code and drafts a reply for you to check. Read-only, and nothing is sent until you send it. [How it works](https://youasked.dev/docs/cli#watch) |
| `youasked connect` | Saves the app's secret key in this project: your browser opens and you tap Connect. Nothing to copy. |
| `youasked doctor` | Checks the env vars, the install and that the API accepts your keys. `--send` also sends a test request, reads it back and removes it. |
| `youasked open` | Prints your dashboard URL. |

Options for `init`: `--yes` (take every default, no questions), `--dry-run` (show what it would do, and stop), `--keys-only` (make the app and save the keys, leave the code alone), `--name "My App"`, `--no-install`, `--key ya_pub_…` (use an app you already have; your browser opens once for its secret key), `--api <url>`.

Running `init` again is safe: it reuses the keys it finds and skips edits that are already made.

`init` also offers to add a Claude Code skill at `.claude/skills/youasked/SKILL.md` and a short section in `AGENTS.md` if you have one, so your agent knows how to add entry points and ship requests ("closes YA-12"). Pair it with [`@youasked/mcp`](../mcp) to let the agent read the requests.
