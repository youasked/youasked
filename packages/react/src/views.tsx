import { useEffect, useRef, useState } from "react";
import { YouAskedError, badgeUrl, type FeatureRequest, type Notice, type RequestComment } from "./client";
import { useInternal, useSay, type Route } from "./context";
import { IconCheck, IconChevron, IconClose, IconFrame, IconLock, IconPlus, IconSend, IconSpark } from "./icons";
import { MessageFrom } from "./message";
import { ReplyBar } from "./reply";
import { ConversationList, LockNote } from "./private";
import {
  AppAvatar,
  BigVote,
  Header,
  Linked,
  RequestRow,
  Skeleton,
  StatusPill,
  useLoad,
  DidItWork,
} from "./shared";

type NavProps = { route: Route; setRoute: (r: Route) => void; onClose?: () => void };

/** Renders the current screen. Shared by the overlay sheet and the embedded page. */
export function Navigator(props: NavProps) {
  const { keyless, opened } = useInternal();
  useEffect(opened, [opened]);
  return (
    <>
      <Screen {...props} />
      {/* Only ever seen by the developer, on their own computer, so it isn't one of the words an app can translate. */}
      {keyless && (
        <p className="ya-keyless">
          Sample requests. Run <code>npx youasked init</code> to connect.
        </p>
      )}
    </>
  );
}

function Screen({ route, setRoute, onClose }: NavProps) {
  const { config } = useInternal();
  switch (route.view) {
    case "home":
      return <Home key={`${route.draft ?? ""}${route.focus ? "f" : ""}${route.topic ?? ""}`} route={route} setRoute={setRoute} onClose={onClose} />;
    case "board":
      // Private mode has no shared board; the list of your own conversations takes its place.
      if (config?.private) return <Mine setRoute={setRoute} onClose={onClose} />;
      return <Board initialTab={route.tab} setRoute={setRoute} onClose={onClose} />;
    case "detail":
      return <Detail key={route.id} id={route.id} from={route.from} setRoute={setRoute} onClose={onClose} />;
    case "mine":
      return <Mine setRoute={setRoute} onClose={onClose} />;
  }
}

// ---------------------------------------------------------------- home: a chat-style start screen

type ThreadItem =
  | { kind: "out"; text: string; images?: string[] }
  | { kind: "typing" }
  | { kind: "posted"; request: FeatureRequest }
  | { kind: "reply"; notice: Notice }
  | { kind: "error"; text: string };

/** Long messages keep their first line or sentence as the title and the full text as details. */
function splitMessage(text: string): { title: string; body: string } {
  const t = text.trim();
  if (t.length <= 120 && !t.includes("\n")) return { title: t, body: "" };
  const first = t.split("\n")[0];
  const sentence = first.match(/^(.{12,120}?[.!?])\s/)?.[1];
  const title = (sentence ?? first).slice(0, 120).trim();
  return { title, body: t };
}

function ReplyBubble({ notice, appName, onOpen }: { notice: Notice; appName: string; onOpen: () => void }) {
  const say = useSay();
  return (
    <div className="ya-bubble ya-bubble-in">
      <span className="ya-bubble-kicker">{say("repliedAbout", { app: appName, title: notice.title })}</span>
      {notice.reply && <Linked text={notice.reply} />}
      <Pictures files={notice.replyAttachments} who={say("imageFrom", { app: appName })} />
      <button type="button" className="ya-bubble-link" onClick={onOpen}>
        {say("reply")}
      </button>
    </div>
  );
}

/** A screenshot waiting to go out with the message. */
type Shot = { blob: Blob; url: string };
const MAX_SHOTS = 3;

/** A short burst from the corner of a bubble when something they asked for has shipped. */
function Confetti() {
  const colors = ["var(--_accent)", "var(--_green)", "var(--_amber)", "#ff7eb3"];
  return (
    <span className="ya-confetti" aria-hidden="true">
      {Array.from({ length: 14 }, (_, i) => {
        const angle = (Math.PI * (0.15 + (i / 13) * 0.7)) % Math.PI;
        const dist = 38 + (i % 4) * 14;
        return (
          <i
            key={i}
            style={
              {
                "--x": `${Math.round(Math.cos(angle) * dist * (i % 2 ? -1 : 1))}px`,
                "--y": `${Math.round(-Math.sin(angle) * dist)}px`,
                "--r": `${(i * 67) % 360}deg`,
                background: colors[i % colors.length],
                animationDelay: `${(i % 5) * 40}ms`,
              } as React.CSSProperties
            }
          />
        );
      })}
    </span>
  );
}

/**
 * "Popular right now" on the start screen. With nothing open, what has shipped speaks for itself, so the empty part is
 * left out. `shipped` is null while it loads.
 */
function popularPart(open: unknown[] | null, shipped: unknown[] | null, shippedFailed: boolean): "loading" | "list" | "left out" | "empty" {
  if (open?.length) return "list";
  if (!open || (!shipped && !shippedFailed)) return "loading";
  return shipped?.length ? "left out" : "empty";
}

function Home({ route, setRoute, onClose }: NavProps & { route: Extract<Route, { view: "home" }> }) {
  const { client, config, appName, appIcon, greeting, persona, message, markSeen, whatsNew, dismissWhatsNew, pointAtIt, say } = useInternal();
  // Until the config says which mode the app is in, load nothing, so a private app never flashes a board.
  // If the widget's own config load failed (offline when the page opened), ask again from here.
  const probe = useLoad(() => (config ? Promise.resolve(null) : client.config()), [client, Boolean(config)]);
  const cfg = config ?? probe.data;
  // The whole app in private mode, or this one sheet opened as a private message (open({ private: true })).
  const isPrivate = Boolean(cfg?.private || route.private);
  const ready = cfg != null;
  // Private mode shows your own conversations; otherwise what everyone is asking for.
  const top = useLoad(() => (ready && !isPrivate ? client.list("top", "active") : Promise.resolve([])), [client, ready, isPrivate]);
  const shipped = useLoad(() => (ready && !isPrivate ? client.list("new", "shipped") : Promise.resolve([])), [client, ready, isPrivate]);
  const popular = popularPart(top.data, shipped.data, shipped.error !== null);
  const [tick, setTick] = useState(0);
  const convos = useLoad(() => (ready && isPrivate ? client.mine() : Promise.resolve([])), [client, ready, isPrivate, tick]);
  const [text, setText] = useState(route.draft ?? "");
  const [thread, setThread] = useState<ThreadItem[]>([]);
  const [similar, setSimilar] = useState<FeatureRequest[]>([]);
  // In private mode a reply shows as an unread conversation and counts as seen once it's opened,
  // so only "it's live" notices are shown (and cleared) here.
  const [notices] = useState<Notice[]>(() => (config?.unseen ?? []).filter((n) => !(config?.private && n.kind === "reply")));
  // What shipped since the last visit is shown once: read it now, then tell the server it's been seen.
  const [news] = useState(() => whatsNew);
  const [shots, setShots] = useState<Shot[]>([]);
  const [shotError, setShotError] = useState<string | null>(null);
  const [credit, setCredit] = useState(false);
  const urls = useRef<string[]>([]);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const sending = thread.some((t) => t.kind === "typing");

  useEffect(() => {
    // A question stays until it's answered.
    const told = notices.filter((n) => !n.ask);
    if (told.length) markSeen(told.map((n) => n.id));
  }, [notices, markSeen]);

  useEffect(() => {
    if (news) dismissWhatsNew();
  }, [news, dismissWhatsNew]);

  // The team answering while this screen is open (the demo does this a few seconds after you post).
  const arrived = config?.unseen.filter((n) => n.kind === "reply" && !notices.some((o) => o.id === n.id)) ?? [];
  const arrivedKey = arrived.map((n) => n.id).join(",");
  const firstArrived = useRef(arrivedKey);
  useEffect(() => {
    if (!arrived.length) return;
    if (isPrivate) {
      // Refresh the list so the conversation shows its new reply as unread.
      if (arrivedKey !== firstArrived.current) setTick((t) => t + 1);
      return;
    }
    setThread((th) => [...th, ...arrived.map((notice) => ({ kind: "reply" as const, notice }))]);
    markSeen(arrived.map((n) => n.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrivedKey]);

  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  useEffect(() => {
    if (!route.focus) return;
    const t = setTimeout(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }, 60);
    return () => clearTimeout(t);
  }, [route.focus]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    // Only grow for multi-line text; an empty box keeps its CSS height (fonts may still be loading).
    el.style.height = "";
    if (text.includes("\n") || el.scrollHeight > el.clientHeight + 2) el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [text]);

  useEffect(() => {
    if (thread.length) bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: "smooth" });
  }, [thread]);

  useEffect(() => {
    const q = text.trim();
    // Not before we know who can read it: with "Only you" nothing is looked up.
    if (q.length < 4 || !ready || isPrivate) {
      setSimilar([]);
      return;
    }
    let alive = true;
    const t = setTimeout(() => {
      client
        .similar(q)
        .then((r) => alive && setSimilar(r.slice(0, 3)))
        .catch(() => {});
    }, 350);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [client, text, ready, isPrivate]);

  const point = async () => {
    setShotError(null);
    try {
      const blob = await pointAtIt();
      if (blob) {
        const url = URL.createObjectURL(blob);
        urls.current.push(url);
        setShots((s) => [...s, { blob, url }]);
      }
    } catch {
      setShotError(say("captureFailed"));
    }
    inputRef.current?.focus({ preventScroll: true });
  };

  const send = async () => {
    const message = text.trim();
    if (message.length < 3 || sending) return;
    const attached = shots;
    const credited = credit && Boolean(config?.canCredit) && !isPrivate;
    setText("");
    setSimilar([]);
    setShots([]);
    setShotError(null);
    setCredit(false);
    setThread((th) => [...th, { kind: "out", text: message, images: attached.map((s) => s.url) }, { kind: "typing" }]);
    const { title, body } = splitMessage(message);
    try {
      const attachments = await Promise.all(attached.map((s) => client.upload(s.blob).then((a) => a.id)));
      // A page opened from a file has the whole folder path as its address, and that's nobody's business.
      const path = location.protocol === "file:" ? location.pathname.replace(/^.*\//, "/") : location.pathname;
      const context = { path, topic: route.topic };
      const [request] = await Promise.all([
        client.create({ title, body, attachments, context, credit: credited, ...(isPrivate ? { private: true } : {}) }),
        new Promise((r) => setTimeout(r, 650)),
      ]);
      setThread((th) => [...th.filter((t) => t.kind !== "typing"), { kind: "posted", request }]);
    } catch (err) {
      setThread((th) => [
        ...th.filter((t) => t.kind !== "typing" && !(t.kind === "out" && t.text === message)),
        { kind: "error", text: say.error(err instanceof YouAskedError ? err.code : "network", err instanceof YouAskedError ? err.detail : undefined) },
      ]);
      setText(message);
      setShots(attached);
      setCredit(credited);
    }
  };

  const chatting = thread.length > 0;
  const openRequest = (id: string) => setRoute({ view: "detail", id, from: "home" });
  const asking = route.topic && route.placeholder ? route.topic : null;
  const placeholder = route.placeholder ?? say(isPrivate ? "placeholderPrivate" : "placeholder");
  const yours = news?.items.find((i) => i.mine);
  // Shipped notices for things already listed in the "what's new" bubble would just say it twice.
  const listed = new Set(news?.items.map((i) => i.id));
  const shownNotices = notices.filter((n) => !(n.kind === "shipped" && !n.ask && listed.has(n.requestId)));

  return (
    <>
      <Header
        leading={<AppAvatar icon={appIcon} />}
        title={appName}
        subtitle={say(isPrivate ? "subtitlePrivate" : "subtitle")}
        onClose={onClose}
      />
      <div className="ya-body ya-chat" ref={bodyRef}>
        {/* A real person's welcome when the developer set one up; opened from the corner message, the chat starts with it. */}
        {persona && !asking && <MessageFrom persona={persona} appName={appName} appIcon={appIcon} />}
        {route.via === "message" && !asking && <div className="ya-bubble ya-bubble-in">{message}</div>}
        {!(route.via === "message" && !asking && !persona?.intro && !greeting) && (
          <div className="ya-bubble ya-bubble-in">
            {asking
              ? say("greetingTopic", { topic: asking })
              : (greeting ??
                persona?.intro ??
                say(isPrivate ? (persona ? "greetingPrivatePerson" : "greetingPrivate") : "greeting", { app: appName }))}
          </div>
        )}
        {news && (
          <div className={yours ? "ya-bubble ya-bubble-in ya-bubble-win ya-bubble-news" : "ya-bubble ya-bubble-in ya-bubble-news"}>
            {yours && <Confetti />}
            <span className="ya-bubble-kicker">{say.count("whatsNewCount", news.total)}</span>
            <ul className="ya-news">
              {news.items.map((i) => (
                <li key={i.id}>
                  <button type="button" onClick={() => openRequest(i.id)}>
                    <span className="ya-shipped-dot">
                      <IconCheck />
                    </span>
                    <span className="ya-news-text">
                      <span className="ya-news-title">{i.title}</span>
                      {i.mine && <span className="ya-news-you">{say("newsYou")}</span>}
                    </span>
                    <IconChevron />
                  </button>
                </li>
              ))}
            </ul>
            {yours && <span>{say("newsThanks")}</span>}
            {news.total > news.items.length && (
              <button type="button" className="ya-bubble-link" onClick={() => setRoute({ view: "board", tab: "shipped" })}>
                {say("seeAllCount", { n: news.total })}
              </button>
            )}
          </div>
        )}
        {shownNotices.map((n) =>
          n.kind === "reply" ? (
            <ReplyBubble key={n.id} notice={n} appName={appName} onOpen={() => openRequest(n.requestId)} />
          ) : n.ask ? (
            <div key={n.id} className="ya-bubble ya-bubble-in">
              <DidItWork client={client} notice={n} onDone={() => markSeen([n.id])} />
            </div>
          ) : (
            <div key={n.id} className="ya-bubble ya-bubble-in ya-bubble-win">
              <span className="ya-live">
                <IconCheck />
                {say("live")}
              </span>
              <span>
                {say.rich("liveNotice", { title: <b>{n.title}</b> })} {n.shipNote ? <Linked text={n.shipNote} /> : say("thanksForAsking")}
              </span>
              <button type="button" className="ya-bubble-link" onClick={() => openRequest(n.requestId)}>
                {say("seeIt")}
              </button>
            </div>
          ),
        )}

        {!chatting && !ready && (probe.error ? <p className="ya-note">{say.error(probe.error)}</p> : <Skeleton rows={2} />)}

        {!chatting && ready && isPrivate && (
          <>
            {convos.data && convos.data.length > 0 && (
              <Section
                title={say("conversations")}
                action={convos.data.length > 4 ? say("seeAll") : undefined}
                onAction={() => setRoute({ view: "mine" })}
              >
                <ConversationList requests={convos.data.slice(0, 4)} appName={appName} onOpen={(id) => openRequest(id)} />
              </Section>
            )}
            {convos.error && <p className="ya-note">{say.error(convos.error)}</p>}
            <LockNote appName={appName}>
              {convos.data && convos.data.length > 0 ? undefined : say("privateNote", { app: appName })}
            </LockNote>
          </>
        )}

        {!chatting && ready && !isPrivate && (
          <>
            {(top.error || popular !== "left out") && (
              <Section title={say("popular")} action={say("seeAll")} onAction={() => setRoute({ view: "board" })}>
                {top.error ? (
                  <p className="ya-note">{say.error(top.error)}</p>
                ) : popular === "loading" ? (
                  <Skeleton rows={2} />
                ) : popular === "list" ? (
                  <ul className="ya-list">
                    {top.data?.slice(0, 3).map((r) => (
                      <RequestRow key={r.id} client={client} request={r} compact onOpen={() => openRequest(r.id)} />
                    ))}
                  </ul>
                ) : (
                  <p className="ya-note">{say(shipped.error ? "emptyOpen" : "emptyPopular")}</p>
                )}
              </Section>
            )}
            {shipped.data && shipped.data.length > 0 && (
              <Section title={say("recentlyShipped")} action={say("all")} onAction={() => setRoute({ view: "board", tab: "shipped" })}>
                <ul className="ya-shipped">
                  {shipped.data.slice(0, 3).map((r) => (
                    <li key={r.id}>
                      <button type="button" onClick={() => openRequest(r.id)}>
                        <span className="ya-shipped-dot">
                          <IconCheck />
                        </span>
                        <span className="ya-shipped-title">{r.title}</span>
                        <span className="ya-shipped-when">{r.shippedAt ? say.ago(r.shippedAt) : ""}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </Section>
            )}
          </>
        )}

        {thread.map((t, i) =>
          t.kind === "out" ? (
            <div key={i} className="ya-bubble ya-bubble-out">
              {t.text}
              {t.images?.map((src) => (
                <img key={src} className="ya-bubble-img" src={src} alt={say("yourScreenshot")} />
              ))}
            </div>
          ) : t.kind === "typing" ? (
            <div key={i} className="ya-bubble ya-bubble-in ya-typing" aria-label={say("posting")}>
              <span />
              <span />
              <span />
            </div>
          ) : t.kind === "reply" ? (
            <ReplyBubble key={i} notice={t.notice} appName={appName} onOpen={() => openRequest(t.notice.requestId)} />
          ) : t.kind === "posted" ? (
            <div key={i} className="ya-bubble ya-bubble-in">
              {isPrivate ? (
                <span>{say("postedPrivate", { app: appName })}</span>
              ) : (
                <span>{say.rich("posted", { title: <b>{t.request.title}</b> })}</span>
              )}
              <button type="button" className="ya-bubble-link" onClick={() => openRequest(t.request.id)}>
                {say(isPrivate ? "openConversation" : "viewRequest")}
              </button>
            </div>
          ) : (
            <div key={i} className="ya-bubble ya-bubble-in ya-bubble-error" role="alert">
              {t.text}
            </div>
          ),
        )}
        {chatting && !sending && !isPrivate && (
          <button type="button" className="ya-chip" onClick={() => setRoute({ view: "board" })}>
            {say("seeOthers")}
          </button>
        )}
      </div>

      <div className="ya-composer-wrap">
        {similar.length > 0 && (
          <div className="ya-tray" aria-live="polite">
            <p className="ya-tray-h">{say("similar")}</p>
            <ul className="ya-list">
              {similar.map((r) => (
                <RequestRow key={r.id} client={client} request={r} compact onOpen={() => openRequest(r.id)} />
              ))}
            </ul>
          </div>
        )}
        {shots.length > 0 && (
          <ul className="ya-shots" aria-label={say("screenshots")}>
            {shots.map((s, i) => (
              <li key={s.url} className="ya-shot">
                <img src={s.url} alt="" />
                <span>{shots.length > 1 ? say("screenshotN", { n: i + 1 }) : say("screenshot")}</span>
                <button
                  type="button"
                  className="ya-shot-x"
                  aria-label={shots.length > 1 ? say("removeScreenshotN", { n: i + 1 }) : say("removeScreenshot")}
                  onClick={() => setShots((all) => all.filter((x) => x !== s))}
                >
                  <IconClose />
                </button>
              </li>
            ))}
          </ul>
        )}
        <form
          className="ya-composer"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <textarea
            ref={inputRef}
            className="ya-composer-input"
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={placeholder}
            aria-label={asking ? placeholder : say(isPrivate ? "askLabelPrivate" : "askLabel")}
            maxLength={2000}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
          />
          <button type="submit" className="ya-send" disabled={text.trim().length < 3 || sending} aria-label={say("send")}>
            <IconSend />
          </button>
        </form>
        <div className="ya-tools">
          <button
            type="button"
            className="ya-tool"
            onClick={point}
            onPointerEnter={() => void import("./capture")}
            onFocus={() => void import("./capture")}
            disabled={sending || shots.length >= MAX_SHOTS}
          >
            <IconFrame />
            {say("showUs")}
          </button>
          {config?.canCredit && !isPrivate && text.trim().length > 0 && (
            <button type="button" className="ya-switch-row" role="switch" aria-checked={credit} onClick={() => setCredit((c) => !c)}>
              {say("creditMe")}
              <span className="ya-switch" aria-hidden="true" />
            </button>
          )}
        </div>
        {shotError && (
          <p className="ya-note" role="alert">
            {shotError}
          </p>
        )}
        {config?.watermark && (
          <p className="ya-mark">
            <a href={badgeUrl(config.app?.name)} target="_blank" rel="noopener">
              {say("madeWith")}
            </a>
          </p>
        )}
      </div>
    </>
  );
}

function Section({
  title,
  action,
  onAction,
  children,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="ya-section">
      <div className="ya-section-head">
        <h3>{title}</h3>
        {action && (
          <button type="button" className="ya-link" onClick={onAction}>
            {action}
            <IconChevron />
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

// ---------------------------------------------------------------- full board

const TABS = [
  { key: "top", label: "tabTop", sort: "top", status: "active" },
  { key: "new", label: "tabNew", sort: "new", status: "active" },
  { key: "shipped", label: "tabShipped", sort: "new", status: "shipped" },
] as const;

function Board({
  initialTab,
  setRoute,
  onClose,
}: {
  initialTab?: "top" | "new" | "shipped";
  setRoute: (r: Route) => void;
  onClose?: () => void;
}) {
  const { client, title, say } = useInternal();
  const [tab, setTab] = useState<(typeof TABS)[number]>(TABS.find((t) => t.key === initialTab) ?? TABS[0]);
  // With nothing open, whether anything has shipped decides what an empty tab says. Undefined when we can't tell.
  const [everShipped, setEverShipped] = useState<boolean | undefined>();
  const { data, error } = useLoad(async () => {
    const rows = await client.list(tab.sort, tab.status);
    if (!rows.length && tab.key !== "shipped") setEverShipped(await client.list("new", "shipped").then((s) => s.length > 0, () => undefined));
    return rows;
  }, [client, tab.key]);

  return (
    <>
      <Header
        title={title}
        onBack={() => setRoute({ view: "home" })}
        onClose={onClose}
        right={
          <button type="button" className="ya-link" onClick={() => setRoute({ view: "mine" })}>
            {say("yours")}
          </button>
        }
      />
      <div className="ya-tabs" role="tablist" aria-label={say("sortBy")}>
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" className="ya-tab" aria-selected={tab.key === t.key} onClick={() => setTab(t)}>
            {say(t.label)}
          </button>
        ))}
      </div>
      <div className="ya-body">
        {error ? (
          <p className="ya-empty">{say.error(error)}</p>
        ) : !data ? (
          <Skeleton />
        ) : data.length === 0 ? (
          <div className="ya-empty">
            <b>{say(tab.key === "shipped" ? "emptyShipped" : everShipped === false ? "emptyBoard" : "emptyOpen")}</b>
            {say(tab.key === "shipped" ? "emptyShippedText" : everShipped ? "emptyOpenText" : "emptyBoardText")}
          </div>
        ) : (
          <ul className="ya-list">
            {data.map((r) => (
              <RequestRow key={r.id} client={client} request={r} onOpen={() => setRoute({ view: "detail", id: r.id, from: "board" })} />
            ))}
          </ul>
        )}
      </div>
      <div className="ya-foot">
        <button type="button" className="ya-btn" onClick={() => setRoute({ view: "home", focus: true })}>
          <IconPlus />
          {say("request")}
        </button>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- one request

function Detail({ id, from, setRoute, onClose }: { id: string; from?: "home" | "board" | "mine"; setRoute: (r: Route) => void; onClose?: () => void }) {
  const { client, config, markSeen, appName, appIcon, say } = useInternal();
  const { data, error, setData } = useLoad(() => client.get(id), [client, id]);

  // Opening a request someone was told about counts as seeing it. A question waits for its answer.
  const unseenHere = config?.unseen.filter((n) => n.requestId === id && !n.ask).map((n) => n.id).join(",") ?? "";
  const loaded = useRef(false);
  loaded.current = Boolean(data);
  useEffect(() => {
    if (!unseenHere) return;
    markSeen(unseenHere.split(","));
    // A reply that lands while you're reading shows up in the thread.
    if (loaded.current) {
      client
        .get(id)
        .then((d) => setData(d))
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unseenHere, markSeen]);
  const [voted, setVoted] = useState<boolean | null>(null);
  const [early, setEarly] = useState(false);
  useEffect(() => setEarly(Boolean(data?.earlyAccess)), [data?.earlyAccess]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const remove = async () => {
    if (!data?.request || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await client.remove(data.request.id);
      setRoute({ view: config?.private ? "home" : "mine" });
    } catch (err) {
      setDeleteError(say.error(err instanceof YouAskedError ? err.code : "network", err instanceof YouAskedError ? err.detail : undefined));
      setDeleting(false);
    }
  };

  const toggleEarly = async () => {
    if (!data?.request) return;
    const before = early;
    setEarly(!before);
    try {
      setEarly((await client.earlyAccess(data.request.id)).earlyAccess);
    } catch {
      setEarly(before);
    }
  };

  useEffect(() => {
    if (data?.redirect) setRoute({ view: "detail", id: data.redirect });
  }, [data?.redirect, setRoute]);

  const request = data?.request;
  const comments = data?.comments ?? [];
  // A private conversation reads like a chat: your words on the right, the team's on the left.
  const isPrivate = Boolean(request?.private || config?.private);
  const bodyRef = useRef<HTMLDivElement>(null);
  useStayAtEnd(bodyRef, isPrivate && request ? `${request.id}:${comments[comments.length - 1]?.id ?? ""}` : null);

  const uploadImage = (image: Blob) => client.upload(image).then((u) => u.id);
  const send = async (text: string, attachments: string[]) => {
    if (!request) return;
    const c = await client.comment(request.id, text, attachments);
    setData({ ...data, comments: [...comments, c], request: { ...request, comments: request.comments + 1 } });
  };

  if (isPrivate && request) {
    const opening = request.body && request.body !== request.title ? request.body : request.title;
    return (
      <>
        <Header title={request.title} onBack={() => setRoute({ view: from ?? "home" })} onClose={onClose} />
        <div className="ya-body ya-private" ref={bodyRef}>
          <div className="ya-detail-meta ya-private-meta">
            {request.status !== "open" && <StatusPill status={request.status} />}
            <span className="ya-pill ya-pill-lock">
              <IconLock size={12} />
              {say("private")}
            </span>
          </div>
          <div className="ya-thread">
            <div className="ya-msg ya-msg-out">
              <div className="ya-bubble ya-bubble-out">
                {opening}
                {data?.attachments?.map((a) => (
                  <a key={a.id} href={a.url} target="_blank" rel="noopener noreferrer" className="ya-bubble-imglink">
                    <img className="ya-bubble-img" src={a.url} alt={say("yourScreenshot")} loading="lazy" referrerPolicy="no-referrer" />
                  </a>
                ))}
              </div>
              <span className="ya-msg-meta">
                <time dateTime={new Date(request.createdAt).toISOString()}>{say.ago(request.createdAt)}</time>
              </span>
            </div>
            {comments.map((c) => (
              <Message key={c.id} comment={c} appName={appName} appIcon={appIcon} />
            ))}
          </div>
          {request.status === "shipped" && (
            <div className="ya-callout" data-tone="success">
              <IconCheck />
              <span>
                <b>{say("live")}.</b>
                {request.shipNote ? <> <Linked text={request.shipNote} /></> : ` ${say("thanksForAsking")}`}
              </span>
            </div>
          )}
          {comments.length === 0 && request.status !== "shipped" && (
            <LockNote appName={appName}>{say("privateNoteReply", { app: appName })}</LockNote>
          )}
          {data?.canDelete &&
            (confirmDelete ? (
              <p className="ya-note ya-delete-row">
                {say("deleteMessageConfirm")}
                <button type="button" className="ya-link ya-link-danger" onClick={remove} disabled={deleting}>
                  {say(deleting ? "deleting" : "delete")}
                </button>
                <button type="button" className="ya-link" onClick={() => setConfirmDelete(false)} disabled={deleting}>
                  {say("keepIt")}
                </button>
              </p>
            ) : (
              <p className="ya-note ya-delete-row">
                <button type="button" className="ya-link ya-link-quiet" onClick={() => setConfirmDelete(true)}>
                  {say("deleteMessage")}
                </button>
              </p>
            ))}
          {deleteError && (
            <p className="ya-note" role="alert">
              {deleteError}
            </p>
          )}
        </div>
        <ReplyBar placeholder={say("replyPlaceholder")} label={say("reply")} upload={uploadImage} onSend={send} />
      </>
    );
  }

  return (
    <>
      <Header title="" onBack={() => setRoute({ view: from ?? "board" })} onClose={onClose} />
      <div className="ya-body">
        {error ? (
          <p className="ya-empty">{error === "not_found" ? say("removed") : say.error(error)}</p>
        ) : !request ? (
          <Skeleton />
        ) : (
          <>
            <div className="ya-detail-meta">
              {request.status !== "open" && <StatusPill status={request.status} />}
              <span className="ya-ref">YA-{request.number}</span>
            </div>
            <h3 className="ya-detail-title">{request.title}</h3>
            {request.body && request.body !== request.title && <p className="ya-text"><Linked text={request.body} /></p>}
            {data?.attachments && data.attachments.length > 0 && (
              <div className="ya-attachments">
                {data.attachments.map((a) => (
                  <a key={a.id} href={a.url} target="_blank" rel="noopener noreferrer">
                    <img src={a.url} alt={say("screenshotOfRequest")} loading="lazy" referrerPolicy="no-referrer" />
                  </a>
                ))}
              </div>
            )}
            <BigVote client={client} request={request} onChange={setVoted} />
            {(request.status === "planned" || request.status === "in_progress") && (voted ?? request.voted) && (
              <button type="button" className="ya-early" role="switch" aria-checked={early} onClick={toggleEarly}>
                <span className="ya-card-icon" aria-hidden="true">
                  <IconSpark />
                </span>
                <span className="ya-menurow-text">
                  <span className="ya-menurow-label">{say("tryEarly")}</span>
                  <span className="ya-menurow-sub">{say(early ? "tryEarlyOn" : "tryEarlyOff")}</span>
                </span>
                <span className="ya-switch" aria-hidden="true" />
              </button>
            )}
            {request.source && (
              <p className="ya-note">
                {request.sourceUrl && /^https:\/\//i.test(request.sourceUrl) ? (
                  <a href={request.sourceUrl} target="_blank" rel="noopener noreferrer">
                    {say(request.source === "reddit" ? "alsoReddit" : "alsoAppStore")}
                  </a>
                ) : (
                  say(request.source === "reddit" ? "alsoReddit" : "alsoAppStore")
                )}
              </p>
            )}
            {request.mine && request.status !== "shipped" && (
              <p className="ya-note">{say("youAskedNote")}</p>
            )}
            {data?.canDelete &&
              (confirmDelete ? (
                <p className="ya-note ya-delete-row">
                  {say("deleteRequestConfirm")}
                  <button type="button" className="ya-link ya-link-danger" onClick={remove} disabled={deleting}>
                    {say(deleting ? "deleting" : "delete")}
                  </button>
                  <button type="button" className="ya-link" onClick={() => setConfirmDelete(false)} disabled={deleting}>
                    {say("keepIt")}
                  </button>
                </p>
              ) : (
                <p className="ya-note ya-delete-row">
                  <button type="button" className="ya-link ya-link-quiet" onClick={() => setConfirmDelete(true)}>
                    {say("deleteRequest")}
                  </button>
                </p>
              ))}
            {deleteError && (
              <p className="ya-note" role="alert">
                {deleteError}
              </p>
            )}
            {request.status === "shipped" && (
              <div className="ya-callout" data-tone="success">
                <IconCheck />
                <span>
                  <b>{say("live")}.</b>
                  {request.shipNote ? <> <Linked text={request.shipNote} /></> : ` ${say("thanksForAsking")}`}
                  {request.creditName && <span className="ya-credit">{say("creditThanks", { name: request.creditName })}</span>}
                </span>
              </div>
            )}
            <p className="ya-section-h">{say("conversation")}</p>
            {comments.length === 0 ? (
              <p className="ya-text ya-text-muted">{say("noMessages")}</p>
            ) : (
              <div className="ya-thread">
                {comments.map((c) => (
                  <Message key={c.id} comment={c} appName={appName} appIcon={appIcon} />
                ))}
              </div>
            )}
          </>
        )}
      </div>
      {request && (
        <ReplyBar placeholder={say("message")} label={say("message")} upload={uploadImage} onSend={send} />
      )}
    </>
  );
}

/**
 * Keeps a chat at its newest message: when it opens, when a message arrives, and while pictures load or the phone's
 * keyboard changes the height. Scrolling up lets go, so nobody is pulled away from what they're reading.
 */
function useStayAtEnd(ref: React.RefObject<HTMLDivElement | null>, key: string | null) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !key) return;
    let holding = true;
    const toEnd = () => {
      if (holding) el.scrollTop = el.scrollHeight;
    };
    const letGo = (e: Event) => {
      if (!(e instanceof WheelEvent) || e.deltaY < 0) holding = false;
    };
    toEnd();
    // An image's load event doesn't bubble, but it can be caught on the way down.
    el.addEventListener("load", toEnd, true);
    const moves = ["wheel", "touchmove", "keydown", "mousedown"];
    for (const m of moves) el.addEventListener(m, letGo, { passive: true });
    const size = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(toEnd);
    size?.observe(el);
    return () => {
      el.removeEventListener("load", toEnd, true);
      for (const m of moves) el.removeEventListener(m, letGo);
      size?.disconnect();
    };
  }, [ref, key]);
}

/** Team replies read as messages from the app, yours sit on the right like any chat. */
function Message({ comment, appName, appIcon }: { comment: RequestComment; appName: string; appIcon: string | null }) {
  const say = useSay();
  const when = <time dateTime={new Date(comment.createdAt).toISOString()}>{say.ago(comment.createdAt)}</time>;
  if (comment.mine) {
    return (
      <div className="ya-msg ya-msg-out">
        <div className="ya-bubble ya-bubble-out">
          {comment.body && <Linked text={comment.body} />}
          <Pictures files={comment.attachments} who={say("yourImage")} />
        </div>
        <span className="ya-msg-meta">{when}</span>
      </div>
    );
  }
  return (
    <div className="ya-msg">
      {comment.team && appIcon ? <AppAvatar icon={appIcon} size={26} /> : null}
      <div className="ya-msg-body">
        <span className="ya-msg-meta">
          <b>{comment.team ? appName : comment.author || say("someone")}</b>
          {comment.team && <span className="ya-team">{say("team")}</span>}
          {when}
        </span>
        <div className="ya-bubble ya-bubble-in">
          {comment.body && <Linked text={comment.body} />}
          <Pictures files={comment.attachments} who={say("imageFrom", { app: comment.team ? appName : comment.author || say("someone") })} />
        </div>
      </div>
    </div>
  );
}

/** Images in a message: small thumbnails that open the full picture in a new tab. */
export function Pictures({ files, who }: { files?: { id: string; url: string }[]; who: string }) {
  const say = useSay();
  if (!files?.length) return null;
  return (
    <div className="ya-pics" data-n={Math.min(files.length, 4)}>
      {files.map((f, i) => (
        <a key={f.id} href={f.url} target="_blank" rel="noopener noreferrer" className="ya-pic" aria-label={say("openFull", { image: who, n: i + 1 })}>
          <img src={f.url} alt={`${who} ${i + 1}`} loading="lazy" referrerPolicy="no-referrer" />
        </a>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- yours

function Mine({ setRoute, onClose }: { setRoute: (r: Route) => void; onClose?: () => void }) {
  const { client, config, appName, say } = useInternal();
  const { data, error } = useLoad(() => client.mine(), [client]);
  const isPrivate = Boolean(config?.private);
  return (
    <>
      <Header
        title={say(isPrivate ? "conversations" : "yourRequests")}
        onBack={() => setRoute({ view: isPrivate ? "home" : "board" })}
        onClose={onClose}
      />
      <div className="ya-body">
        {error ? (
          <p className="ya-empty">{say.error(error)}</p>
        ) : !data ? (
          <Skeleton />
        ) : data.length === 0 ? (
          <div className="ya-empty">
            <b>{say("emptyYours")}</b>
            {say(isPrivate ? "emptyPrivate" : "emptyYoursText", { app: appName })}
          </div>
        ) : isPrivate ? (
          <>
            <ConversationList requests={data} appName={appName} onOpen={(id) => setRoute({ view: "detail", id, from: "mine" })} />
            <LockNote appName={appName} />
          </>
        ) : (
          <ul className="ya-list">
            {data.map((r) => (
              <RequestRow key={r.id} client={client} request={r} onOpen={() => setRoute({ view: "detail", id: r.id, from: "mine" })} />
            ))}
          </ul>
        )}
      </div>
      <div className="ya-foot">
        <button type="button" className="ya-btn" onClick={() => setRoute({ view: "home", focus: true })}>
          <IconPlus />
          {say(isPrivate ? "newMessage" : "request")}
        </button>
      </div>
    </>
  );
}
