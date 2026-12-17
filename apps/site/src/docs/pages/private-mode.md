## Turn it on {#setup}

In private mode the widget stops being a public board. Each person sees only their own conversations with your team, like a support chat inside your app. Nobody sees anyone else's requests, votes or comments, and there is no [public board](/docs/public-board) or share page.

Switch it on in the dashboard under **Settings**, or with the admin API:

```bash
curl -X PATCH https://api.youasked.dev/v1/admin/app \
  -H "Authorization: Bearer $YOUASKED_SECRET_KEY" \
  -H "content-type: application/json" \
  -d '{"privateMode": true}'
```

## How it works {#how}

- Your inbox becomes conversations: **Needs reply**, **All** and **Done**.
- Reply to one person, or link several people who asked for the same thing to one request. Each keeps their own conversation, follows the linked request's status, and is told in their own thread when it ships.
- Conversations written in private mode stay private if you turn it off later.
- The API enforces all of this, so older SDK versions can't show anything they shouldn't.
- On the web, the entry points switch their wording, for example "Message the team" instead of "Request a feature".

Use [signed users](/docs/identity), so every reply reaches the right person, on every device they use.

## One private message on a public board {#one-off}

Without private mode, the web SDK can still open a private message to your team: `open({ view: "new", private: true })`. Only that person and your team see it.
