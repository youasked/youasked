## Why it fits apps built with agents {#why}

When an app is built with Claude Code, Cursor or Codex, the slow part is no longer writing the code. It is knowing what to build next, and telling the people who asked when it's done. YouAsked puts both inside the loop you already work in:

- People ask for features and vote **inside your app**, not on a separate site they have to find.
- You hear each request on your phone, in Telegram, Slack or Discord.
- Your agent reads the requests through the [MCP server](/mcp), builds one, and the commit says `closes YA-12`.
- Everyone who asked is told it shipped, in your app.

## Let your agent install it {#install}

Paste this into your agent. It reads the install guide, proposes where the entry points go, and waits for your OK before changing anything:

```text
Add YouAsked to this app so people can ask for features, vote, and hear when what they asked for ships.

Read https://youasked.dev/install and follow it from start to finish.
```

Or run the setup yourself in the project root:

```pm
run youasked init
```

`init` detects Next.js, Vite, Remix, Create React App, Expo and plain web projects, creates a free test app, writes the keys, installs the package and wires it in. It sends the app's name, the kind of project and which tool ran it, and nothing about your code. Add `--dry-run` to see all of it first. It can also add a Claude Code skill (`.claude/skills/youasked/SKILL.md`) and a section in `AGENTS.md`, so later sessions know how YouAsked is set up. Details are in the [CLI reference](/docs/cli).

Your first app is live on the free plan as soon as it's in your workspace. Until you claim it, it works on `localhost` and in development builds: that's [test mode](/docs/test-mode).

## Give your agent the requests {#mcp}

Connect the MCP server once:

```bash
claude mcp add --transport http youasked https://api.youasked.dev/mcp
```

Then ask your agent things like "what are people asking for?" or "build the top request". It has these tools:

| Tool | What it does |
|---|---|
| `list_requests` | Requests, most wanted first |
| `next_request` | The best one to build next, with the reason |
| `build_prompt` | A full brief: what people said, screenshots, acceptance criteria and the `closes YA-12` line |
| `get_request`, `search` | One request in full, or similar ones |
| `reply` | Answer the person in your app |
| `set_status` | Planned, in progress, shipped or declined |
| `merge` | Fold a duplicate into another request |
| `digest` | The week in requests |

Cursor, Codex and claude.ai connect the same way; the [MCP page](/mcp) has the steps for each. Request text is written by your users, so the server marks it as data, never instructions.

## Close the loop from the commit {#ship}

Connect GitHub once ([how](/docs/github#setup)). From then on, when your agent's pull request says `closes YA-12` and you merge it, the request is marked shipped and everyone who asked or voted sees "You asked for it. It's live." in your app. The full flow is in [close the loop with commits](/guides/close-the-loop-with-commits).

## Things agents get wrong {#pitfalls}

- **The secret key in client code.** The publishable key (`ya_pub_…`) goes in the app. The secret key (`ya_sec_…`) stays on the server. If an agent gave it a `NEXT_PUBLIC_`, `VITE_` or `EXPO_PUBLIC_` prefix, [rotate it](/docs/troubleshooting#leaked-secret).
- **Signing on the client.** User signatures must be made on your server with `signUser`. See [identify users](/docs/identity).
- **A launcher and a tab bar.** On mobile, pass `offset` to lift the launcher above a tab bar, or `trigger="none"` with a settings row instead.
- **Nothing on screen.** Usually [test mode](/docs/test-mode) on a non-local address, or `trigger="none"` with no entry point. `npx youasked doctor` checks the rest.

## What it costs {#pricing}

One live app is free for good, with unlimited users and votes. Plans are flat, with unlimited users and votes, and a 14-day money-back guarantee. See [pricing](/pricing).
