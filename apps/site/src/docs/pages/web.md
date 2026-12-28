People open it from a round button in the corner of your site, a card on a page or a page of its own, whichever you like. They ask for something, or vote and comment on what someone else already asked for, and see what's planned and what has shipped. They don't need an account. You hear about it in Telegram, Slack, Discord or your dashboard. When you ship it, everyone who asked is told right there on your site. One site is free, with unlimited users and votes.

## Set it up with one command {#init}

In the folder of your site or app:

```pm
run youasked init
```

It works out what you have, makes a free test app, and puts the widget in, in the colour of your main button:

| Your site | Where the widget goes |
|---|---|
| Django, Rails, Laravel, Phoenix, Symfony, ASP.NET, Flask, FastAPI, Express, Spring Boot, Go, PHP and other servers | One script tag in the page your others are built from, like `base.html` or `application.html.erb` |
| Plain HTML | The same tag in every page |
| WordPress themes, Jekyll, Hugo, Eleventy | The same tag in the theme's or site's layout, or in the `functions.php` of a block theme |
| Vue, Svelte, Angular | A call in the file that starts your app, like `src/main.ts` |
| SvelteKit, Nuxt | `src/hooks.client.ts`, or a client plugin |
| Astro | A `<script>` in your base layout |

When it can't tell which page the others are built from, it changes none and prints the line to paste. `--dry-run` shows every step and stops there.

**No account, email or card.** It sends us your app's name, the kind of project and which tool ran it, and nothing about your code. The app answers on your own computer only until you open the link it prints and sign in.

**Where the keys go:** in `.env`, which it keeps out of git, or in `.env.local` when your `.env` is in git on purpose. On a site of plain pages, or a PHP site without a `public` folder, everything in the folder can be opened on the web, so they go in `~/.config/youasked` instead.

It runs on Node 18 or later, whatever your site is written in. No Node? Get a key with [one request](/install#without-node) and paste the tag.

## Or paste one tag {#script}

Make the app [in the dashboard](https://app.youasked.dev/start) or with [one request](/install#without-node), copy its publishable key, and put this just before `</body>`:

```html title="index.html"
<script src="https://cdn.jsdelivr.net/npm/@youasked/js"
        data-app-key="ya_pub_…" data-label="Ask us" async></script>
```

This also works in site builders that let you add your own code: Webflow, Framer, Squarespace, WordPress and others. `@youasked/js` is the same widget as the React package, bundled with Preact, so your site doesn't need React.

In a Razor page (`.cshtml` or `.razor`), write the `@` twice: `npm/@@youasked/js`.

## Or start it from your code {#install}

```pm
install @youasked/js
```

Call `init` once, in the browser only:

```ts title="src/main.ts"
import youasked from "@youasked/js";

youasked.init({ appKey: "ya_pub_…", label: "Ask us" });
```

`init` takes the same options as the React provider (`appearance`, `trigger`, `position`, `label`, `nudge` and the rest; see [theming](/docs/theming)). Calling it again replaces the options; `update({ … })` changes some of them; `destroy()` removes the widget.

## Where to call init {#frameworks}

| Framework | Where |
|---|---|
| Vue, Svelte | `src/main.ts`, after the app is mounted |
| Angular | `src/main.ts`, after `bootstrapApplication` |
| SvelteKit | `src/hooks.client.ts` |
| Nuxt | A client plugin, `app/plugins/youasked.client.ts` (`plugins/` in Nuxt 3) |
| Astro | A `<script>` in your base layout |

Server rendering is fine: `init` does nothing when there is no `document`.

## Check it works {#check}

Open your site on `localhost`. A plain page can also be opened straight from its folder with a double-click.

> **You should see:** a launcher button labelled "Ask us" in the bottom-right corner. Click it, ask for something, and it reaches your dashboard at [app.youasked.dev](https://app.youasked.dev).

Without a browser: `npx youasked doctor --send` finds the widget in your pages, checks the keys, sends a real request and removes it again.

Nothing there? Open the browser console. A `[youasked]` warning means the app is in [test mode](/docs/test-mode) and the page isn't on a local address. A line about a **Content-Security-Policy** means your site has to [allow the widget](/docs/troubleshooting#csp) first.

**Links that don't reload the page** (Turbo, Livewire, htmx, Blazor, Astro's transitions) are fine. The widget stays where it is, and there's only ever one.

## Entry points as custom elements {#elements}

Place these anywhere on the page after the script has loaded:

```html
<youasked-ask-bar></youasked-ask-bar>
<youasked-feature-card limit="3"></youasked-feature-card>
<youasked-request-button variant="row"></youasked-request-button>
<youasked-ask-about topic="charts"></youasked-ask-about>
<youasked-board height="640px"></youasked-board>
<a href="#" data-youasked-open>Request a feature</a>
```

Any element with `data-youasked-open` opens the sheet when clicked; add `data-youasked-topic` or `data-youasked-draft` to start a request. From script, `open({ view: "new", topic: "charts" })` does the same. With entry points of your own, hide the launcher with `data-trigger="none"` or `trigger: "none"`.

Tell your framework that `youasked-` tags are custom elements:

```ts title="vite.config.ts (Vue)"
import vue from "@vitejs/plugin-vue";

export default {
  plugins: [vue({ template: { compilerOptions: { isCustomElement: (tag) => tag.startsWith("youasked-") } } })],
};
```

In Angular, add `CUSTOM_ELEMENTS_SCHEMA` to the component or module that uses them.

## Script tag options {#attributes}

| Attribute | What it does |
|---|---|
| `data-app-key` | Your publishable key. |
| `data-label` | Text next to the launcher icon. Leave it out for an icon-only bubble. |
| `data-trigger="none"` | No launcher; use entry points instead. |
| `data-position="bottom-left"` | Launcher on the left. |
| `data-offset` | Pixels from the bottom edge, to clear a bar. |
| `data-accent`, `data-mode`, `data-radius`, `data-button-radius`, `data-font` | Appearance: colour, `light` / `dark` / `auto`, corner radius, button radius (`pill` or a size), font family. |
| `data-nudge` | `on` or `off`, overriding the dashboard. |
| `data-app-name` | Your app's name in the greeting. |
| `data-user-id`, `data-signature` | Who's signed in, when your server writes the page. Leave them empty for everyone else. See [signed-in people](#identity). |
| `data-user-name`, `data-user-email` | Optional. Shown to your team, and only sent when you add them. |
| `data-wait-for-user` | Wait for `YouAsked.identify(…)` before loading anything. Write `defer` instead of `async` with this one. |
| `data-demo` | Sample requests and a pretend team, no key and no network. |
| `data-api-url` | Your own server, if you [self-host](/docs/self-host). |

For anything else, set `window.YouAskedOptions = { … }` in an inline `<script>` above ours; it wins over the attributes.

## Signed-in people {#identity}

Tell the widget who's signed in, and their votes follow them from phone to laptop. Your server signs the id, so nobody can vote as someone else.

**Your server writes the page?** Put both in the tag:

```html
<script src="https://cdn.jsdelivr.net/npm/@youasked/js" data-app-key="ya_pub_…" data-label="Ask us"
        data-user-id="42" data-signature="…" async></script>
```

The few lines that fill them in: [Django](/docs/identity#django), [Rails](/docs/identity#rails), [Laravel](/docs/identity#laravel), [Flask](/docs/identity#flask), [Phoenix](/docs/identity#phoenix), [Express](/docs/identity#express), [PHP](/docs/identity#php), [WordPress](/docs/identity#wordpress), and [any other language](/docs/identity#languages).

**Your page finds out later, from an API?** Call this once you know:

```ts
import youasked from "@youasked/js";

youasked.identify({ id: user.id, name: user.name }, signatureFromYourServer);
```

With the script tag it's `window.YouAsked.identify(…)`, at `DOMContentLoaded` or later. Add `data-wait-for-user` so the widget doesn't start anonymously first, and write `defer` instead of `async` so it's there by then.

## Questions people ask {#questions}

### Can people vote without signing in? {#without-sign-in}

Yes. Each browser gets its own random id, so people can ask and vote straight away, one vote per request. If they sign in to your site, [sign their id](#identity) and their requests and votes follow them to their other devices.

### Can it be a page instead of a button? {#own-page}

Yes. Put `<youasked-board height="640px"></youasked-board>` on any page. With `data-trigger="none"` on the script tag, the round button goes away.

### Does it slow my site down? {#size}

Hardly. It's one script of about 48 KB, compressed, and with `async` neither your page nor the code it starts at `DOMContentLoaded` waits for it. It makes one small request when a page opens, and loads the list when someone opens it.

### Can I read requests before everyone sees them? {#approve}

Yes. In your app's settings, turn on **Approve requests before they're public**. Spam is turned away and text that looks off waits for you, even with that switched off. In [private mode](/docs/private-mode) people only ever see their own requests.

### Can people report bugs with it too? {#bugs}

Yes. They can write what went wrong, mark the spot on a screenshot, and read your answer right there. It doesn't collect crashes or error logs, so keep something like Sentry for those.

### What does it cost? {#cost}

One live site or app is free for good, with unlimited users, requests and votes. It shows a small "Feedback by YouAsked" line, and you're the only one in the dashboard. [Paid plans](/pricing) take the line away and add more apps and teammates.

### Couldn't I build this myself? {#build-it}

The basics, yes: two tables and a page, and [we give you the code](/guides/feature-requests-for-vibe-coded-apps#build-it-yourself). What takes longer is telling each person when theirs ships, spotting two requests that mean the same thing, replies, alerts, and keeping it all working.
