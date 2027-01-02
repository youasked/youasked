## Only you, or everyone {#setup}

You choose when you set an app up, in `npx youasked init`, on the page that turns it on, or with a coding agent:

- **Only you.** Picked for new apps. Each person has their own conversation with you, like a support chat inside your app. Nobody sees anyone else's requests, votes or comments, and there is no [public board](/docs/public-board) or share page. Best for problems, because people often include their email or what they paid.
- **Everyone.** A shared list of ideas and problems. Anyone using your app can read it, vote and join in.

Apps from before this choice keep what they had. Change it in the dashboard under **Settings**, or with the admin API (`false` is everyone):

```bash
curl -X PATCH https://api.youasked.dev/v1/admin/app \
  -H "Authorization: Bearer $YOUASKED_SECRET_KEY" \
  -H "content-type: application/json" \
  -d '{"privateMode": true}'
```

## How it works {#how}

- Your inbox becomes conversations: **Needs reply**, **All** and **Done**.
- Reply to one person, or link several people who asked for the same thing to one request. Each keeps their own conversation, follows the linked request's status, and is told in their own thread when it ships.
- What people wrote to only you never becomes public, whatever you choose later. That goes for new conversations, and for a message someone added to an older request while only you could read it. Only what people write after you choose **Everyone** is for everyone.
- The API enforces all of this, so older SDK versions can't show anything they shouldn't. They do still say things like "Popular right now" above an empty list. React Native from 0.4.5, iOS and Android from 0.4.3 and the web show the right words.
- Nothing is looked up while someone types. What they write is sent when they press Send. (Older SDK versions could look something up if a person typed before the app's settings had loaded. The server doesn't search for it or keep it.)
- The entry points switch their wording, for example "Message the team" instead of "Request a feature".

Does your app have sign-in? Connect it with [signed users](/docs/identity). Every reply then reaches the right person, on every device they use. Until you do, conversations stay with the phone or browser: if one person signs out of your app and another signs in on the same phone, they see the same conversations.

## One private message on a public board {#one-off}

When everyone can read, the web SDK can still open a private message to your team: `open({ view: "new", private: true })`. Only that person and your team see it.
