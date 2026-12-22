import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { YouAskedError, type Client, type FeatureRequest, type Notice, type Status } from "./client";
import { IconBack, IconChat, IconCheck, IconClose, IconUp } from "./icons";

/** http(s) links in a message; trailing punctuation stays text, so "see https://x.com." links only the URL. */
const URL_RE = /\bhttps?:\/\/[^\s<>"']*[^\s<>"'.,;:!?)\]}]/g;

/** Message text as written: line breaks kept (via the class) and links you can tap. Only http(s) URLs become links. */
export function Linked({ text, className = "ya-rich" }: { text: string; className?: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    const i = m.index ?? 0;
    if (i > last) parts.push(text.slice(last, i));
    parts.push(
      <a key={i} className="ya-url" href={m[0]} target="_blank" rel="noopener noreferrer nofollow">
        {m[0].replace(/^https?:\/\//, "")}
      </a>,
    );
    last = i + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <span className={className}>{parts}</span>;
}

export function useVote(client: Client, initial: FeatureRequest) {
  const [state, setState] = useState({ voted: initial.voted, votes: initial.votes });
  const busy = useRef(false);
  useEffect(() => setState({ voted: initial.voted, votes: initial.votes }), [initial.voted, initial.votes]);
  const toggle = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    const before = state;
    setState({ voted: !before.voted, votes: before.votes + (before.voted ? -1 : 1) });
    try {
      setState(await client.vote(initial.id));
    } catch {
      setState(before);
    } finally {
      busy.current = false;
    }
  }, [client, initial.id, state]);
  return { ...state, toggle };
}

export function VoteButton({ client, request, compact }: { client: Client; request: FeatureRequest; compact?: boolean }) {
  const { voted, votes, toggle } = useVote(client, request);
  return (
    <button
      type="button"
      className={compact ? "ya-vote ya-vote-sm" : "ya-vote"}
      aria-pressed={voted}
      aria-label={`${voted ? "Remove vote" : "Upvote"}: ${request.title}. ${votes} ${votes === 1 ? "vote" : "votes"}`}
      onClick={(e) => {
        e.stopPropagation();
        toggle();
      }}
    >
      <IconUp />
      {votes}
    </button>
  );
}

export function BigVote({
  client,
  request,
  onChange,
}: {
  client: Client;
  request: FeatureRequest;
  onChange?: (voted: boolean) => void;
}) {
  const { voted, votes, toggle } = useVote(client, request);
  useEffect(() => onChange?.(voted), [voted, onChange]);
  return (
    <button type="button" className="ya-bigvote" aria-pressed={voted} onClick={toggle}>
      <IconUp />
      {voted ? "Voted" : "Upvote"} · {votes}
    </button>
  );
}

export const STATUS_LABEL: Record<Status, string> = {
  open: "Open",
  planned: "Planned",
  in_progress: "In progress",
  shipped: "Shipped",
  declined: "Not planned",
  closed: "Closed",
  pending: "Awaiting approval",
};

export function StatusPill({ status }: { status: Status }) {
  return (
    <span className="ya-pill" data-s={status}>
      {status === "shipped" && <IconCheck />}
      {STATUS_LABEL[status]}
    </span>
  );
}

export function RequestRow({
  client,
  request,
  onOpen,
  compact,
}: {
  client: Client;
  request: FeatureRequest;
  onOpen: () => void;
  compact?: boolean;
}) {
  return (
    <li className={compact ? "ya-row ya-row-sm" : "ya-row"}>
      <VoteButton client={client} request={request} compact={compact} />
      <button type="button" className="ya-row-main" onClick={onOpen}>
        <span className="ya-row-title">{request.title}</span>
        {(request.status !== "open" || request.comments > 0 || request.mine) && (
          <span className="ya-meta">
            {request.status !== "open" && <StatusPill status={request.status} />}
            {request.comments > 0 && (
              <span>
                <IconChat />
                {request.comments}
              </span>
            )}
            {request.mine && <span>You asked</span>}
          </span>
        )}
      </button>
    </li>
  );
}

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="ya-list" aria-label="Loading" role="status">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="ya-skel" />
      ))}
    </div>
  );
}

export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setData(null);
    setError(null);
    load()
      .then((d) => alive && setData(d))
      .catch((e: unknown) => alive && setError(e instanceof YouAskedError ? e.code : "network"));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { data, error, setData };
}

export function errorText(code: string | null, detail?: string): string {
  if (detail) return detail;
  switch (code) {
    case "signature_required":
    case "bad_signature":
      return "We couldn't confirm who you are. Refresh the page and try again.";
    case "slow_down":
      return "That's a lot of requests in an hour. Try again a bit later.";
    case "looks_like_spam":
      return "That looks like spam, so we didn't post it. Reword it and try again.";
    case "title_too_short":
      return "Add a few more words so others know what you mean.";
    case "network":
      return "Couldn't reach the server. Check your connection and try again.";
    default:
      return "Something went wrong. Try again.";
  }
}

export function whatsNewHeading(total: number): string {
  return `${total} ${total === 1 ? "thing" : "things"} shipped since your last visit`;
}

export function ago(t: number): string {
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** The app's own icon, or nothing. A guessed letter tile looks generic, so it's never drawn. */
export function AppAvatar({ icon, size = 36 }: { icon?: string | null; size?: number }) {
  const [failed, setFailed] = useState(false);
  if (!icon || failed) return null;
  return (
    <img
      className="ya-avatar"
      src={icon}
      alt=""
      width={size}
      height={size}
      style={{ width: size, height: size }}
      onError={() => setFailed(true)}
    />
  );
}

export function Header({
  title,
  subtitle,
  leading,
  onBack,
  onClose,
  right,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  leading?: ReactNode;
  onBack?: () => void;
  onClose?: () => void;
  right?: ReactNode;
}) {
  return (
    <div className={onBack ? "ya-head ya-head-back" : "ya-head"}>
      {onBack && (
        <button type="button" className="ya-icon-btn" onClick={onBack} aria-label="Back">
          <IconBack />
        </button>
      )}
      {leading}
      <div className="ya-head-text">
        <h2 className="ya-h">{title}</h2>
        {subtitle && <p className="ya-sub">{subtitle}</p>}
      </div>
      {right}
      {onClose && (
        <button type="button" className="ya-icon-btn" onClick={onClose} aria-label="Close">
          <IconClose />
        </button>
      )}
    </div>
  );
}

/**
 * "Did it work?", for someone who reported a problem that's now fixed. One tap when it did. When it didn't, they can
 * say what happens now, and that goes back into their conversation with the team.
 */
export function DidItWork({ client, notice, onAnswer, onDone }: { client: Client; notice: Notice; onAnswer?: () => void; onDone: () => void }) {
  const [step, setStep] = useState<"ask" | "stuck" | "thanks" | "again">("ask");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const finished = step === "thanks" || step === "again";
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    if (!finished) return;
    const t = setTimeout(() => done.current(), 2600);
    return () => clearTimeout(t);
  }, [finished]);

  const answer = async (working: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await client.outcome(notice.requestId, working, note.trim() || undefined);
      setStep(working ? "thanks" : "again");
      onAnswer?.();
    } catch (e) {
      setError(errorText(e instanceof YouAskedError ? e.code : null));
      setBusy(false);
    }
  };

  if (finished) {
    return (
      <p className="ya-ask-done" role="status">
        <span className="ya-shipped-dot">
          <IconCheck />
        </span>
        {step === "thanks" ? "Great, thanks for telling us." : "Thanks. We'll look again and reply here."}
      </p>
    );
  }
  return (
    <div className="ya-ask">
      <div className="ya-toast-top">
        {step === "ask" ? <p className="ya-toast-kicker">We think this is fixed</p> : <p className="ya-toast-title">Sorry. What do you see now?</p>}
        <button type="button" className="ya-icon-btn" onClick={onDone} aria-label="Dismiss">
          <IconClose />
        </button>
      </div>
      {step === "ask" && <p className="ya-toast-title">Is it working now?</p>}
      <p className="ya-toast-note ya-toast-quote">You told us: “{notice.title}”</p>
      {step === "ask" && notice.shipNote && <p className="ya-toast-note">{notice.shipNote}</p>}
      {step === "stuck" && (
        <textarea
          className="ya-ask-note"
          rows={3}
          maxLength={1000}
          autoFocus
          placeholder="What happened? (optional)"
          aria-label="What do you see now?"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      )}
      {error && <p className="ya-ask-err" role="alert">{error}</p>}
      {step === "ask" ? (
        <div className="ya-ask-pair">
          <button type="button" className="ya-btn ya-btn-soft" disabled={busy} onClick={() => answer(true)}>
            Working now
          </button>
          <button type="button" className="ya-btn ya-btn-soft" disabled={busy} onClick={() => setStep("stuck")}>
            Still stuck
          </button>
        </div>
      ) : (
        <div className="ya-toast-actions ya-ask-send">
          <button type="button" className="ya-btn" disabled={busy} onClick={() => answer(false)}>
            Send
          </button>
          <button type="button" className="ya-btn ya-btn-soft" disabled={busy} onClick={() => setStep("ask")}>
            Back
          </button>
        </div>
      )}
    </div>
  );
}
