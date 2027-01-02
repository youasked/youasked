---
name: add-feature-requests
description: Add feature requests, a feedback widget or a voting board to an app with YouAsked. Use when the user wants people to send ideas, feedback or feature requests from inside their app or website, vote on what to build next, or hear when what they asked for ships.
---

# Add feature requests to an app

YouAsked is a widget people open inside the app to ask for features, vote and get replies. The first live app is free, with unlimited users. If the app already has a feedback or support tool, say so and ask before adding another.

1. Look first: which framework, how people sign in (if they do, plan to connect it: until then, two people who share a phone see each other's messages there), and where a settings screen, a header and a home screen are.
2. Show the user what setup would do: `npx youasked init --dry-run`. It sends nothing and changes nothing. The real run sends the app's name, who can read what people write, the kind of project and which tool ran it, needs no account, email or card, and makes a test app that answers on localhost only.
3. Ask who can read what people write. **Only you** (the default): each person has their own conversation with them. **Everyone**: a shared list people can read, vote on and join in. If they want voting or a board, that's everyone. If you can't ask, take the default and tell them.
4. With their OK, run `npx youasked init --yes --readers only-you` (or `--readers everyone`) in the project's folder. It works whatever the project is made with (Next.js, React, Vue, Svelte, Expo, SwiftUI, Django, Rails, Laravel, PHP, plain HTML and more), saves the keys and adds the widget in the colour of the main button. In Next.js it also recognises people signed in with Supabase, Clerk, Better Auth or Auth.js. `--keys-only` leaves the code to you.
5. Place two or three ways to ask where they fit the app, such as a row in settings and a button in the header, instead of the floating button. Which to use where, theming and every platform: https://youasked.dev/install
6. Check it: `npx youasked doctor --send` sends a test request and removes it again. Then look at it in the app, in light and dark, and at phone size.
7. Finish with the claim link `init` printed. They open it and sign in, and the app is live for free. Nobody else has that link.

No terminal here? The `create_app` tool makes the app in the user's account and returns its key with the code, and `check_setup` says whether it works.

The secret key (`ya_sec_…`) stays on the server. Never put it in client code or a public variable.
