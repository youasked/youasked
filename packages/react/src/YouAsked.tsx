import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentType, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { createClient, YouAskedError, type Client, type Config, type Notice, type WhatsNew, type YouAskedUser } from "./client";
import { YouAskedContext, toRoute, useInternal, useSay, type InternalContext, type OpenOptions, type Route } from "./context";
import { createDemoClient } from "./demo";
import { IconCheck, IconClose, IconIdea, IconImage } from "./icons";
import { resolveNudge, useNudge, type NudgeSettings } from "./nudge";
import { MessagePopup, defaultMessage, resolvePersona, type Persona } from "./message";
import { injectStyles } from "./styles";
import { resolveTokens, tokenStyle, type Appearance } from "./theme";
import { DidItWork } from "./shared";
import { Navigator } from "./views";
import { createWords, type Strings } from "./words";

let warnedTestMode = false;

export const DEFAULT_API_URL = "https://api.youasked.dev";

export type YouAskedProps = {
  /**
   * Publishable key (ya_pub_…). Safe to ship in client code. Without one you get a demo with sample requests on
   * localhost, and nothing at all anywhere else.
   */
  appKey?: string;
  /**
   * Runs entirely in the browser with sample requests and a pretend team, no network. Posting, voting,
   * commenting and a reply a few seconds later all work. For docs, Storybook and landing pages.
   * "quiet" starts without the sample "what's new", e.g. to preview the corner message. "only-you" shows an app
   * where each person only has their own conversations with the team.
   */
  demo?: boolean | "quiet" | "only-you";
  /** Who's asking. Leave out for anonymous visitors. */
  user?: YouAskedUser | null;
  /** hex HMAC-SHA256 of user.id with your secret key, made on your server (see `signUser`). */
  signature?: string | null;
  /** Your app's version (e.g. "2.3.1"), shown to your team next to each request. The browser and OS are sent automatically. */
  appVersion?: string | null;
  /** Set false while you're still fetching the signature; the widget waits instead of acting anonymously. */
  ready?: boolean;
  appearance?: Appearance;
  /** "floating" adds a chat-style launcher in the corner. "none" if you use the inline entry points or your own buttons. */
  trigger?: "floating" | "none";
  position?: "bottom-right" | "bottom-left";
  /** Text next to the launcher icon. Leave empty for an icon-only bubble. */
  label?: string;
  /** Your app's name in the greeting. Defaults to the name you created the app with. */
  appName?: string;
  /** Square image URL for your app's icon. By default it's found from the page (apple-touch-icon or a large favicon); false hides it. */
  appIcon?: string | false;
  /** First message on the home screen. */
  greeting?: string;
  /** Heading of the full list. */
  title?: string;
  /**
   * Your own words for anything the widget says, to translate it or change the tone. Keep the {placeholders}.
   * What you leave out stays English. The full list is exported as `WORDS`.
   */
  strings?: Strings;
  /** Language for dates and plurals, e.g. "es" or "pt-BR". The words themselves come from `strings`. */
  locale?: string;
  /** Distance in px from the bottom edge for the launcher, toast, desktop panel and "Show us" bar, e.g. to clear a tab bar. */
  offset?: number;
  /** Show the corner card for replies, shipped requests and what's new. Turn off for previews embedded in a page. */
  cards?: boolean;
  /**
   * The occasional "Got an idea for <App>?" prompt. Set it up in the dashboard; this overrides it:
   * false turns it off, true turns it on with the dashboard's (or default) settings, an object
   * changes individual settings, e.g. `{ everyDays: 14, activeSeconds: 60 }`.
   */
  nudge?: boolean | Partial<NudgeSettings>;
  /**
   * Who the corner message and the chat's first message come from: your photo, name, a short role line
   * and a welcome note. Set it up in the dashboard ("Message from you"); this overrides it, and false
   * goes back to the app's icon and name.
   */
  persona?: Partial<Persona> | false;
  /** Called each time the sheet opens or a `<FeatureBoard>` appears. A good moment to check again who's signed in. */
  onOpen?: () => void;
  apiUrl?: string;
  children?: ReactNode;
};

/**
 * localStorage backup for "what's new", for when the server can't be told (offline, blocked). Kept per
 * app and person so two people sharing a browser don't hide each other's news. The demo never uses it.
 */
function lastWhatsNew(key: string | null): number {
  try {
    return key ? Number(localStorage.getItem(key)) || 0 : 0;
  } catch {
    return 0;
  }
}

let saidKeyless = false;

/** The same addresses test mode counts as development. An HTML file opened with a double-click has no address at all. */
const onThisComputer = () => location.protocol === "file:" || /^(localhost|127\.0\.0\.1|\[::1\])$|\.(localhost|local)$/.test(location.hostname);

function coveredBy(news: WhatsNew | null, n: Notice): boolean {
  return n.kind === "shipped" && Boolean(news?.items.some((i) => i.id === n.requestId));
}

export function YouAsked({
  appKey = "",
  demo: asked = false,
  cards = true,
  nudge: nudgeProp,
  persona: personaProp,
  user,
  signature,
  appVersion,
  ready = true,
  appearance,
  trigger = "floating",
  position = "bottom-right",
  label,
  appName,
  appIcon,
  greeting,
  title: givenTitle,
  strings,
  locale,
  offset,
  onOpen,
  apiUrl = DEFAULT_API_URL,
  children,
}: YouAskedProps) {
  // Hosts often write the words inline, so compare what they say rather than the object.
  const stringsKey = JSON.stringify(strings ?? {});
  const say = useMemo(() => createWords(JSON.parse(stringsKey) as Strings, locale), [stringsKey, locale]);
  const title = givenTitle ?? say("boardTitle");
  const userId = user?.id;
  const userEmail = user?.email;
  const userName = user?.name;
  // Known after the first render, so the server's HTML and the browser's agree.
  const [here, setHere] = useState(false);
  const keyless = !appKey && !asked;
  const demo = asked || (keyless && here ? "quiet" : false);
  const client = useMemo(
    () =>
      demo
        ? createDemoClient(appName, { quiet: demo !== true, onlyYou: demo === "only-you" })
        : createClient({ appKey, apiUrl, user: userId == null ? null : { id: userId, email: userEmail, name: userName }, signature, appVersion }),
    [demo, appName, appKey, apiUrl, userId, userEmail, userName, signature, appVersion],
  );
  const whatsNewKey = demo ? null : `youasked:whats-new:${appKey}:${userId ?? "anon"}`;
  const layer = useRef<HTMLDivElement>(null);
  const body = useBody(layer);
  const [route, setRoute] = useState<Route | null>(null);
  const [config, setConfig] = useState<Config | null>(null);
  const [failed, setFailed] = useState(false);
  // Until somebody claims the app it only works on localhost; elsewhere the widget stays out of the way.
  const [testMode, setTestMode] = useState(false);
  const off = testMode || (keyless && !here);
  const [whatsNew, setWhatsNew] = useState<WhatsNew | null>(null);
  const [whatsNewToast, setWhatsNewToast] = useState(false);
  const [capture, setCapture] = useState<{
    Layer: ComponentType<{ onDone: (image: Blob) => void; onCancel: () => void }>;
    resolve: (image: Blob | null) => void;
  } | null>(null);
  const tokens = useTokens(appearance, body, `${config !== null}|${route !== null}`);
  const openerRef = useRef<Element | null>(null);
  const [detectedIcon, setDetectedIcon] = useState<string | null>(null);

  useEffect(() => {
    if (appIcon === undefined) setDetectedIcon(findPageIcon());
  }, [appIcon]);

  useEffect(() => setHere(onThisComputer()), []);

  useEffect(() => {
    if (!keyless || saidKeyless) return;
    saidKeyless = true;
    if (onThisComputer()) console.info("[youasked] No appKey yet, so these are sample requests and nothing leaves this page. To connect your app, run: npx youasked init. Already did? Restart your dev server so it reads the new key.");
    else console.warn("[youasked] No appKey, so nothing is shown here. Add your ya_pub_… key to your host's environment variables, then deploy again.");
  }, [keyless]);

  // Tabs stay open for days, so look for replies and "it's live" again when someone comes back to the
  // tab or the connection does (at most once a minute, or straight away when the last try failed).
  const [refresh, setRefresh] = useState(0);
  const lastLoad = useRef(0);
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastLoad.current > 60_000) setRefresh((n) => n + 1);
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, []);

  useEffect(() => {
    if (!ready || (keyless && !here)) return;
    let alive = true;
    lastLoad.current = Date.now();
    client
      .config()
      .then((c) => {
        if (!alive) return;
        // Only what shipped after the last time they were shown the list, even if the server missed the news.
        const seenAt = lastWhatsNew(whatsNewKey);
        const items = c.whatsNew?.items.filter((i) => i.shippedAt > seenAt) ?? [];
        const news = c.whatsNew && items.length ? { ...c.whatsNew, items } : null;
        setConfig(c);
        setFailed(false);
        setWhatsNew(news);
        // A toast on first load, unless a notice that isn't already part of the list is waiting.
        setWhatsNewToast(Boolean(news) && c.unseen.filter((n) => !coveredBy(news, n)).length === 0);
      })
      .catch((err) => {
        if (!alive) return;
        if (!(err instanceof YouAskedError) || err.code !== "test_mode") {
          lastLoad.current = 0;
          setFailed(true);
          return;
        }
        setTestMode(true);
        if (!warnedTestMode) {
          warnedTestMode = true;
          console.warn(`[youasked] ${err.detail ?? "This app is in test mode. It works on localhost until somebody claims it: https://app.youasked.dev"}`);
        }
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, ready, refresh, keyless && !here]);

  // The demo's pretend team writes in a few seconds after you post.
  useEffect(() => {
    if (!("onNotice" in client)) return;
    return (client as ReturnType<typeof createDemoClient>).onNotice((n) =>
      setConfig((c) => (c ? { ...c, unseen: [...c.unseen, n] } : c)),
    );
  }, [client]);

  const dismissWhatsNew = useCallback(() => {
    setWhatsNew(null);
    setWhatsNewToast(false);
    try {
      if (whatsNewKey) localStorage.setItem(whatsNewKey, String(Date.now()));
    } catch {
      /* private mode: the server still remembers */
    }
    client.whatsNewSeen().catch(() => {});
  }, [client, whatsNewKey]);

  const pointAtIt = useCallback(
    () =>
      new Promise<Blob | null>((resolve, reject) => {
        // The screenshot library only loads the first time someone asks to point at something.
        import("./capture").then(
          (m) => setCapture({ Layer: m.default, resolve }),
          (err) => reject(err),
        );
      }),
    [],
  );

  const open = useCallback((options?: OpenOptions) => {
    if (off) return;
    openerRef.current = document.activeElement;
    setRoute(toRoute(options, say));
  }, [say, off]);

  const close = useCallback(() => {
    setRoute(null);
    (openerRef.current as HTMLElement | null)?.focus?.({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onOpen = (e: Event) => open((e as CustomEvent<OpenOptions>).detail);
    window.addEventListener("youasked:open", onOpen);
    return () => window.removeEventListener("youasked:open", onOpen);
  }, [open]);

  const tellHost = useRef(onOpen);
  useEffect(() => {
    tellHost.current = onOpen;
  });
  // Outside React's own work: a promise it returns would be taken for a clean-up, and an error in it would take their app down.
  const opened = useCallback(() => queueMicrotask(() => tellHost.current?.()), []);

  const markSeen = useCallback(
    (ids: string[]) => {
      if (!ids.length) return;
      setConfig((c) => (c ? { ...c, unseen: c.unseen.filter((n) => !ids.includes(n.id)) } : c));
      client.seen(ids).catch(() => {});
    },
    [client],
  );

  const scopeStyle = useMemo(
    () =>
      ({
        ...(tokens ? tokenStyle(tokens) : {}),
        ...(offset !== undefined ? { "--ya-offset": `${offset}px` } : {}),
      }) as CSSProperties,
    [tokens, offset],
  );

  const unseen = config?.unseen ?? [];
  // Answered, while the thank-you is still on screen: nothing left to read.
  const [answered, setAnswered] = useState<string | null>(null);
  const personaKey = typeof personaProp === "object" ? JSON.stringify(personaProp) : personaProp;
  const persona = useMemo(
    () => resolvePersona(config?.persona, personaProp),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(config?.persona ?? null), personaKey],
  );
  const shownName = appName ?? config?.app.name ?? "us";
  const message = config?.nudge?.message ?? (typeof nudgeProp === "object" ? nudgeProp.message : null) ?? defaultMessage(say, shownName, persona);
  const value = useMemo<InternalContext>(
    () => ({
      open,
      close,
      isOpen: route !== null,
      unseenCount: unseen.length,
      client,
      config,
      failed,
      markSeen,
      whatsNew,
      dismissWhatsNew,
      pointAtIt,
      scope: { className: "ya-scope", style: scopeStyle, "data-ya-mode": tokens?.mode },
      appName: appName ?? config?.app.name ?? "us",
      appIcon: appIcon === false ? null : (appIcon ?? detectedIcon),
      title,
      greeting,
      persona,
      say,
      message,
      off,
      keyless,
      opened,
    }),
    [open, close, route, unseen.length, client, config, failed, markSeen, whatsNew, dismissWhatsNew, pointAtIt, scopeStyle, tokens?.mode, appName, appIcon, detectedIcon, title, greeting, persona, say, message, off, keyless],
  );

  // "It's live" notices for things already in the what's-new list wait for that list instead of saying it twice.
  const standing = unseen.filter((n) => n.ask || !coveredBy(whatsNew, n));
  const notice = standing.find((n) => n.ask) ?? standing.find((n) => n.kind === "shipped") ?? standing.find((n) => n.kind === "reply");

  const nudgeSettings = useMemo(
    () => (config && cards && !testMode ? resolveNudge(config.nudge, nudgeProp) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [Boolean(config), JSON.stringify(config?.nudge ?? null), cards, testMode, typeof nudgeProp === "object" ? JSON.stringify(nudgeProp) : nudgeProp],
  );
  const busy = route !== null || Boolean(notice) || (whatsNewToast && Boolean(whatsNew));
  const nudge = useNudge(nudgeSettings, demo ? null : `youasked:nudge:${appKey}:${userId ?? "anon"}`, busy);
  // Opening the sheet any way counts as having been asked.
  useEffect(() => {
    if (route !== null) nudge.engaged();
  }, [route, nudge.engaged]);

  if (off) return <YouAskedContext.Provider value={value}>{children}</YouAskedContext.Provider>;

  return (
    <YouAskedContext.Provider value={value}>
      {children}
      {body &&
        createPortal(
          <div ref={layer} className="ya-scope" data-ya-mode={tokens?.mode} data-ya-skip="" style={scopeStyle}>
            {trigger === "floating" && !capture && (
              <Launcher
                position={position}
                label={label}
                isOpen={route !== null}
                badge={unseen.some((n) => n.id !== answered) || Boolean(nudgeSettings && nudge.show && !busy)}
                onClick={() => (route ? close() : open())}
              />
            )}
            {cards && !notice && whatsNewToast && whatsNew && route === null && (
              <WhatsNewToast
                news={whatsNew}
                position={position}
                trigger={trigger}
                onOpen={() => open()}
                onDismiss={dismissWhatsNew}
              />
            )}
            {nudgeSettings && nudge.show && !busy && (
              <MessagePopup
                persona={persona}
                text={nudgeSettings.message ?? message}
                appName={shownName}
                appIcon={value.appIcon}
                position={position}
                trigger={trigger}
                place={nudgeSettings.position}
                onOpen={() => open({ view: "new", via: "message" })}
                onDismiss={nudge.dismiss}
              />
            )}
            {cards && notice && route === null && (
              <ShippedToast
                key={notice.id}
                client={client}
                notice={notice}
                position={position}
                trigger={trigger}
                onOpen={() => {
                  markSeen([notice.id]);
                  open({ requestId: notice.requestId });
                }}
                onAnswer={() => setAnswered(notice.id)}
                onDismiss={() => markSeen([notice.id])}
              />
            )}
            {route && (
              <Panel
                route={route}
                setRoute={setRoute}
                onClose={close}
                position={position}
                hasLauncher={trigger === "floating"}
                hidden={capture !== null}
              />
            )}
            {capture && (
              <capture.Layer
                onDone={(image) => {
                  capture.resolve(image);
                  setCapture(null);
                }}
                onCancel={() => {
                  capture.resolve(null);
                  setCapture(null);
                }}
              />
            )}
          </div>,
          body,
        )}
    </YouAskedContext.Provider>
  );
}

/**
 * The page's app icon, if it declares one we can trust: an apple-touch-icon, or a favicon of at
 * least 96px. Tiny or vector favicons are skipped (often a monogram that reads badly at avatar size).
 */
function findPageIcon(): string | null {
  const links = Array.from(document.querySelectorAll<HTMLLinkElement>("link[rel~='icon'], link[rel~='apple-touch-icon']"));
  const touch = links.find((l) => l.rel.includes("apple-touch-icon") && l.href);
  if (touch) return touch.href;
  const large = links
    .filter((l) => l.href && !/\.svg(\?|$)/i.test(l.href) && !/\.ico(\?|$)/i.test(l.href))
    .map((l) => ({ l, size: Math.max(0, ...(l.sizes?.value ?? "").split(/\s+/).map((v) => parseInt(v, 10) || 0)) }))
    .filter((x) => x.size >= 96)
    .sort((a, b) => b.size - a.size)[0];
  return large?.l.href ?? null;
}

/**
 * The page's <body>, once it's there. Astro's and Turbo's page transitions put a new one in and tidy <head> without a
 * reload, so the widget moves across and brings its styles. htmx and Blazor empty the one that's there: back in it goes.
 */
function useBody(layer: { current: HTMLElement | null }) {
  const [body, setBody] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const look = () => {
      if (!document.body) return;
      injectStyles();
      setBody(document.body);
    };
    look();
    const observer = new MutationObserver(look);
    observer.observe(document.documentElement, { childList: true });
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!body) return;
    let last = 0;
    const observer = new MutationObserver(() => {
      const el = layer.current;
      // Not twice in a row, so we never fight with something that wants it gone.
      if (!el || el.isConnected || !body.isConnected || Date.now() - last < 100) return;
      last = Date.now();
      injectStyles();
      body.appendChild(el);
    });
    observer.observe(body, { childList: true });
    return () => observer.disconnect();
  }, [body, layer]);
  return body;
}

/** `moment` changes when the page may have been painted since we last looked: our first answer came, or the sheet opened. */
function useTokens(appearance: Appearance | undefined, body: HTMLElement | null, moment: string) {
  const key = JSON.stringify(appearance ?? {});
  const [tokens, setTokens] = useState<ReturnType<typeof resolveTokens> | null>(null);
  const look = useCallback(() => {
    const next = resolveTokens(JSON.parse(key) as Appearance);
    setTokens((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
  }, [key]);
  useEffect(() => {
    if (body) look();
  }, [look, body, moment]);
  useEffect(() => {
    if (!body) return;
    // Follow the page when it flips light or dark (a class, an attribute or the system setting). Looked at twice, since
    // the page may fade from one to the other.
    let timers: ReturnType<typeof setTimeout>[] = [];
    const soon = () => {
      timers.forEach(clearTimeout);
      timers = [setTimeout(look, 30), setTimeout(look, 600)];
    };
    const observer = new MutationObserver(soon);
    for (const el of [document.documentElement, body]) observer.observe(el, { attributes: true });
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    media?.addEventListener?.("change", soon);
    // We can be here before the page's own style file is (an async script tag, kept by the browser): look again when one arrives.
    const arrived = (e: Event) => {
      if ((e.target as Element | null)?.tagName === "LINK") soon();
    };
    document.addEventListener("load", arrived, true);
    return () => {
      timers.forEach(clearTimeout);
      observer.disconnect();
      media?.removeEventListener?.("change", soon);
      document.removeEventListener("load", arrived, true);
    };
  }, [look, body]);
  return tokens;
}

function useMedia(query: string) {
  // Server and hydration render as false, then React re-renders with the real value.
  return useSyncExternalStore(
    (onChange) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", onChange);
      return () => m.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

// ---------------------------------------------------------------- panel: bottom sheet on phones, corner panel on desktop

function Panel({
  route,
  setRoute,
  onClose,
  position,
  hasLauncher,
  hidden,
}: {
  route: Route;
  setRoute: (r: Route) => void;
  onClose: () => void;
  position: string;
  hasLauncher: boolean;
  /** Tucked away while someone points at the page; the screen underneath keeps its state. */
  hidden: boolean;
}) {
  const { title } = useInternal();
  const panelRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const [closing, setClosing] = useState(false);
  const isSheet = useMedia("(max-width: 639px)");
  const reduceMotion = useMedia("(prefers-reduced-motion: reduce)");
  const hiddenRef = useRef(hidden);
  hiddenRef.current = hidden;
  const drag = useRef<{ startY: number; lastY: number; lastT: number; v: number; dy: number } | null>(null);

  const requestClose = useCallback(() => {
    if (reduceMotion) return onClose();
    setClosing(true);
    setTimeout(onClose, 200);
  }, [onClose, reduceMotion]);

  // A phone sheet stops the page scrolling behind it. While it's tucked away for "Show us", the page
  // has to scroll again, so people can go to what they want to show.
  useEffect(() => {
    if (!isSheet || hidden) return;
    const html = document.documentElement;
    const previous = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = previous;
    };
  }, [isSheet, hidden]);

  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (hiddenRef.current) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        requestClose();
      }
      if (e.key === "Tab" && panelRef.current) trapFocus(e, panelRef.current);
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [requestClose]);

  // Swipe down on the handle or header to dismiss, like a native sheet.
  const onPointerDown = (e: React.PointerEvent) => {
    if (!isSheet || e.button !== 0) return;
    const target = e.target as Element;
    if (!target.closest(".ya-grab-zone, .ya-head") || target.closest("button, input, textarea, a")) return;
    const panel = panelRef.current!;
    drag.current = { startY: e.clientY, lastY: e.clientY, lastT: performance.now(), v: 0, dy: 0 };
    panel.setPointerCapture(e.pointerId);
    panel.style.transition = "none";
    panel.style.animation = "none";
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const panel = panelRef.current!;
    const raw = e.clientY - d.startY;
    const dy = raw < 0 ? Math.max(-18, raw * 0.2) : raw;
    const now = performance.now();
    d.v = (e.clientY - d.lastY) / Math.max(1, now - d.lastT);
    d.lastY = e.clientY;
    d.lastT = now;
    d.dy = dy;
    panel.style.transform = `translateY(${dy}px)`;
    if (backdropRef.current) backdropRef.current.style.opacity = String(1 - Math.max(0, dy) / panel.offsetHeight);
  };
  const onPointerUp = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    const panel = panelRef.current!;
    const backdrop = backdropRef.current;
    const h = panel.offsetHeight;
    panel.style.transition = "transform .3s cubic-bezier(.2,.9,.3,1)";
    if (backdrop) backdrop.style.transition = "opacity .3s";
    if (d.dy > h * 0.25 || d.v > 0.5) {
      panel.style.transform = `translateY(${h}px)`;
      if (backdrop) backdrop.style.opacity = "0";
      setTimeout(onClose, 260);
    } else {
      panel.style.transform = "";
      if (backdrop) backdrop.style.opacity = "";
    }
  };

  return (
    <div
      className="ya-overlay"
      data-pos={position}
      data-launcher={hasLauncher || undefined}
      data-closing={closing || undefined}
      hidden={hidden}
    >
      <div className="ya-backdrop" ref={backdropRef} onClick={requestClose} aria-hidden="true" />
      <div
        className="ya-panel"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={panelRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div className="ya-grab-zone" aria-hidden="true">
          <div className="ya-grab" />
        </div>
        <Navigator route={route} setRoute={setRoute} onClose={requestClose} />
      </div>
    </div>
  );
}

function trapFocus(e: KeyboardEvent, root: HTMLElement) {
  const items = Array.from(
    root.querySelectorAll<HTMLElement>('button:not([disabled]), input, textarea, a[href], [tabindex]:not([tabindex="-1"])'),
  ).filter((el) => el.offsetParent !== null);
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (e.shiftKey && (document.activeElement === first || document.activeElement === root)) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

function Launcher({
  position,
  label,
  isOpen,
  badge,
  onClick,
}: {
  position: string;
  label?: string;
  isOpen: boolean;
  badge: boolean;
  onClick: () => void;
}) {
  const { title, say } = useInternal();
  return (
    <button
      type="button"
      className={label && !isOpen ? "ya-fab ya-fab-label" : "ya-fab"}
      data-pos={position}
      data-open={isOpen || undefined}
      onClick={onClick}
      aria-label={isOpen ? say("close") : label || title}
      aria-expanded={isOpen}
    >
      <span className="ya-fab-icon">{isOpen ? <IconClose /> : <IconIdea ink="var(--_accent)" />}</span>
      {label && !isOpen && <span>{label}</span>}
      {badge && !isOpen && <span className="ya-dot" aria-hidden="true" />}
    </button>
  );
}

function ShippedToast({
  client,
  notice,
  position,
  trigger,
  onOpen,
  onAnswer,
  onDismiss,
}: {
  client: Client;
  notice: Notice;
  position: string;
  trigger: string;
  onOpen: () => void;
  onAnswer: () => void;
  onDismiss: () => void;
}) {
  const say = useSay();
  const pictures = notice.replyAttachments?.length ?? 0;
  return (
    <div className="ya-toast" role="status" data-pos={position} data-trigger={trigger}>
      {notice.kind === "reply" ? (
        <>
          <div className="ya-toast-top">
            <p className="ya-toast-kicker">{say("replyAbout")}</p>
            <button type="button" className="ya-icon-btn" onClick={onDismiss} aria-label={say("dismiss")}>
              <IconClose />
            </button>
          </div>
          <p className="ya-toast-title">{notice.title}</p>
          {(notice.reply || pictures > 0) && <p className="ya-toast-note ya-toast-quote">{notice.reply || say.count("sentPictures", pictures)}</p>}
          {notice.reply && pictures > 0 && (
            <p className="ya-toast-pics">
              <IconImage />
              {say.count("pictures", pictures)}
            </p>
          )}
          <div className="ya-toast-actions">
            <button type="button" className="ya-btn ya-btn-sm" onClick={onOpen}>
              {say("reply")}
            </button>
            <button type="button" className="ya-btn ya-btn-sm ya-btn-ghost" onClick={onDismiss}>
              {say("later")}
            </button>
          </div>
        </>
      ) : notice.ask ? (
        <DidItWork client={client} notice={notice} onAnswer={onAnswer} onDone={onDismiss} />
      ) : (
        <ShippedBody notice={notice} onOpen={onOpen} onDismiss={onDismiss} />
      )}
    </div>
  );
}

function WhatsNewToast({
  news,
  position,
  trigger,
  onOpen,
  onDismiss,
}: {
  news: WhatsNew;
  position: string;
  trigger: string;
  onOpen: () => void;
  onDismiss: () => void;
}) {
  const say = useSay();
  const mine = news.items.some((i) => i.mine);
  return (
    <div className="ya-toast" role="status" data-pos={position} data-trigger={trigger}>
      <div className="ya-toast-top">
        <p className="ya-toast-kicker">{say("whatsNew")}</p>
        <button type="button" className="ya-icon-btn" onClick={onDismiss} aria-label={say("dismiss")}>
          <IconClose />
        </button>
      </div>
      <p className="ya-toast-title">{say.count("whatsNewCount", news.total)}</p>
      {mine && (
        <div className="ya-live">
          <IconCheck />
          {say("whatsNewYours")}
        </div>
      )}
      <div className="ya-toast-actions">
        <button type="button" className="ya-btn ya-btn-sm" onClick={onOpen}>
          {say("seeWhatsNew")}
        </button>
        <button type="button" className="ya-btn ya-btn-sm ya-btn-ghost" onClick={onDismiss}>
          {say("notNow")}
        </button>
      </div>
    </div>
  );
}

function ShippedBody({ notice, onOpen, onDismiss }: { notice: Notice; onOpen: () => void; onDismiss: () => void }) {
  const say = useSay();
  return (
    <>
      <div className="ya-toast-top">
        <p className="ya-toast-kicker">{say("youAskedFor")}</p>
        <button type="button" className="ya-icon-btn" onClick={onDismiss} aria-label={say("dismiss")}>
          <IconClose />
        </button>
      </div>
      <p className="ya-toast-title">{notice.title}</p>
      <div className="ya-live">
        <IconCheck />
        {say("live")}
      </div>
      {notice.shipNote && <p className="ya-toast-note">{notice.shipNote}</p>}
      <div className="ya-toast-actions">
        <button type="button" className="ya-btn ya-btn-sm" onClick={onOpen}>
          {say("seeIt")}
        </button>
        <button type="button" className="ya-btn ya-btn-sm ya-btn-ghost" onClick={onDismiss}>
          {say("nice")}
        </button>
      </div>
    </>
  );
}
