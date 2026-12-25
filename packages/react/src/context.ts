import { createContext, useContext, type CSSProperties } from "react";
import type { Client, Config, WhatsNew } from "./client";
import type { Say } from "./words";

export type OpenOptions = {
  /** "home" is the chat-style start screen; "new" opens it with the composer focused. */
  view?: "home" | "new" | "board" | "shipped" | "mine";
  requestId?: string;
  /** Pre-fills the composer, e.g. "Export to Excel" from a locked feature. */
  draft?: string;
  /**
   * What the request is about, e.g. "charts". It's saved with the request, and the composer asks
   * "What would make charts better?". "search" and "locked" are used by AskForIt and keep the default wording.
   */
  topic?: string;
  /** Replaces the composer's placeholder. */
  placeholder?: string;
  /**
   * Opens a private message to the team instead of a public request: only this person and the team
   * ever see it, even when the app's board is public. Use it for "contact us" and help entry points.
   */
  private?: boolean;
  /** Set by the corner message: the chat starts with that message, so it reads as a reply to it. */
  via?: "message";
};

export type Route =
  | { view: "home"; draft?: string; focus?: boolean; topic?: string; placeholder?: string; private?: boolean; via?: "message" }
  | { view: "board"; tab?: "top" | "new" | "shipped" }
  /** `from` is where Back goes: the list they opened it from. */
  | { view: "detail"; id: string; from?: "home" | "board" | "mine" }
  | { view: "mine" };

/** Topics that tag a request without changing how the composer talks. */
const QUIET_TOPICS = new Set(["search", "locked"]);

export function toRoute(o: OpenOptions = {}, say: Say): Route {
  if (o.requestId) return { view: "detail", id: o.requestId };
  const topic = o.topic?.trim() || undefined;
  const placeholder = o.placeholder ?? (topic && !o.draft && !QUIET_TOPICS.has(topic) ? say("placeholderTopic", { topic }) : undefined);
  const scope = { topic, placeholder, ...(o.private ? { private: true } : {}), ...(o.via === "message" ? { via: "message" as const } : {}) };
  switch (o.view) {
    case "new":
      return { view: "home", draft: o.draft, focus: true, ...scope };
    case "board":
      return { view: "board" };
    case "shipped":
      return { view: "board", tab: "shipped" };
    case "mine":
      return { view: "mine" };
    default:
      return { view: "home", draft: o.draft, focus: Boolean(o.draft || topic), ...scope };
  }
}

export type InternalContext = {
  open: (options?: OpenOptions) => void;
  close: () => void;
  isOpen: boolean;
  unseenCount: number;
  client: Client;
  config: Config | null;
  /** The settings couldn't be loaded, so nothing should wait for them. We ask again when the person comes back. */
  failed: boolean;
  markSeen: (ids: string[]) => void;
  /** What shipped since this person's last visit, until they've been shown it. */
  whatsNew: WhatsNew | null;
  dismissWhatsNew: () => void;
  /**
   * Hides the sheet, lets the person draw on the page, and resolves with a screenshot of it
   * (null if they cancel or the page can't be captured).
   */
  pointAtIt: () => Promise<Blob | null>;
  /** Spread onto any element that renders widget UI inside the host page. */
  scope: { className: string; style?: CSSProperties; "data-ya-mode"?: string };
  appName: string;
  /** The app's icon: from the appIcon prop, else the page's apple-touch-icon or a large favicon, else null. */
  appIcon: string | null;
  title: string;
  greeting?: string;
  /** Who the corner message and the chat's first message come from, if the developer set it up. */
  persona: import("./message").Persona | null;
  /** Every word on screen, in the language the app chose. */
  say: Say;
  /** The corner message's words. */
  message: string;
  /** The app isn't on for this site, or it has no key: nothing shows, so visitors never meet a button that does nothing. */
  off: boolean;
  /** Sample requests because there's no key yet, on the developer's own computer. */
  keyless: boolean;
  /** Tells the app that the sheet or the page of requests is on screen. */
  opened: () => void;
};

export const YouAskedContext = createContext<InternalContext | null>(null);

export function useInternal(): InternalContext {
  const ctx = useContext(YouAskedContext);
  if (!ctx) throw new Error("YouAsked components must be rendered inside <YouAsked>…</YouAsked>");
  return ctx;
}

/** The widget's words, for its own components. */
export const useSay = () => useInternal().say;

/** Open, close and the unseen badge count, for wiring YouAsked to your own buttons. */
export function useYouAsked() {
  const { open, close, isOpen, unseenCount } = useInternal();
  return { open, close, isOpen, unseenCount };
}

/** Opens the panel from anywhere, even outside React. */
export function openYouAsked(options?: OpenOptions) {
  window.dispatchEvent(new CustomEvent("youasked:open", { detail: options ?? {} }));
}
