One small form covers most apps: a row in your settings that opens a sheet with a box to type in. What differs is where the message goes. Below is the form, then four places to send it, with the code for each.

| Send it to | Good when | Cost, read 1 and 2 January 2027 |
|---|---|---|
| [Your own table](#own-table) | You have a database and a few messages a week | Free on Supabase's free plan |
| [Expo Observe](#observe) | You build with EAS and want to read it next to your app's errors | Free up to 100,000 events a month, and feedback is in preview |
| [Sentry](#sentry) | You want the crash that goes with the message | Free for one person, then from $26 a month paid yearly |
| [YouAsked](#youasked) | You want to answer people, and tell them when it's done | Free for one live app, then $9 a month |

We make the last one. The first three don't need it, and for many apps one of them is the right choice.

## The form {#form}

It uses only what comes with React Native, so there's nothing to install and it works in Expo Go.

![Two screens of a sample app: a settings list with a row to report a problem, and the sheet it opens with a message box, an email box and a Send button](/shots/expo-feedback-form.webp "1296x684")

```tsx title="FeedbackRow.tsx"
import { useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { sendFeedback } from "./sendFeedback";

/** A row for your settings screen. It opens a sheet with one question. */
export function FeedbackRow() {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const ready = message.trim().length >= 3 && state !== "sending";

  async function send() {
    setState("sending");
    try {
      await sendFeedback(message.trim(), email.trim());
      setMessage("");
      setState("sent");
    } catch {
      setState("failed"); // what they typed stays in the box
    }
  }

  return (
    <>
      <Pressable accessibilityRole="button" style={s.row} onPress={() => { setState("idle"); setOpen(true); }}>
        <Text style={s.rowText}>Report a problem or ask for something</Text>
        <Text style={s.chevron}>›</Text>
      </Pressable>
      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={s.sheet}>
          <View style={s.head}>
            <Text style={s.title}>What's on your mind?</Text>
            <Pressable accessibilityRole="button" hitSlop={12} onPress={() => setOpen(false)}>
              <Text style={s.link}>Close</Text>
            </Pressable>
          </View>
          {state === "sent" ? (
            <Text style={s.text}>Thank you, we got it.</Text>
          ) : (
            <>
              <TextInput accessibilityLabel="Your message" style={[s.input, s.message]} multiline maxLength={4000} placeholder="What went wrong, or what's missing?" placeholderTextColor="#667085" value={message} onChangeText={setMessage} />
              <TextInput accessibilityLabel="Your email" style={s.input} keyboardType="email-address" autoCapitalize="none" autoComplete="email" maxLength={320} placeholder="Email, if you'd like an answer" placeholderTextColor="#667085" value={email} onChangeText={setEmail} />
              {state === "failed" && <Text accessibilityRole="alert" style={s.error}>That didn't send. Check your connection and try again.</Text>}
              <Pressable accessibilityRole="button" disabled={!ready} style={[s.button, !ready && s.off]} onPress={send}>
                <Text style={s.buttonText}>{state === "sending" ? "Sending…" : "Send"}</Text>
              </Pressable>
            </>
          )}
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "space-between", padding: 16, backgroundColor: "#fff" },
  rowText: { fontSize: 16, color: "#101828" },
  chevron: { fontSize: 18, color: "#667085" },
  sheet: { flex: 1, gap: 12, padding: 20, backgroundColor: "#fff" },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 20, fontWeight: "600", color: "#101828" },
  text: { fontSize: 16, color: "#101828" },
  link: { fontSize: 16, color: "#175cd3" },
  input: { borderWidth: 1, borderColor: "#98a2b3", borderRadius: 12, padding: 12, fontSize: 16, color: "#101828" },
  message: { minHeight: 120, textAlignVertical: "top" },
  error: { color: "#b42318", fontSize: 14 },
  button: { backgroundColor: "#101828", borderRadius: 12, padding: 14, alignItems: "center" },
  off: { opacity: 0.4 },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "600" },
});
```

Put `<FeedbackRow />` in your settings screen. It imports one function, `sendFeedback`. Pick one of the next three to write it.

Two details are worth keeping. A failed send leaves the text in the box, because nobody types it twice. And the email is optional, so nobody has to sign up to tell you something. The price is that you can't answer those who leave it out.

## 1. Your own table {#own-table}

Run this in the SQL editor of your Supabase project. It lets anybody send and nobody read:

```sql title="Supabase, SQL editor"
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  message text not null check (char_length(message) between 3 and 4000),
  email text check (char_length(email) <= 320),
  app text check (char_length(app) <= 200),
  created_at timestamptz not null default now()
);

-- People can send. Nobody can read, change or delete through the app.
alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;
grant insert (message, email, app) on public.feedback to anon, authenticated;
create policy "anyone can send feedback" on public.feedback
  for insert to anon, authenticated with check (true);
```

```ts title="sendFeedback.ts"
import Constants from "expo-constants";
import { Platform } from "react-native";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY!; // the publishable key, never the secret one

export async function sendFeedback(message: string, email: string) {
  const res = await fetch(`${url}/rest/v1/feedback`, {
    method: "POST",
    headers: { apikey: key, "content-type": "application/json", prefer: "return=minimal" },
    body: JSON.stringify({
      message,
      email: email || null,
      app: `${Constants.expoConfig?.version ?? "?"}, ${Platform.OS} ${Platform.Version ?? ""}`.trim(),
    }),
  });
  if (!res.ok) throw new Error(`feedback: ${res.status}`);
}
```

Put `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY` in `.env.local`, and in your EAS environment too, because `.env.local` doesn't reach EAS. Use the publishable key. The secret key must never be in an app.

> **You should see:** a new row in the `feedback` table in Supabase. That's also where you read them.

**Better at:** it's yours, it costs nothing, and there's no extra company in your privacy answers. **Worse at:** nothing tells you a message came in, and replies are up to you. Anyone can also send junk, since the key is in your app. Supabase pauses free projects after a week without activity.

## 2. Expo Observe {#observe}

New in December 2026 and still a preview. Install it with `npx expo install expo-observe`, follow [Expo's setup](https://docs.expo.dev/eas/observe/get-started/), and make a new build, because it doesn't run in Expo Go.

```ts title="sendFeedback.ts"
import { Observe } from "expo-observe";

export async function sendFeedback(message: string, email: string) {
  Observe.reportFeedback({ id: "settings", message, attributes: email ? { email } : undefined });
}
```

Read them in your project on expo.dev under **Observe**, then **Feedback**, or let your agent run `eas observe:feedback`.

**Better at:** it takes ratings as well as words, every message sits in the same place as your app's errors and speed, and it marks reports as done. **Worse at:** Android and iOS only, there's no form and no reply, and messages are deleted after 90 days. In development builds it drops feedback unless you set `dispatchInDebug`. The call doesn't tell you whether the message arrived, so this form always says thank you.

## 3. Sentry {#sentry}

If Sentry is already in your app, this is one line:

```ts title="sendFeedback.ts"
import * as Sentry from "@sentry/react-native";

export async function sendFeedback(message: string, email: string) {
  Sentry.captureFeedback({ message, email: email || undefined });
}
```

Sentry also has [its own form](https://docs.sentry.io/platforms/react-native/guides/expo/user-feedback/), opened with `Sentry.showFeedbackForm()` or by shaking the phone, so you may not need ours at all.

**Better at:** bugs. The message can come with the errors and the replay that led to it. **Worse at:** people can't see an answer or other people's ideas inside your app. The free plan is for one person, and sending reports on to GitHub or Jira needs a paid one. Like Observe, the call doesn't tell you whether the message arrived.

## 4. YouAsked {#youasked}

This one replaces the form. People can ask, vote for what others asked, and read your answer in the same place:

![YouAsked in the same sample app: the round button, and the panel it opens, with its built-in sample requests](/shots/expo-youasked.webp "1296x1119")

```tsx title="app/_layout.tsx"
import { Stack } from "expo-router";
import { YouAsked } from "@youasked/react-native";

export default function RootLayout() {
  return (
    <YouAsked appKey="ya_pub_…">
      <Stack />
    </YouAsked>
  );
}
```

`npx youasked init` makes the key and adds this for you, and it runs in Expo Go. [Full setup for Expo](/docs/expo).

**Better at:** the part after the message arrives. You hear about it in Telegram, Slack or Discord, you reply inside the app, your coding agent reads requests [over MCP](/mcp), and people are told when what they asked for ships. **Worse at:** crashes, which it doesn't catch, and ratings, which it doesn't ask for. The free plan shows a small "Feedback by YouAsked" line and has room for one person in the dashboard.

Pay when you have a second live app, or want that line gone: [$9 a month for up to three apps](/pricing).

## Which one? {#which}

- **A few messages a week, and you'll answer by email:** your own table.
- **You're on EAS and mostly want to know what's broken:** Expo Observe, and expect it to change while it's a preview.
- **You already pay for Sentry:** Sentry.
- **People keep asking for the same things and you'd like to answer them:** YouAsked.

You can start with the table and move later. The row in your settings stays the same.

## Before you release {#release}

- **Try it in a release build**, on a phone in aeroplane mode too.
- **Update your privacy answers.** What people write is data you collect, and so is their email. Both stores ask about it.
- **Don't ask for stars here.** Apple's and Google's review prompts are a different thing, and they shouldn't hang on what someone writes here.

## What we ran {#tested}

On 1 January 2027, with Expo SDK 58, React Native 0.88, `expo-observe` 58.1.2 and `@sentry/react-native` 8.28.1:

- The form and the table, in Expo's web version against Postgres and PostgREST, which is what Supabase runs. A message was saved, and neither a visitor nor a signed-in user could read the table.
- All of the code through the type checker, and into iOS and Android bundles.
- **Not on a phone**, and the Observe and Sentry versions haven't been sent to a real account.

The pictures are from the web version. Prices and limits come from [Expo](https://expo.dev/pricing), [Sentry](https://sentry.io/pricing/) and [Supabase](https://supabase.com/pricing), and the Observe details from [Expo's page on user feedback](https://docs.expo.dev/eas/observe/feedback/).
