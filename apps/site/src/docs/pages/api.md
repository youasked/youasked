## Base URL and keys

Every route is under `https://api.youasked.dev`. Requests and responses are JSON unless a route says otherwise. Each app has two keys, made by `npx youasked init`, in the dashboard or with [one request](/install#without-node):

| Key | Looks like | Where it goes | Used by |
|---|---|---|---|
| Publishable | `ya_pub_…` | Client code. Safe to ship. | The widget API, `/v1/*` |
| Secret | `ya_sec_…` | Your server only. Never in a browser or an app binary. | The admin API, `/v1/admin/*`, and `signUser` |

Timestamps are Unix milliseconds, except in [webhooks](/docs/webhooks), which use seconds. Lists are not paginated: each one has a fixed cap, given below. IDs have a prefix: `app_`, `req_`, `cmt_`, `upl_`, `evt_`, `dlv_`. A request's number is shown as its ref, `YA-12`.

## Errors

Errors are JSON with an `error` code, and sometimes a `message` you can show:

```json
{ "error": "test_mode", "message": "This app is in test mode. It works on localhost and in dev builds until it's claimed in a workspace or on a paid plan: https://app.youasked.dev" }
```

| Status | `error` | Meaning |
|---|---|---|
| 401 | `missing_key` | No `x-youasked-key` header. |
| 401 | `invalid_key` | The publishable key isn't one of ours. |
| 401 | `unauthorized` | Admin route without a valid `Authorization: Bearer ya_sec_…`. |
| 402 | `test_mode` | The app isn't live (unclaimed, or beyond the plan's apps) and the caller isn't a development client, or 25 people already use it in test mode. See [test mode](/docs/test-mode). |
| 403 | `origin_not_allowed` | The page's origin isn't in the app's allowed origins. |
| 400 | `bad_user_header` | `x-youasked-user` isn't base64url JSON. |
| 400 | `bad_user_id` | The user id is missing, empty, longer than 200 characters, or not a string or number. |
| 401 | `bad_signature` | `x-youasked-sig` doesn't match the user id (or id and email). |
| 401 | `signature_required` | A user id came without its signature. People without an id (anonymous) never get this. |
| 401 | `identity_required` | The route needs a person (signed in or anonymous device id) and none was sent. |
| 404 | `not_found` | Unknown id, or not visible to this person. |
| 422 | `looks_like_spam` | The text was judged spam. Has a `message`. |
| 429 | `slow_down` | A rate limit. Limits are per hour; there are no rate-limit headers. |
| 503 | `busy` | A short maintenance window. Retry after the `Retry-After` seconds. |

Route-specific codes are listed with each route.

## Widget API {#widget-api}

What the SDKs call. You only need it to build your own client. Send the publishable key on every request:

```http
x-youasked-key: ya_pub_…
```

Browsers can call it directly (CORS allows any origin). If you set **Allowed origins** in the dashboard, a request with an `Origin` header that isn't on the list gets `403 origin_not_allowed`. Requests without an `Origin` (servers, native apps) are never blocked by it.

### Who is asking {#people}

Most routes act for a person. Send one of these:

| Header | Value |
|---|---|
| `x-youasked-user` | base64url of JSON `{"id": "42", "email"?: "…", "name"?: "…"}`. The id is yours. |
| `x-youasked-sig` | Hex HMAC-SHA256 of the user id, keyed with the secret key. With an email: of `` `${id}\n${email}` `` with the email trimmed and lowercased. Made by [`signUser`](/docs/identity). |
| `x-youasked-anon` | A random device id, 8 to 64 characters of `A-Z a-z 0-9 -`, for anonymous visitors. |

How the API treats a user:

- A valid signature over the id: accepted. If the signature also covers the email, the email is kept; otherwise it is dropped.
- A signature that doesn't match: `401 bad_signature`.
- A user id without a signature: `401 signature_required`. That's **Check signed-in people** in Settings (`requireSignature`), which is on for a new app. Turn it off to accept unsigned ids. Anonymous people are never refused.
- `x-youasked-user` wins over `x-youasked-anon`.

Development clients without an `Origin` header (React Native, iOS and Android debug builds) also send `x-youasked-dev: 1`, which test mode allows.

### Routes {#widget-routes}

| Method and path | What it does |
|---|---|
| `GET /v1/config` | Bootstrap: app name, `mode` (`test` or `live`), nudge and persona settings, unseen replies and ship notices (up to 8), and what's new. |
| `GET /v1/requests` | Up to 100 requests. `status`: `active` (default: open, planned, in progress), `all`, or one status. `sort`: `top` (default) or `new`. |
| `POST /v1/requests/similar` | `{ "q": "…" }`: up to 4 existing requests like it, to catch duplicates while someone types. The text isn't stored or logged, and in private mode the answer is always empty. `GET` with `?q=` still works for older widgets; don't use it for new code, because addresses end up in logs. |
| `GET /v1/requests/:id` | One request with its comments (up to 200), attachments and `canDelete`. A merged request answers `{ "redirect": "<id>" }`. |
| `POST /v1/requests` | Create a request. Needs a person. Returns 201. |
| `DELETE /v1/requests/:id` | The author takes back their request, while it is open and nobody else has voted or replied. `403 cant_delete` otherwise. |
| `POST /v1/requests/:id/vote` | Toggle this person's vote. Returns `{ voted, votes }`. |
| `POST /v1/requests/:id/comments` | Add a comment: `{ body?, attachments? }`, at least one. Returns 201. |
| `POST /v1/uploads` | Upload a screenshot. Raw image bytes as the body, not multipart. Returns 201 `{ id, url }`. |
| `POST /v1/requests/:id/early-access` | Toggle "Try it early" on a planned or in-progress request the person voted for. |
| `GET /v1/me/requests` | Up to 100 requests the person wrote or voted on, with the last message and `unread`. |
| `POST /v1/notifications/seen` | Mark notices seen: `{ ids: string[] }` (up to 50). |
| `POST /v1/whats-new/seen` | Mark the what's-new list seen. |

`POST /v1/requests` takes:

| Field | Type | Notes |
|---|---|---|
| `title` | string | Required. 3 to 120 characters, or `400 title_too_short`. |
| `body` | string | Optional, up to 2000. |
| `attachments` | string[] | Up to 3 ids from `POST /v1/uploads`. |
| `context` | object | `{ path?, topic?, meta? }`. `path` is the page, starts with `/` (everything from `?` or `#` is dropped) and is only ever shown to your team; `topic` up to 60; `meta` up to 6 string or number values. |
| `credit` | boolean | "Credit me when it ships". Honoured for signed-in people with a name. |
| `private` | boolean | A private conversation. Always true in [private mode](/docs/private-mode). |

New requests start `open`, or `pending` when the app holds new requests for approval. Votes, comments and early access return `400 private`, `400 merged` or `400 pending` where they don't apply.

Uploads must be `image/png`, `image/jpeg` or `image/webp` (the bytes are checked), at most 2 MiB (`400 too_large`, `400 bad_image`). Unused uploads are deleted after about a day.

A request object looks like this:

```json
{
  "id": "req_…",
  "number": 12,
  "title": "Dark mode",
  "body": "…",
  "status": "planned",
  "votes": 31,
  "comments": 4,
  "shipNote": null,
  "shippedAt": null,
  "context": { "topic": "appearance" },
  "creditName": null,
  "createdAt": 1795504623000,
  "voted": true,
  "mine": false,
  "private": false
}
```

`status` is one of `open`, `planned`, `in_progress`, `shipped`, `declined`, `merged` or `pending`.

## Admin API {#admin-api}

For your server, scripts and agents. Send the secret key:

```bash
curl https://api.youasked.dev/v1/admin/requests \
  -H "Authorization: Bearer $YOUASKED_SECRET_KEY"
```

No test mode applies here. The [MCP server](/mcp) and the CLI use these routes too.

### App settings {#admin-app}

| Method and path | What it does |
|---|---|
| `GET /v1/admin/app` | The app's settings (never the keys). |
| `PATCH /v1/admin/app` | Change settings. Every field is optional. Returns `{ ok: true }`. |
| `POST /v1/admin/app/avatar` | Upload the photo for your [message](/docs/theming#message). Raw image body, like uploads. |

`PATCH /v1/admin/app` fields:

| Field | Type | Notes |
|---|---|---|
| `name` | string | Up to 60. Empty gives `400 name_required`. |
| `requireSignature` | boolean | Refuse a user id without a signature (`401 signature_required`). On for a new app. Anonymous people can always write in. |
| `allowedOrigins` | string[] or null | Up to 20 exact origins like `https://acme.app`. `null` allows any website. An empty array blocks every browser origin. |
| `moderation` | `"off"` or `"approve"` | Hold new requests as `pending` until you approve them. |
| `slug`, `publicBoard`, `description` | string, boolean, string | The [public board](/docs/public-board). Slugs are 3 to 40 of `a-z 0-9 -`. Errors: `bad_slug`, `slug_reserved`, `slug_required`, `409 slug_taken`. |
| `privateMode` | boolean | [Who can read what people write](/docs/private-mode): `true` for only you, `false` for everyone. What people wrote while it was `true` never becomes public. |
| `watermark` | boolean | The "YouAsked" line. Turning it off needs Pro or Studio (`402 upgrade_required`). |
| `nudge` | object or null | [Nudge settings](/docs/theming#nudge). |
| `persona` | object or null | `{ name, role, avatar, intro }`, see [your message](/docs/theming#message). |
| `appUrl` | string or null | Your app's https URL. |

### Requests {#admin-requests}

| Method and path | What it does |
|---|---|
| `GET /v1/admin/requests` | Every request except merged ones, up to 500, with author, voters count, last message, `needsReply` and `kind` (`broken`, `new` or null). `status=all` includes merged; `status=<one>` filters. |
| `GET /v1/admin/requests/:id` | One request with comments, voters (up to 200), early-access list, author and linked conversations. After a fix, `fix.working` is how many people said it's working now. |
| `PATCH /v1/admin/requests/:id` | `{ status?, title?, body?, shipNote?, private?, bug? }`. Setting `status` to `shipped` tells everyone who asked, once. Add `bug: true` for something that was broken: web apps, React Native from 0.4.5, and iOS and Android from 0.4.3 then ask them "Is it working now?". `bug: false` says it's new, so nobody is asked. Left out, the agent's first look decides, if there was one. Returns `{ request, notified, told }`. |
| `DELETE /v1/admin/requests/:id` | Delete a request with its votes, comments and uploads. |
| `POST /v1/admin/requests/:id/comments` | Reply as your team. JSON `{ body?, attachments?, everyone?, as? }`, or multipart with up to 4 `images`. The person is told in the app, by email if their email was signed, and by a [webhook](/docs/webhooks). |
| `PATCH /v1/admin/requests/:id/comments/:commentId` | Edit a team reply: `{ body }`. Nobody is told again. |
| `POST /v1/admin/uploads` | Upload an image for a team reply. Raw body. Returns 201 `{ id, url }`. |
| `POST /v1/admin/requests/:id/merge` | `{ into }`: merge a duplicate. Votes move over. Private requests are linked instead. |
| `POST /v1/admin/requests/:id/link` | `{ into }`: file a private conversation under a request. It follows that request's status. |
| `POST /v1/admin/requests/:id/unlink` | Undo a link. |
| `POST /v1/admin/requests/:id/done` | `{ done? }`: mark a conversation done (default) or reopen it with `false`. |
| `POST /v1/admin/requests/:id/approve` | Approve a `pending` request. |
| `POST /v1/admin/requests/:id/reject` | Delete a `pending` request without telling anyone. |

`status` can be set to `open`, `planned`, `in_progress`, `shipped` or `declined` (`400 bad_status` otherwise). `title` is up to 120, `body` up to 4000, `shipNote` up to 500.

### Find and summarise {#admin-agent}

| Method and path | What it does |
|---|---|
| `GET /v1/admin/lookup?ref=YA-12` | One request by ref, number or id, with comments, author and voter count. |
| `GET /v1/admin/search?q=` | Top 10 requests by text match, with a `score` from 0 to 1. |
| `GET /v1/admin/digest?days=7` | Top 5 open requests, new and shipped ones in the window (up to 10 each), vote and comment counts. `days` 1 to 90. |
| `GET /v1/admin/duplicates` | Up to 50 likely duplicate pairs. |
| `POST /v1/admin/duplicates/dismiss` | `{ a, b }`: not duplicates. |
| `GET /v1/admin/export` | Every request as CSV, or JSON with `format=json`. |
| `POST /v1/admin/import` | Multipart `file` plus `source`: `canny`, `featurebase` or `csv`. Up to 2 MiB and 2000 rows. Returns `{ imported, skipped }`. |

### Integrations {#admin-integrations}

| Method and path | What it does |
|---|---|
| `GET /v1/admin/integrations` | What's connected. |
| `PUT /v1/admin/integrations/webhook` | `{ url, format? }`: a Slack, Discord or plain JSON webhook. The format is guessed from the URL. |
| `PUT /v1/admin/integrations/github` | Returns the `payloadUrl` and `secret` for your [GitHub webhook](/docs/github). |
| `PUT /v1/admin/integrations/github-token` | `{ token, repo }`: lets Build it open issues. |
| `POST /v1/admin/requests/:id/build` | The Build it prompt for a request. |
| `POST /v1/admin/requests/:id/handoff` | `{ agent: "copilot" \| "claude" }`: open an issue and hand it to an agent. |
| `PUT /v1/admin/integrations/events` | `{ url, events? }`: your [webhook endpoint](/docs/webhooks). Returns the `whsec_…` signing secret. |
| `POST /v1/admin/integrations/events/rotate` | A new signing secret, in effect at once. |
| `POST /v1/admin/integrations/events/test` | Send a `ping` now. |
| `GET /v1/admin/integrations/events/deliveries` | The delivery log, newest first. `limit` 1 to 100 (default 50). |
| `POST /v1/admin/integrations/events/deliveries/:id/resend` | Send one delivery again. |
| `DELETE /v1/admin/integrations/:kind` | Remove `telegram`, `github`, `webhook` or `events`. |

## Public boards {#public-api}

Read-only JSON behind the [public board](/docs/public-board) pages. No key, any origin, cached for about a minute. Only apps with a public board (and not in private mode) answer; private conversations are never included.

| Method and path | Returns |
|---|---|
| `GET /v1/public/apps/:slug` | Name, description and counts. |
| `GET /v1/public/apps/:slug/requests` | Up to 200 requests. `status` and `sort=new` as in the widget API. |
| `GET /v1/public/apps/:slug/roadmap` | `{ planned, inProgress, shipped }`. |
| `GET /v1/public/apps/:slug/changelog` | Shipped requests, newest first. |
| `GET /v1/public/apps/:slug/shipped/:number` | One shipped request with `peopleAsked` and share links. Works even when the board is off. |

Each item is `{ number, title, status, votes, shipNote, shippedAt, createdAt, creditName }`.

## Limits

| What | Limit |
|---|---|
| Request title, body | 3 to 120, up to 2000 characters |
| Comment | 1000 characters (team replies 2000) |
| Images | PNG, JPEG or WebP, 2 MiB each. 3 per request, 4 per comment. |
| New requests | 10 an hour per person |
| Comments | 30 an hour per person |
| Votes | 120 an hour per IP address |
| Uploads | 12 an hour per person, 30 per IP address |

Longer text is cut to the limit, not refused.
