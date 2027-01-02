import { useState, type CSSProperties } from "react";
import { useInternal, type Route } from "./context";
import { IconCheck, IconChevron, IconIdea, IconSend } from "./icons";
import { ConversationList } from "./private";
import { AppAvatar, RequestRow, Skeleton, useLoad } from "./shared";
import { Navigator } from "./views";

// Inline entry points. Each renders inside your layout (not a portal) and opens the same sheet.
// They render nothing where the app isn't on.

type Common = { className?: string; style?: CSSProperties };

function useScope(className?: string, style?: CSSProperties) {
  const { scope } = useInternal();
  return {
    className: `${scope.className} ya-inline${className ? ` ${className}` : ""}`,
    style: { ...scope.style, ...style },
    "data-ya-mode": scope["data-ya-mode"],
  };
}

/** A chat-style input bar. Tapping it opens the composer. Good at the top of a home screen or under an empty state. */
export function AskBar({ placeholder, className, style }: Common & { placeholder?: string }) {
  const { open, appIcon, unseenCount, config, say, off } = useInternal();
  const scope = useScope(className, style);
  if (off) return null;
  placeholder ??= say(config?.private ? "placeholderPrivate" : "placeholder");
  return (
    <div {...scope}>
      <button type="button" className="ya-askbar" onClick={() => open({ view: "new" })}>
        {appIcon ? (
          <AppAvatar icon={appIcon} size={30} />
        ) : (
          <span className="ya-askbar-glyph" aria-hidden="true">
            <IconIdea />
          </span>
        )}
        <span className="ya-askbar-text">{placeholder}</span>
        {unseenCount > 0 && <span className="ya-badge">{unseenCount}</span>}
        <span className="ya-askbar-send" aria-hidden="true">
          <IconSend />
        </span>
      </button>
    </div>
  );
}

/** A card with the top requests and vote buttons, for a dashboard or home tab. */
export function FeatureCard({
  heading,
  description,
  limit = 3,
  className,
  style,
}: Common & { heading?: string; description?: string; limit?: number }) {
  const { client, open, config, failed, markSeen, appName, say, off } = useInternal();
  const scope = useScope(className, style);
  // In private mode the card is about your own conversations, never anyone else's requests.
  const isPrivate = Boolean(config?.private);
  const { data, error } = useLoad(
    () => (!config ? new Promise<never>(() => {}) : isPrivate ? client.mine() : client.list("top", "active")),
    [client, Boolean(config), isPrivate],
  );
  if (off) return null;
  heading ??= say(isPrivate ? "cardTitlePrivate" : "cardTitle", { app: appName });
  description ??= say(isPrivate ? "cardTextPrivate" : "cardText");
  const notice = config?.unseen.find((n) => n.kind === "shipped" && !n.ask);
  return (
    <div {...scope}>
      <section className="ya-card">
        <div className="ya-card-head">
          <span className="ya-card-icon" aria-hidden="true">
            <IconIdea />
          </span>
          <div>
            <h3 className="ya-card-title">{heading}</h3>
            <p className="ya-card-sub">{description}</p>
          </div>
        </div>
        {notice && (
          <button
            type="button"
            className="ya-card-win"
            onClick={() => {
              markSeen([notice.id]);
              open({ requestId: notice.requestId });
            }}
          >
            <span className="ya-shipped-dot">
              <IconCheck />
            </span>
            <span>{say.rich("liveCard", { title: <b>{notice.title}</b> })}</span>
            <IconChevron />
          </button>
        )}
        {!data ? (
          // Nothing to wait for once a load has failed: the card keeps its words and its button.
          !error && (config || !failed) && <Skeleton rows={2} />
        ) : isPrivate ? (
          data.length > 0 && <ConversationList requests={data.slice(0, limit)} appName={appName} onOpen={(id) => open({ requestId: id })} />
        ) : data.length > 0 ? (
          <ul className="ya-list">
            {data.slice(0, limit).map((r) => (
              <RequestRow key={r.id} client={client} request={r} compact onOpen={() => open({ requestId: r.id })} />
            ))}
          </ul>
        ) : null}
        <div className="ya-card-actions">
          <button type="button" className="ya-btn ya-btn-sm" onClick={() => open({ view: "new" })}>
            {say(isPrivate ? "sendMessage" : "suggest")}
          </button>
          {data && data.length > limit && (
            <button type="button" className="ya-btn ya-btn-sm ya-btn-ghost" onClick={() => open({ view: "board" })}>
              {say("seeAllCount", { n: data.length })}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

/**
 * A button for your own toolbar or menu.
 * - "pill": tinted pill with an icon and label
 * - "icon": round icon button, e.g. in a header
 * - "row": a settings-style row with a chevron
 */
export function RequestButton({
  variant = "pill",
  label,
  sublabel,
  className,
  style,
}: Common & { variant?: "pill" | "icon" | "row"; label?: string; sublabel?: string }) {
  const { open, unseenCount, config, say, off } = useInternal();
  label ??= say(config?.private ? "askLabelPrivate" : "request");
  sublabel ??= say(config?.private ? "rowTextPrivate" : "rowText");
  const scope = useScope(className, style);
  if (off) return null;
  const badge = unseenCount > 0 && (variant === "icon" ? <span className="ya-dot" aria-hidden="true" /> : <span className="ya-badge">{unseenCount}</span>);
  if (variant === "icon") {
    return (
      <span {...scope}>
        <button type="button" className="ya-iconbtn" onClick={() => open()} aria-label={label}>
          <IconIdea />
          {badge}
        </button>
      </span>
    );
  }
  if (variant === "row") {
    return (
      <div {...scope}>
        <button type="button" className="ya-menurow" onClick={() => open()}>
          <span className="ya-card-icon" aria-hidden="true">
            <IconIdea />
          </span>
          <span className="ya-menurow-text">
            <span className="ya-menurow-label">{label}</span>
            {sublabel && <span className="ya-menurow-sub">{sublabel}</span>}
          </span>
          {badge}
          <IconChevron />
        </button>
      </div>
    );
  }
  return (
    <span {...scope}>
      <button type="button" className="ya-pillbtn" onClick={() => open()}>
        <IconIdea />
        {label}
        {badge}
      </button>
    </span>
  );
}

/**
 * A quiet line next to a feature: "Want more from charts?". Opens the composer already about that
 * topic, and the request is saved with it so you can see which feature people are asking about.
 */
export function AskAbout({
  topic,
  prompt,
  className,
  style,
}: Common & { topic: string; prompt?: string }) {
  const { open, say, off } = useInternal();
  const scope = useScope(className, style);
  if (off) return null;
  return (
    <span {...scope}>
      <button type="button" className="ya-askabout" onClick={() => open({ view: "new", topic })}>
        <IconIdea />
        {prompt ?? say("wantMore", { topic })}
      </button>
    </span>
  );
}

/**
 * For an empty search: "Can't find “export”? Ask for it". Opens the composer with the search as the
 * draft, tagged as a search so you can tell what people looked for and didn't find.
 */
export function AskForIt({ query, className, style }: Common & { query: string }) {
  const { open, say, off } = useInternal();
  const scope = useScope(className, style);
  if (off) return null;
  const q = query.trim();
  const shown = q.length > 40 ? `${q.slice(0, 39).trimEnd()}…` : q;
  return (
    <span {...scope}>
      <button type="button" className="ya-askforit" onClick={() => open({ view: "new", draft: q, topic: "search" })}>
        <span>{shown ? say("cantFind", { query: shown }) : say("cantFindIt")}</span>
        <b>
          {say("askForIt")}
          <IconChevron />
        </b>
      </button>
    </span>
  );
}

/** The whole experience inline, for a /feedback page or a tab. */
export function FeatureBoard({
  start = "home",
  height = "min(720px, 80vh)",
  className,
  style,
}: Common & { start?: "home" | "board"; height?: number | string }) {
  const [route, setRoute] = useState<Route>(start === "board" ? { view: "board" } : { view: "home" });
  const scope = useScope(className, style);
  if (useInternal().off) return null;
  return (
    <div {...scope}>
      <div className="ya-embed" style={{ height }}>
        <Navigator route={route} setRoute={setRoute} />
      </div>
    </div>
  );
}
