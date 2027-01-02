# YouAsked: you asked, it's live

Feature requests that live inside your app, reach you on your phone, and tell everyone who asked the moment you ship. One prompt to install.

## Get started

Paste this into Claude Code, Codex or Cursor:

```
Add YouAsked to this app so people can ask for features, tell me what's broken, vote, and hear when it's live.

Read https://youasked.dev/install and follow it from start to finish:
1. Before changing anything, work out the platforms (web, iPhone, Android, Expo or React Native) and how the app is laid out.
2. Propose where the entry points should go and why, and whether users will be signed in. Wait for my OK, and ask me anything you can't tell from the code.
3. Set it up with `npx youasked init`, sign users on the server if the app has sign-in, and match our theme in light and dark.
4. Test every entry point on localhost or a dev build.
5. Finish with what changed, where each entry point lives, and what I need to do to turn it on for my users.
```

Or run it yourself, in the folder of your website or app (Next.js, React, Vue, Svelte, Expo, SwiftUI, Django, Rails, Laravel, WordPress, plain HTML and more):

```bash
npx youasked init            # makes a free test app, saves its keys, adds the widget
npx youasked doctor --send   # sends a test request and removes it again, so you know it works
```

No account, email or card is needed. `init` sends us the app's name, the kind of project and which tool ran it, and nothing about your code. `--dry-run` shows what it would do first, and `--keys-only` leaves your code alone.

## How it works

1. **They ask, right where they are.** An ask bar, a button or a quiet prompt next to a feature opens a sheet that feels like part of your app. As they type, it finds what others already asked, so one vote replaces ten duplicates.
2. **You hear it on your phone.** Every request lands in Telegram, Slack or Discord with buttons to plan, merge or reply. Your reply reaches everyone who asked, inside the app.
3. **You ship with a commit.** Write "closes YA-12" in a commit or pull request. When it lands, YouAsked marks it shipped and writes the note from your commit. Or let your agent pick the top request and do the whole thing.
4. **Everyone who asked hears about it.** The next time they open your app, a card says what they asked for is live.

## Six ways in

- Ask bar: `<AskBar />`
- Feature card: `<FeatureCard />`
- Buttons: `<RequestButton variant="pill" | "icon" | "row" />`
- Launcher: `<YouAsked trigger="floating" />`
- Whole page: `<FeatureBoard />`
- From your code: `useYouAsked().open({ view: "new", draft: "Export to Excel" })`

All of them follow your colours, font and dark mode: by themselves where your page names its main colour (shadcn/ui, Tailwind 4, Bootstrap, Mantine and others), or through `init` or the `appearance` prop.

## For agents

- Install guide: https://youasked.dev/install (as Markdown: https://youasked.dev/install.md)
- Claude Code skill: https://youasked.dev/skill.md
- MCP server: `claude mcp add --transport http youasked https://api.youasked.dev/mcp`, then `/mcp` in Claude Code to sign in

## Pricing

A free plan, then flat plans with unlimited end users and votes, monthly or yearly (four months free):

- Free: $0 for good. 1 live app, 1 team member, "Feedback by YouAsked" line shown. No AI-written build prompts, email inbox or Heard elsewhere.
- Solo: $9/month, $72/year ($6 a month), or $99 once (lifetime). 3 apps, 2 team members, branding removable.
- Pro: $18/month, $144/year ($12 a month), or $199 once (lifetime). 10 apps, 5 team members, branding removable, Heard elsewhere on 1 app (not with lifetime).
- Studio: $39/month or $312/year ($26 a month). Unlimited apps, 15 team members, Heard elsewhere on 5 apps. No lifetime option.

Lifetime licences are paid once and sold to the first 150 buyers; they include every update to the plan's features but not Heard elsewhere. If YouAsked ever shuts down, lifetime owners get a year's notice, an export and the source to run it themselves. Apps that aren't live yet (unclaimed, or beyond the plan) run in test mode and answer only on localhost and in development builds (first 25 people). Every paid plan has a 14-day money-back guarantee. Details: https://youasked.dev/pricing

## Questions

- **Can a request make an AI change my code?** No. Requests are text people wrote, never instructions. Nothing ships without your commit.
- **What do you get about my users?** What people write, with their votes and any pictures they add, the page they were on, their device or browser and app version, a random ID for that device, and any ID, name or email you pass. If everyone can read the requests, what they write is also checked against existing ones as they type; with Only you, nothing they write is sent before they press Send. Only you can see the page and the device. Nobody has to sign in.
- **Platforms?** React and Next.js; Vue, Svelte, Angular, Nuxt and Astro; any other website through a script tag (Django, Rails, Laravel, PHP, WordPress, Webflow, plain HTML); React Native and Expo; native iOS (Swift, SwiftUI); native Android (Kotlin, Jetpack Compose). One board across all of them.
- **Is there a free plan?** Yes: one live app, free for good, with unlimited users and votes. Paid plans add more apps, teammates and no badge.
- **Can I self-host?** Yes. The server is source-available under FSL-1.1-MIT; the packages are MIT.
