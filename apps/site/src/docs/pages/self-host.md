## The licence {#licence}

The SDKs, the CLI and the MCP server (everything under `packages/`) are MIT. The API, dashboard and website (under `apps/`) are source-available under [FSL-1.1-MIT](https://fsl.software): you can read, run and self-host them for your own apps, but not offer them as a competing hosted service. Each release becomes MIT two years after it ships. That makes the server source-available, not OSI open source.

The source is at [github.com/youasked/youasked](https://github.com/youasked/youasked).

## What it runs on {#stack}

The API is a [Hono](https://hono.dev) app on Cloudflare Workers, with:

| Binding | Cloudflare product | Used for |
|---|---|---|
| `DB` | D1 | Everything: apps, requests, votes, comments |
| `UPLOADS` | R2 | Screenshots and pictures attached to requests |
| `AI`, `VECTORIZE` | Workers AI, Vectorize | Duplicate detection, search and summaries (optional) |
| `EMAIL` | Email Workers | Email to your users (optional; Amazon SES also works) |

## Deploy the API {#deploy}

You need a Cloudflare account and Node 18 or later.

```bash
git clone https://github.com/youasked/youasked.git
cd youasked
npm install
cd apps/api

npx wrangler d1 create youasked                  # copy the database_id it prints
npx wrangler r2 bucket create youasked-uploads
npx wrangler vectorize create youasked-requests --dimensions=384 --metric=cosine   # optional
```

Edit `apps/api/wrangler.jsonc`:

- Put your `database_id` under `d1_databases`.
- Replace the `routes` entry with your own domain, or remove it and use the `workers.dev` address.
- Remove the `vectorize` or `send_email` blocks if you skipped them.
- Delete `placement`, or set it to the cloud region nearest your database. It is set for our own database in Singapore.

Then set an admin token, apply the migrations and deploy:

```bash
npx wrangler secret put ADMIN_TOKEN               # any long random string
npx wrangler secret put API_URL                   # your API's public address, e.g. https://feedback-api.example.com
npm run deploy                                    # applies migrations, then deploys
```

`SITE_URL` and `DASHBOARD_URL` set the links in emails and share pages. Sign-in providers (`GOOGLE_CLIENT_ID`, `GITHUB_CLIENT_ID` and their secrets), Stripe and Telegram are all optional and only switch on when their secrets are set.

## Create an app {#create-app}

```bash
curl -X POST https://feedback-api.example.com/v1/apps \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "content-type: application/json" \
  -d '{"name": "Acme"}'
```

Everyone can read what people write in an app made this way. Add `"privateMode": true` for [only you](/docs/private-mode).

The answer has the app's `id`, `publicKey` and `secretKey`. New apps start in [test mode](/docs/test-mode), like on the hosted service. On your own server, mark the app live directly in D1:

```bash
npx wrangler d1 execute youasked --remote --command "UPDATE apps SET always_live = 1 WHERE id = 'app_…'"
```

## Point the SDKs at it {#sdks}

| Package | Setting |
|---|---|
| `@youasked/react`, `@youasked/react-native` | `apiUrl="https://feedback-api.example.com"` on `<YouAsked>` |
| `@youasked/js` | `apiUrl` in `init`, or `data-api-url` on the script tag |
| iOS | `YouAsked.configure(appKey: "ya_pub_…", apiURL: URL(string: "https://feedback-api.example.com")!)` |
| Android | `YouAsked.configure(this, appKey = "ya_pub_…", apiUrl = "https://feedback-api.example.com")` |
| CLI | `npx youasked init --api https://feedback-api.example.com`, or `YOUASKED_API_URL` |
| MCP server | `YOUASKED_API_URL=https://feedback-api.example.com` |

Everything in the [API reference](/docs/api) works the same against your server.

## Run it locally {#local}

```bash
npm run db:migrate:local -w @youasked/api
npm run dev:api
```

`wrangler dev` reads local secrets from `apps/api/.dev.vars`, so put `ADMIN_TOKEN=…` there first.
