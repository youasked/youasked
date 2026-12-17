## The gap this closes {#gap}

Someone asks for a feature. Weeks later you build it, merge it, and move on. The person who asked never finds out, so they never come back to try it, and they stop asking.

Closing the loop means the people who asked hear it shipped, without you remembering who they were. With YouAsked it hangs off something you already do: writing a commit message.

## What happens when you ship {#what-happens}

Every request in YouAsked has a number, like `YA-12`. Merge a pull request titled `Add dark mode, closes YA-12` (or push a commit with that message to your default branch) and:

1. YA-12 moves to **Shipped**, with a ship note drafted from your message: "Add dark mode".
2. Everyone who asked for it or voted on it sees it the next time they open your app: a card in the corner that says **You asked for Dark mode. It's live.**
3. People whose email you [signed](/docs/identity#email) get an email.
4. Your server gets a signed [`request.shipped` webhook](/docs/webhooks) per person, so you can send your own push notification.
5. If your app has a [public board](/docs/public-board), the request gets a share page at `youasked.dev/your-app/shipped/12`.

Each person is told once, however many times the request changes afterwards.

## Set it up {#setup}

1. **Add YouAsked to your app.** `npx youasked init` in a JavaScript project, or follow the guide for [iOS](/docs/ios), [Android](/docs/android) or [any website](/docs/web). Users can now ask and vote inside your app.
2. **Connect GitHub.** In the dashboard under **Integrations, GitHub**, copy the payload URL and secret into a repository webhook for **Pushes** and **Pull requests**. The exact clicks are in [ship from a commit](/docs/github#setup).
3. **Write the ref.** Put `closes YA-12` in the commit message, or in the pull request's title or description.

## Writing the message {#messages}

Any of `close`, `closes`, `closed`, `fix`, `fixes`, `fixed`, `resolve`, `resolves`, `resolved`, `ship`, `ships` and `shipped` works, in any case, before one or more refs:

```text
feat: add dark mode, closes YA-12
Fix CSV export for large teams. Fixes YA-31 and YA-34
ships YA-7, YA-9 & YA-10
```

- A commit counts when it lands on your default branch. A pull request counts when it is merged, into any branch.
- Opening a pull request (not a draft) that mentions `YA-12` anywhere moves the request to **In progress**, so voters see it is being worked on.
- The ship note drops conventional prefixes (`feat:`, `fix(ui):`) and a trailing `(#123)`. A note you already wrote on the request is kept.

## Let a coding agent write the commit {#agents}

YouAsked's **Build it** button turns a request into a brief for a coding agent: the request, the votes, what people said, screenshots, and acceptance criteria that end with `closes YA-12`. Assign it to GitHub Copilot's coding agent, mention `@claude` for the Claude Code GitHub Action, or open it in Cursor. When you merge the agent's pull request, the request ships and the people who asked are told. See [hand a request to an agent](/docs/github#agents).

Agents in your editor can do the same through the [MCP server](/mcp): `next_request` picks what to build, `build_prompt` writes the brief.

## Shipping without GitHub {#without-github}

The same thing happens however the request reaches **Shipped**:

- The dashboard, or the **Shipped** button on the request's Telegram message.
- The admin API: `PATCH /v1/admin/requests/:id` with `{ "status": "shipped", "shipNote": "…" }`. See the [API reference](/docs/api).
- Your coding agent, with the MCP server's `set_status` tool.

## Tell people your own way {#webhooks}

If you'd rather send the news yourself, as a push notification or from your own email, connect a [webhook](/docs/webhooks). Each `request.shipped` event carries the user id your app signed and the request:

```json title="request.shipped"
{
  "type": "request.shipped",
  "data": {
    "user": { "id": "the-user-id-you-signed" },
    "request": { "ref": "YA-12", "title": "Dark mode", "status": "shipped" },
    "shipNote": "Add dark mode"
  }
}
```

Look the user up by `data.user.id` and send them the note. Verify the `YouAsked-Signature` header first, as shown in the [webhooks guide](/docs/webhooks#verify).
