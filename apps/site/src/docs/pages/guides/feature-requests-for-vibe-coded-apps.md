## Why it fits apps built with agents {#why}

When an app is built with Claude Code, Cursor or Codex, the slow part is no longer writing the code. It is knowing what to build next, and telling the people who asked when it's done. YouAsked puts both inside the loop you already work in:

- People ask for features and vote **inside your app**, not on a separate site they have to find.
- You hear each request on your phone, in Telegram, Slack or Discord.
- Your agent reads the requests through the [MCP server](/mcp), builds one, and the commit says `closes YA-12`.
- Everyone who asked is told it shipped, in your app.

## Can't your agent just build it? {#build-it-yourself}

Yes, a small one, and for a handful of users that's enough. This is a whole feedback page for Next.js and Postgres: people ask, vote once each, and the most wanted idea is on top. We built it and ran it on 24 December 2026 with Next.js 16.5 and the settings a new app gets.

```sql title="Two tables"
create table feature_requests (
  id bigint generated always as identity primary key,
  title text not null check (length(title) between 3 and 140),
  asked_by text not null,
  created_at timestamptz not null default now()
);
create table feature_votes (
  request_id bigint not null references feature_requests on delete cascade,
  voter text not null,
  primary key (request_id, voter)
);
```

```ts title="lib/db.ts (npm i postgres)"
import postgres from "postgres";

export const sql = postgres(process.env.DATABASE_URL!);
```

```ts title="app/feedback/actions.ts"
"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { sql } from "@/lib/db";

/** One id per browser. If people sign in to your app, return their user id here instead. */
async function voter() {
  const jar = await cookies();
  const known = jar.get("voter")?.value;
  if (known) return known;
  const id = crypto.randomUUID();
  jar.set("voter", id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 31_536_000 });
  return id;
}

export async function ask(form: FormData) {
  const title = String(form.get("title") ?? "").trim().slice(0, 140);
  if (title.length < 3) return;
  const me = await voter();
  const [made] = await sql`insert into feature_requests (title, asked_by) values (${title}, ${me}) returning id`;
  await sql`insert into feature_votes (request_id, voter) values (${made.id}, ${me})`;
  revalidatePath("/feedback");
}

export async function vote(id: number) {
  await sql`insert into feature_votes (request_id, voter) values (${id}, ${await voter()}) on conflict do nothing`;
  revalidatePath("/feedback");
}
```

```tsx title="app/feedback/page.tsx"
import { connection } from "next/server";
import { Suspense } from "react";
import { sql } from "@/lib/db";
import { ask, vote } from "./actions";

export default function Feedback() {
  return (
    <main>
      <h1>What should we build next?</h1>
      <form action={ask}>
        <input name="title" placeholder="I wish this app could…" required minLength={3} maxLength={140} />
        <button>Ask</button>
      </form>
      <Suspense fallback={<p>Loading…</p>}>
        <Requests />
      </Suspense>
    </main>
  );
}

async function Requests() {
  await connection(); // read the database on each visit, not when the app is built
  const requests = await sql<{ id: number; title: string; votes: number }[]>`
    select r.id::int, r.title, count(v.voter)::int as votes
    from feature_requests r
    left join feature_votes v on v.request_id = r.id
    group by r.id
    order by votes desc, r.created_at desc
    limit 50`;
  return (
    <ul>
      {requests.map((r) => (
        <li key={r.id}>
          <form action={vote.bind(null, r.id)}>
            <button aria-label={`Vote for ${r.title}`}>▲ {r.votes}</button> {r.title}
          </form>
        </li>
      ))}
    </ul>
  );
}
```

What takes longer is everything after someone asks:

| | The page above | YouAsked |
|---|---|---|
| One vote per person | Per browser, until they clear their cookies | Per person, signed on your server |
| The same idea in other words | Two entries, and the votes split | It shows the one that exists, so votes add up |
| You hear about it | When you remember to look | On your phone, in Telegram, Slack or Discord, or from your agent |
| Answering someone | Not there | In your app, and by email if you passed theirs |
| Telling everyone it shipped | Not there | `closes YA-12` in the commit |
| Your iPhone or Android app | Build it again | Native SDKs that share the same requests |

Start with the page above if you like. When you outgrow it, export both tables to a CSV file and import it under **Settings** in the dashboard: titles and vote counts come along.

## Let your agent install it {#install}

Paste this into your agent. It reads the install guide, proposes where the entry points go, and waits for your OK before changing anything:

```text
Add YouAsked to this app so people can ask for features, tell me what's broken, vote, and hear when it's live.

Read https://youasked.dev/install and follow it from start to finish.
```

Or run the setup yourself in the project root:

```pm
run youasked init
```

`init` works out what your app is made with (Next.js, React, Expo, SwiftUI, Vue, Django, Rails, Laravel, plain HTML and [more](/docs/cli#per-project)), creates a free test app, saves the keys and puts the widget in. It sends the app's name, the kind of project and which tool ran it, and nothing about your code. Add `--dry-run` to see all of it first. It can also add a Claude Code skill (`.claude/skills/youasked/SKILL.md`) and a section in `AGENTS.md`, so later sessions know how YouAsked is set up. Details are in the [CLI reference](/docs/cli).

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

**Built with Lovable?** There is no terminal there, so start with [the prompt and the SQL for a Lovable app](/guides/lovable-feedback-form).

## What it costs {#pricing}

One live app is free for good, with unlimited users and votes. Plans are flat, with unlimited users and votes, and a 14-day money-back guarantee. See [pricing](/pricing).
