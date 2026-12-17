## Telegram {#telegram}

Every new request lands in a Telegram chat with buttons for **Planned**, **Shipped**, **Reply** and **Merge**. Replying to a request's message answers the person inside your app. Connect it in the dashboard under **Integrations, Telegram**: one tap connects the shared YouAsked bot to a chat, or bring your own bot with its token.

## Slack and Discord {#slack-discord}

Paste a Slack or Discord incoming webhook URL under **Integrations** in the dashboard. You get a message for each new request and each ship. Any other https URL receives the same as plain JSON. With the [admin API](/docs/api#admin-integrations):

```bash
curl -X PUT https://api.youasked.dev/v1/admin/integrations/webhook \
  -H "Authorization: Bearer $YOUASKED_SECRET_KEY" \
  -H "content-type: application/json" \
  -d '{"url": "https://hooks.slack.com/services/…"}'
```

The format (`slack`, `discord` or `json`) is worked out from the URL, or set it with `format`.

## Your own server {#webhooks}

To tell your users yourself when you reply or ship (a push notification, an email), use signed [webhooks](/docs/webhooks).

## GitHub {#github}

Ship requests from commits and pull requests with `closes YA-12`, and hand requests to Copilot or Claude. See [ship from a commit](/docs/github).

## Your coding agent {#mcp}

The [MCP server](/mcp) lets Claude Code, Cursor, Codex or claude.ai list requests, read them, reply and mark them shipped.
