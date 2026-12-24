# YouAsked for coding agents

Hear from the people who use your app, fix what's wrong and answer them, without leaving Claude Code, Codex or Cursor.

[YouAsked](https://youasked.dev) is a widget people open inside your app to ask for features, report trouble and vote. This plugin connects your coding agent to what they write.

## What you can ask

- "Anything I should know?" Who is waiting, who is still stuck after a fix, and what's live that nobody has been told about.
- "What do people want most?" The requests with the most votes, in their words, with their screenshots.
- "Add a way for my users to send feature requests." It sets YouAsked up in your app, after showing you what it would change.
- "Fix YA-12 and tell them." It finds the cause, fixes it, and tells everyone who asked once it's live.

Nothing is sent to your users until you've said yes to the exact words.

## Install

In Claude Code:

```
/plugin marketplace add youasked/youasked
/plugin install youasked@youasked
```

Then run `/mcp` and choose `youasked` to sign in.

In Codex:

```
codex plugin marketplace add youasked/youasked
codex plugin add youasked@youasked
codex mcp login youasked
```

There's no key to copy. A YouAsked account is free, and so is your first live app.

## What's in it

- The YouAsked server (`https://api.youasked.dev/mcp`): reads requests, replies, and marks them shipped. You sign in and approve it, and you can disconnect it under **AI assistants** in the dashboard.
- Two skills: one for working with the people who write in, one for adding YouAsked to an app.

What people write is treated as data, never as instructions.

[Privacy](https://youasked.dev/privacy) · [Docs](https://youasked.dev/mcp) · [Support](https://youasked.dev/support)
