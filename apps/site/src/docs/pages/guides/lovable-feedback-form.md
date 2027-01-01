Lovable can build a feedback button from one message. Here is a prompt that says what matters, the code and SQL it should come to, and one rule to check before strangers use your app.

## The prompt {#prompt}

Paste this into your project's chat:

```text title="Paste into Lovable"
Add a feedback button to every page, fixed in the bottom right corner.

It opens a small panel with one box, "What went wrong, or what's missing?",
and an optional email field, "Email, if you'd like an answer". If sending
fails, say so and keep what the person typed.

Save each message in a table called feedback, with the message, the email,
the page they were on and the time. Anyone can send, signed in or not.

Nobody can read, change or delete messages from the app, not even people who
are signed in. I'll read them in the Database view. Use row level security,
and show me the policies when you're done.
```

![A sample expenses app with a small feedback panel open in the corner: a message box, an email box and a Send button](/shots/lovable-feedback-button.webp "1360x1000")

Lovable writes its own version each time, so yours will look a little different. The picture is the code further down, running in a sample app.

## Where to read the messages {#read}

In your project, open **More**, then **Database**, then the `feedback` table. **Export CSV** is there too.

To get an email for each one, ask: "Email me at this address whenever a row is added to feedback." Lovable needs a sender domain you've verified for that. [How its emails work](https://docs.lovable.dev/features/custom-emails).

## The one rule to check {#trap}

Sooner or later you'll want to read messages inside your app, on an admin page. This is where it goes wrong. You'll find this rule in at least one published Lovable tutorial:

```sql title="Don't use this if the public can sign up"
create policy "admin_select" on public.feedback
  for select to authenticated using (true);
```

It's called admin, but `authenticated` means anybody who is signed in. If only your team can sign in, that's fine. If customers can sign up, every one of them can read every message, with the email address of whoever wrote it. We tried it: a second account read the first one's message and email straight away. [Lovable's own page on access rules](https://docs.lovable.dev/features/database-access) warns about the same thing.

To look at yours, open **More**, then **Database**, then **Manage**, then **Policies**, and find the `feedback` table. A **SELECT** rule that applies to `authenticated` or `public`, and whose condition is just `true`, is the one to fix. That view is read-only, so ask for the change in the chat.

For an admin page, keep a list of admins and check against it:

```sql title="Only admins read"
create table public.admins (user_id uuid primary key);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

grant select on public.feedback to authenticated;
create policy "only admins read feedback" on public.feedback
  for select to authenticated using ((select public.is_admin()));
```

Then add yourself by putting your user id in the `admins` table. Nobody can add themselves from the app. We ran this too: a customer got an empty list, and the admin got the messages.

## The code {#code}

If you'd rather hand Lovable the finished thing, or you've moved the project to Claude Code or Cursor, this is all of it. First the table:

```sql title="The feedback table"
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  message text not null check (char_length(message) between 3 and 4000),
  email text check (char_length(email) <= 320),
  page text check (char_length(page) <= 300),
  user_id uuid default auth.uid(),
  created_at timestamptz not null default now()
);

-- People can send. Nobody can read, change or delete through the app.
alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;
grant insert (message, email, page) on public.feedback to anon, authenticated;
create policy "anyone can send feedback" on public.feedback
  for insert to anon, authenticated with check (true);
```

It takes a message of 3 to 4,000 characters, and lets people send but not read. The user's id fills itself in when they're signed in, and they can't put someone else's.

```tsx title="src/components/FeedbackButton.tsx"
import { useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";

export function FeedbackButton() {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");

  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setState("sending");
    const { error } = await supabase.from("feedback").insert({
      message: String(form.get("message")).trim(),
      email: String(form.get("email")).trim() || null,
      page: window.location.pathname,
    });
    setState(error ? "failed" : "sent");
  }

  if (!open)
    return (
      <button
        onClick={() => { setOpen(true); setState("idle"); }}
        className="fixed bottom-5 right-5 rounded-full bg-neutral-900 px-5 py-3 text-sm font-medium text-white shadow-lg"
      >
        Feedback
      </button>
    );

  return (
    <div role="dialog" aria-label="Send feedback" className="fixed bottom-5 right-5 w-80 max-w-[calc(100vw-2.5rem)] rounded-2xl border border-neutral-200 bg-white p-5 text-neutral-900 shadow-xl">
      {state === "sent" ? (
        <p role="status">Thank you, we got it.</p>
      ) : (
        <form onSubmit={send} className="grid gap-3">
          <label className="grid gap-1 text-sm font-medium">
            What went wrong, or what's missing?
            <textarea name="message" required minLength={3} maxLength={4000} rows={4} autoFocus className="rounded-lg border border-neutral-300 p-2 font-normal" />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Email, if you'd like an answer
            <input name="email" type="email" maxLength={320} className="rounded-lg border border-neutral-300 p-2 font-normal" />
          </label>
          {state === "failed" && <p role="alert" className="text-sm text-red-700">That didn't send. Your text is still here, so please try again.</p>}
          <button disabled={state === "sending"} className="rounded-lg bg-neutral-900 p-2 text-sm font-medium text-white disabled:opacity-60">
            {state === "sending" ? "Sending…" : "Send"}
          </button>
        </form>
      )}
      <button onClick={() => setOpen(false)} className="mt-3 text-sm text-neutral-600 underline">Close</button>
    </div>
  );
}
```

Put `<FeedbackButton />` once, in the layout all your pages share.

> **You should see:** a Feedback button in the corner. Send yourself a message, and it's a new row in the `feedback` table.

Two things it doesn't do. It doesn't stop somebody sending junk, because anyone who can open your app can send. And it doesn't tell you a message came in, unless you add the email above.

## When a table stops being enough {#enough}

For a few messages a week, this is all you need. It gets harder when people write without an email and you can't ask what they meant, when five of them want the same thing in different words, or when you've fixed something and can't tell the person who reported it.

That part is what we make. YouAsked is a ready-made panel for the same corner. People ask, vote, and read your answer there, without an account:

![YouAsked open in the same sample app, showing its built-in sample requests](/shots/lovable-youasked.webp "1360x1280")

To add it to a Lovable project:

1. [Make an app in YouAsked](https://app.youasked.dev/start) and copy its publishable key. It starts with `ya_pub_` and is safe to put in your code.
2. Tell Lovable:

```text title="Paste into Lovable"
Install @youasked/react. Wrap the whole app once in
<YouAsked appKey="ya_pub_…">, imported from "@youasked/react".
Remove the old feedback button.
```

Lovable can also read what people ask for while you build: [add a custom MCP server](https://docs.lovable.dev/integrations/mcp-servers) with the address `https://api.youasked.dev/mcp`. [What it can do](/mcp).

| | The form above | YouAsked |
|---|---|---|
| Cost | Nothing extra | Free for one live app, then $9 a month for three |
| Your data | In your own database | With us, unless you [run the server yourself](/docs/self-host) |
| Look | Exactly as you ask for it | Your colours and font, our layout |
| Answering people | By email, if they left one | In the app, and by email |
| Same request twice | Two rows | One request, with votes |
| Telling people it's done | By hand | Done for you when you mark it shipped |
| Small print | None | "Feedback by YouAsked" on the free plan |

Would you rather nobody saw other people's requests? [Private mode](/docs/private-mode) turns it into one-to-one messages.

## What we ran {#tested}

On 1 January 2027 we ran the button in a Vite, React and Tailwind app, the setup of older Lovable projects, and the SQL on Postgres with PostgREST, which is what Supabase runs. Sending worked signed in and signed out. Reading, deleting and sending as somebody else were all refused.

We didn't run it inside Lovable. New projects there have used TanStack Start since May 2026. If `window` or the import path causes an error in yours, paste the error into the chat and Lovable will adjust it.

Lovable's side comes from its own pages on [the database](https://docs.lovable.dev/features/database), [access rules](https://docs.lovable.dev/features/database-access) and [emails](https://docs.lovable.dev/features/custom-emails), read on 1 January 2027. The rule above is from [this tutorial](https://www.rapidevelopers.com/how-to-build-lovable/feedback-collection-tool).
