// The script-tag build. Sets window.YouAsked, and starts itself when the tag carries data-app-key:
//
//   <script src="https://cdn.jsdelivr.net/npm/@youasked/js"
//           data-app-key="ya_pub_…" data-label="Ask us" data-accent="#2b4bee" async></script>
//
// A page your server writes can say who's signed in right there: data-user-id and data-signature.
import api, { init, type Options } from "./index";

declare global {
  interface Window {
    YouAsked: typeof api;
    YouAskedOptions?: Options;
  }
}

// Sites that swap the <body> when you follow a link (Turbo, Livewire, htmx) run this tag again on every page. The first
// copy is still on the page then, so it gets the new options instead of a second widget appearing.
const running = window.YouAsked;
window.YouAsked = running ?? api;

const tag = document.currentScript as HTMLScriptElement | null;
const d = tag?.dataset ?? {};

function fromTag(): Options | null {
  // Options set on the page before the script loads win over the tag's data- attributes.
  if (window.YouAskedOptions) return window.YouAskedOptions;
  if (!d.appKey && d.demo === undefined) return null;
  const n = (v?: string) => (v === undefined || v === "" || Number.isNaN(Number(v)) ? undefined : Number(v));
  const appearance = {
    ...(d.accent ? { accent: d.accent } : {}),
    ...(d.mode ? { mode: d.mode as "auto" | "light" | "dark" } : {}),
    ...(d.radius ? { radius: n(d.radius) ?? d.radius } : {}),
    ...(d.buttonRadius ? { buttonRadius: d.buttonRadius === "pill" ? ("pill" as const) : (n(d.buttonRadius) ?? d.buttonRadius) } : {}),
    ...(d.font ? { fontFamily: d.font } : {}),
  };
  return {
    appKey: d.appKey,
    demo: d.demo !== undefined,
    trigger: d.trigger === "none" ? "none" : "floating",
    position: d.position === "bottom-left" ? "bottom-left" : "bottom-right",
    label: d.label,
    appName: d.appName,
    apiUrl: d.apiUrl,
    offset: n(d.offset),
    user: d.userId ? { id: d.userId, name: d.userName || undefined, email: d.userEmail || undefined } : undefined,
    signature: d.signature || undefined,
    nudge: d.nudge === "off" ? false : d.nudge === "on" ? true : undefined,
    // A page that signs users in later calls YouAsked.identify(); data-wait-for-user holds the widget until then.
    ready: d.waitForUser === undefined,
    appearance: Object.keys(appearance).length ? appearance : undefined,
  } as Options;
}

const start = () => {
  const opts = fromTag();
  if (opts) (running?.init ?? init)(opts);
};
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
else start();
