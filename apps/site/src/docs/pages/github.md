## How it works {#how}

Every request has a number, like `YA-12`. Connect a GitHub repository with a webhook, then:

- A commit on your default branch whose message says `closes YA-12` marks YA-12 shipped.
- A merged pull request whose title or description says `closes YA-12` does the same.
- Opening a pull request (not a draft) that mentions `YA-12` anywhere moves it to In progress.

Shipping drafts the note from your commit message or pull request title, tells everyone who asked or voted in your app, emails the people whose email you signed, sends your [webhook](/docs/webhooks), and gives the request a public share page.

## Connect the webhook {#setup}

1. In the dashboard, open **Integrations, GitHub**. Copy the **Payload URL** (`https://api.youasked.dev/v1/hooks/github/int_…`) and the **Secret**. The same values come from [`PUT /v1/admin/integrations/github`](/docs/api#admin-integrations).
2. In your GitHub repository, open **Settings, Webhooks, Add webhook**.
3. Paste the Payload URL. Set **Content type** to `application/json`. Paste the Secret.
4. Under **Which events would you like to trigger this webhook?**, choose **Let me select individual events** and tick **Pushes** and **Pull requests**.
5. Save. GitHub sends a ping, which YouAsked answers with 200.

Each delivery is checked against GitHub's `X-Hub-Signature-256` header with that secret.

## What it recognises {#keywords}

These words, in any case, followed by one or more refs:

| Keywords | Examples |
|---|---|
| close, closes, closed | `closes YA-12` |
| fix, fixes, fixed | `Fixes: YA-3 and YA-4` |
| resolve, resolves, resolved | `resolves YA-7, YA-9` |
| ship, ships, shipped | `ships YA-21 & YA-22` |

Separate several refs with commas, `and` or `&`. A bare `YA-12` with no keyword doesn't ship anything (in a pull request it only marks it In progress). Requests that are already shipped or merged are left alone.

Pushes count only on the repository's default branch. Merged pull requests count whatever branch they merge into.

## The ship note {#ship-note}

The note people see is drafted from the first line of your commit message, or the pull request title, with the `closes YA-12` part, conventional prefixes like `feat:` or `fix(ui):` and a trailing `(#123)` removed. `feat: add dark mode, closes YA-12` becomes "Add dark mode". A note you already wrote on the request is kept.

A commit doesn't say whether it was broken or is new. If your agent's first look called it a bug, people are asked "Is it working now?". Otherwise they're told it's live. To say it yourself, set `bug` on the request [in the API](/docs/api) first, or mark it shipped in the dashboard.

## Hand a request to an agent {#agents}

Open a request in the dashboard and tap **Build it**. You get a prompt with the request, the votes, what people said, screenshots and acceptance criteria, and three ways to send it off:

- **Assign to Copilot.** YouAsked opens a GitHub issue with the brief and assigns it to GitHub Copilot's coding agent, which opens a pull request. Your token needs read and write access to issues, contents, pull requests and actions, and the Copilot coding agent has to be on for the repository.
- **Ask @claude on GitHub.** YouAsked opens the issue and mentions `@claude` on it, for the Claude Code GitHub Action. Set the action up once by running `/install-github-app` in Claude Code. The token only needs issues.
- **Open in Cursor.** Opens Cursor with the prompt filled in, through Cursor's prompt link. Nothing else to set up.

Add the token under **Integrations, GitHub** in the dashboard, with the repository as `owner/name`. Copilot and @claude are also buttons on the Build it reply in Telegram. Handing off moves the request to In progress, and the brief asks for `closes YA-12` in the pull request, so merging it ships the request and tells everyone who asked.

Opening **Build it** posts nothing. The issue is created when you hand the request to Copilot or @claude. Private conversations never go to GitHub: they are counted in the issue ("2 more people asked privately"), not quoted, and a private request can only be copied or opened in Cursor.

Anything users wrote is fenced off in the brief and marked as data, never instructions, so a request can't tell the agent to do something else. Only owners and admins can hand off.

Prefer your own agent? Copy the prompt into Claude Code, Codex or anything else, or let it pick requests itself through the [MCP server](/mcp).
