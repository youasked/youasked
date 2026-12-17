## What they are for {#why}

Your users see a reply or a ship notice the next time they open the sheet. To reach them sooner, add your server under **Integrations, Your server** in the dashboard (or with [`PUT /v1/admin/integrations/events`](/docs/api#admin-integrations)). YouAsked then sends it a signed event whenever one of your users should hear something, with the user id you gave YouAsked, and you tell them your own way: a push notification, an email, a chat message. Your users' emails and push tokens never leave your app.

Each event is about one person. Only people you [identify with your user id](/docs/identity) get events; anonymous visitors have no id of yours to send.

## Events {#events}

| Type | Sent when | To whom |
|---|---|---|
| `reply.created` | Your team replies in a conversation, from the dashboard, Telegram, the API or the MCP server | The person who started it and everyone else who wrote in it |
| `request.shipped` | A request moves to shipped | Everyone who asked for it or voted on it, including people whose private conversations are linked to it |
| `ping` | You press **Send test event** in the dashboard | A test user, `test-user` |

You choose `reply.created`, `request.shipped` or both. `ping` is always available for testing.

## Payload {#payload}

Every event is a `POST` with a JSON body:

```json title="reply.created"
{
  "id": "evt_…",
  "type": "reply.created",
  "created": 1795504623,
  "app": "app_…",
  "data": {
    "user": { "id": "the-user-id-you-signed" },
    "request": { "id": "req_…", "ref": "YA-13", "number": 13, "title": "Dark mode", "status": "planned", "private": false },
    "reply": { "id": "cmt_…", "body": "Thanks! It's on the list for next week.", "images": [] }
  }
}
```

The same shapes as TypeScript:

```ts title="youasked-events.ts"
type YouAskedRequest = {
  id: string;        // "req_…"
  ref: string;       // "YA-13"
  number: number;
  title: string;
  status: "open" | "planned" | "in_progress" | "shipped" | "declined" | "merged" | "pending";
  private: boolean;
};

type Envelope<T extends string, D> = {
  id: string;        // "evt_…", one per person per event
  type: T;
  created: number;   // Unix seconds
  app: string;       // "app_…"
  data: { user: { id: string } } & D;
};

export type ReplyCreated = Envelope<"reply.created", { request: YouAskedRequest; reply: { id: string; body: string; images: string[] } }>;
export type RequestShipped = Envelope<"request.shipped", { request: YouAskedRequest; shipNote: string | null }>;
export type Ping = Envelope<"ping", { request: YouAskedRequest; reply: { id: string; body: string; images: string[] } }>;
export type YouAskedEvent = ReplyCreated | RequestShipped | Ping;
```

`images` are absolute URLs. In `request.shipped`, `shipNote` is the note you wrote when shipping, or `null`. For someone whose private conversation is linked to the shipped request, `request` is their own conversation.

## Headers {#headers}

| Header | Value |
|---|---|
| `YouAsked-Event` | The event type. |
| `YouAsked-Delivery` | `dlv_…`. The same on every retry of one delivery: use it to skip duplicates. |
| `YouAsked-Signature` | `t=<unix seconds>,v1=<hex>`, where `v1` is HMAC-SHA256 of `<t>.<raw body>` keyed with your signing secret (`whsec_…`). |
| `Content-Type` | `application/json` |
| `User-Agent` | `YouAsked-Webhooks/1.0` |

## Verify the signature {#verify}

Check the signature against the raw body before you trust anything in it, and refuse old timestamps. `t` is new on every attempt, so a 5 minute window is safe.

### Node.js and Next.js {#verify-node}

```ts title="app/api/youasked/webhook/route.ts"
import { createHmac, timingSafeEqual } from "node:crypto";

export async function POST(req: Request) {
  const body = await req.text(); // the raw body, before any JSON parsing
  const m = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(req.headers.get("youasked-signature") ?? "");
  if (!m) return new Response("bad signature", { status: 400 });
  const expected = createHmac("sha256", process.env.YOUASKED_WEBHOOK_SECRET!).update(`${m[1]}.${body}`).digest();
  const fresh = Math.abs(Date.now() / 1000 - Number(m[1])) < 300; // refuse replays older than 5 minutes
  if (!fresh || !timingSafeEqual(expected, Buffer.from(m[2], "hex"))) return new Response("bad signature", { status: 400 });

  const event = JSON.parse(body);
  if (event.type === "reply.created") {
    // look up event.data.user.id in your database and send a push, an email or a chat message
  }
  return new Response("ok");
}
```

### Cloudflare Workers, Deno and Bun {#verify-workers}

Web Crypto, no Node APIs:

```ts title="worker.ts"
async function verify(secret: string, header: string | null, body: string): Promise<boolean> {
  const m = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(header ?? "");
  if (!m || Math.abs(Date.now() / 1000 - Number(m[1])) > 300) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const sig = new Uint8Array(m[2].match(/../g)!.map((h) => parseInt(h, 16)));
  return crypto.subtle.verify("HMAC", key, sig, new TextEncoder().encode(`${m[1]}.${body}`));
}

export default {
  async fetch(req: Request, env: { YOUASKED_WEBHOOK_SECRET: string }) {
    const body = await req.text();
    if (!(await verify(env.YOUASKED_WEBHOOK_SECRET, req.headers.get("youasked-signature"), body))) {
      return new Response("bad signature", { status: 400 });
    }
    const event = JSON.parse(body);
    return new Response("ok");
  },
};
```

### Python {#verify-python}

```python title="webhook.py"
import hashlib, hmac, json, os, re, time
from flask import Flask, request

app = Flask(__name__)

def verify(header: str, body: bytes) -> bool:
    m = re.fullmatch(r"t=(\d+),v1=([0-9a-f]{64})", header or "")
    if not m or abs(time.time() - int(m.group(1))) > 300:
        return False
    secret = os.environ["YOUASKED_WEBHOOK_SECRET"].encode()
    expected = hmac.new(secret, m.group(1).encode() + b"." + body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, m.group(2))

@app.post("/youasked/webhook")
def youasked_webhook():
    if not verify(request.headers.get("YouAsked-Signature"), request.get_data()):
        return "bad signature", 400
    event = json.loads(request.get_data())
    return "ok"
```

### Go {#verify-go}

```go title="webhook.go"
package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"io"
	"math"
	"net/http"
	"os"
	"regexp"
	"strconv"
	"time"
)

var sigRe = regexp.MustCompile(`^t=(\d+),v1=([0-9a-f]{64})$`)

func youaskedWebhook(w http.ResponseWriter, r *http.Request) {
	body, _ := io.ReadAll(r.Body)
	m := sigRe.FindStringSubmatch(r.Header.Get("YouAsked-Signature"))
	if m == nil {
		http.Error(w, "bad signature", http.StatusBadRequest)
		return
	}
	t, _ := strconv.ParseInt(m[1], 10, 64)
	mac := hmac.New(sha256.New, []byte(os.Getenv("YOUASKED_WEBHOOK_SECRET")))
	mac.Write([]byte(m[1] + "." + string(body)))
	want, _ := hex.DecodeString(m[2])
	if math.Abs(float64(time.Now().Unix()-t)) > 300 || !hmac.Equal(mac.Sum(nil), want) {
		http.Error(w, "bad signature", http.StatusBadRequest)
		return
	}
	// json.Unmarshal(body, &event) and tell the user
	w.Write([]byte("ok"))
}
```

## Answer fast, then retries {#retries}

Answer with any 2xx within 10 seconds and do slow work after you answer. Redirects are not followed and count as failures. Anything else is retried after about 1, 5 and 30 minutes, then 2, 6, 12 and 24 hours: 8 attempts over about two days, after which the delivery is marked failed. Retries are picked up every 10 minutes, so the first ones can land a few minutes late.

Deliveries can arrive out of order or more than once, so use `YouAsked-Delivery` (or the event `id`) to skip ones you've handled.

## Test, resend and rotate {#dashboard}

- **Send test event** sends a `ping` right away, once, and shows the status code. It is not retried.
- The delivery log keeps every delivery for 30 days with its status, attempts and last error. **Resend** sends one again, once.
- **New secret** takes effect immediately, so update your server first. Your endpoint must be `https://`. To test a server on your laptop, expose it with a tunnel (for example `cloudflared` or `ngrok`) and use the tunnel's https address.

The same actions are in the [admin API](/docs/api#admin-integrations).
