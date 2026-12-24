## Get a key {#key}

In a project with a `package.json`, `npx youasked init` makes a free test app and prints where the code goes in your framework. No account, email or card: it sends us your app's name, the kind of project and which tool ran it, and the app answers on `localhost` only until you open the link it prints and sign in.

For a plain HTML page or a site builder, [make the app in the dashboard](https://app.youasked.dev/start) and copy its publishable key.

## Add the script tag {#script}

With no build step, one tag before `</body>` is enough:

```html title="index.html"
<script src="https://cdn.jsdelivr.net/npm/@youasked/js"
        data-app-key="ya_pub_…" data-label="Ask us" defer></script>
```

This works on plain HTML pages and in no-code builders that let you add custom code: Webflow, Framer, WordPress and others. `@youasked/js` is the same widget as the React package, bundled with Preact, so your site doesn't need React.

## Or install it with a bundler {#install}

```pm
install @youasked/js
```

Call `init` once, in the browser only:

```ts title="main.ts"
import { init } from "@youasked/js";

init({ appKey: "ya_pub_…", label: "Ask us" });
```

`init` takes the same options as the React provider (`appearance`, `trigger`, `position`, `label`, `nudge` and the rest; see [theming](/docs/theming)). Calling it again replaces the options; `update({ … })` changes some of them; `destroy()` removes the widget.

## Where to call init {#frameworks}

| Framework | Where |
|---|---|
| Vue | `main.ts`, or `onMounted` in your root component |
| Nuxt | A client plugin, `plugins/youasked.client.ts` |
| Svelte, SvelteKit | `onMount` in your root layout |
| Angular | `ngOnInit` in the root component |
| Astro | A `<script>` in your base layout |

Server rendering is fine: `init` does nothing when there is no `document`.

## Check it works {#check}

Open your site on `localhost`.

> **You should see:** a launcher button labelled "Ask us" in the bottom-right corner. Click it, ask for something, and it reaches your dashboard at [app.youasked.dev](https://app.youasked.dev).

Nothing there? Open the browser console. A `[youasked]` warning means the app is in [test mode](/docs/test-mode) and the page isn't on a local address. `npx youasked doctor` checks the key and that the API accepts it (it can't see an `init` call, so ignore its wiring warning). See [troubleshooting](/docs/troubleshooting).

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
| `data-wait-for-user` | Wait for `YouAsked.identify(…)` before loading anything. |
| `data-demo` | Sample requests and a pretend team, no key and no network. |
| `data-api-url` | Your own server, if you [self-host](/docs/self-host). |

For anything else, set `window.YouAskedOptions = { … }` before the script loads; it wins over the attributes.

## Sign your users {#identity}

Sign the user's id on your server, then identify them in the page:

```ts
import { identify } from "@youasked/js";

identify({ id: user.id, name: user.name }, signatureFromYourServer);
```

With the script tag, use `window.YouAsked.identify(…)` and add `data-wait-for-user` so the widget doesn't start anonymously first. The server side is on the [identity](/docs/identity) page.
