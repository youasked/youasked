## Turn it on {#setup}

A public board is for apps where [everyone can read](/docs/private-mode) what people write. New apps start with only you, so choose **Everyone** in Settings first.

A public board puts your requests, roadmap and changelog at `youasked.dev/your-app`, where people and search engines can find them. Set a slug and switch it on in the dashboard, or with the admin API:

```bash
curl -X PATCH https://api.youasked.dev/v1/admin/app \
  -H "Authorization: Bearer $YOUASKED_SECRET_KEY" \
  -H "content-type: application/json" \
  -d '{"slug": "your-app", "publicBoard": true, "description": "What your app does."}'
```

Slugs are 3 to 40 characters of lowercase letters, numbers and dashes. A few are reserved (like `docs` and `pricing`), and each one can only be used once.

## The pages {#pages}

| Page | Shows |
|---|---|
| `youasked.dev/your-app` | Open, planned and in-progress requests by votes |
| `youasked.dev/your-app/roadmap` | Planned, in progress and recently shipped |
| `youasked.dev/your-app/changelog` | Everything shipped, newest first, with your ship notes |
| `youasked.dev/your-app/shipped/12` | One shipped request, how many people asked, and a share image |

The same data is available as JSON from the [public API](/docs/api#public-api).

## What stays private {#privacy}

Public pages show titles, vote counts, statuses, ship notes and, for people who ticked "Credit me when it ships", their first name. They never show emails, user ids, the text of a request or comments. Private conversations never appear.

A shipped request's share page works even when the board itself is off, so you can always post "You asked, it's live". In [private mode](/docs/private-mode) there is no board and no share page.
