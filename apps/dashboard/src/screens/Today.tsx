// Today: only what wants a decision. Your coding agent reads each new message and leaves a reply here;
// nothing reaches a user until someone taps Send. List and detail side by side on a desktop, cards on a phone.
import { useEffect, useRef, useState } from "react";
import { appApi, type Req, type WorkspaceApp } from "../api";
import { Link } from "../router";
import { appUrl, useSession } from "../session";
import { Button, CopyButton, Dialog, ErrorState, Icon, Skeleton, timeAgo, useFail, useInterval, useLoad, useMedia, useToast } from "../ui";
import { BuildDialog } from "./Detail";

export type TodayCard = {
  id: string; ref: string; number: number; title: string; status: Req["status"]; private: boolean; from: string | null;
  message: string; at: number; screen: string | null; using: string | null; people: number;
};
type Draft = { id: string; agent: string; kind: "bug" | "question" | "idea" | "other"; cause: string | null; files: string[]; reply: string | null; at: number };
type Drafted = TodayCard & { draft: Draft };
type LiveCheck = TodayCard & { sha: string; note: string | null };
export type TodayData = {
  agent: { name: string | null; seenAt: number | null; online: boolean };
  replies: Drafted[]; live: LiveCheck[]; decide: Drafted[]; working: TodayCard[]; waiting: TodayCard[]; waitingCount: number; repliesThisWeek: number; workingThisWeek: number;
};

const WATCH = "npx youasked watch";
const first = (c: TodayCard) => c.from?.split(/\s+/)[0] ?? "Someone";
const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;
const HUES = ["#27607f", "#a4542f", "#3a6b57", "#5a4a9c", "#8a3358"];
const Face = ({ c, big }: { c: TodayCard; big?: boolean }) => (
  <span className="face" data-big={big || undefined} aria-hidden="true" style={{ background: HUES[[...(c.from ?? c.id)].reduce((n, ch, i) => (i ? n : ch.charCodeAt(0)), 0) % HUES.length] }}>
    {c.from ? c.from[0]!.toUpperCase() : <Icon name="chat" size={big ? 18 : 15} />}
  </span>
);

export function Today({ app }: { app: WorkspaceApp }) {
  const { bump } = useSession();
  const t = useLoad(() => appApi<TodayData>(app.id, "/today"), [app.id]);
  const wide = useMedia("(min-width: 1080px)");
  const [picked, setPicked] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [telling, setTelling] = useState<LiveCheck | null>(null);

  // Drafts arrive while the page is open. Not while one is on its way out, or it would jump back in.
  useInterval(() => {
    if (document.visibilityState === "visible" && !leaving) t.reload();
  }, 12_000);

  /** Lets the card close before it goes, so the next one doesn't jump under your finger. */
  const settle = (id: string) => {
    setLeaving(id);
    setTimeout(() => {
      t.set((d) => ({ ...d, replies: d.replies.filter((x) => x.id !== id), decide: d.decide.filter((x) => x.id !== id), live: d.live.filter((x) => x.id !== id) }));
      setLeaving(null);
      setPicked(null);
      bump();
      t.reload();
    }, 300);
  };

  const d = t.data;
  if (!d) return <div className="page today"><h1>Today</h1>{t.error != null ? <ErrorState error={t.error} retry={t.retry} /> : <Skeleton rows={3} />}</div>;

  const drafted = [...d.replies, ...d.decide];
  const open = drafted.find((x) => x.id === picked) ?? drafted[0] ?? null;
  const nothing = drafted.length + d.live.length + d.waitingCount + d.working.length === 0;

  const list = (items: Drafted[], title: string) =>
    items.length > 0 && (
      <section className="td-group">
        <h2>{title}</h2>
        {wide ? (
          <ul className="td-list">
            {items.map((c) => (
              <li key={c.id} data-leaving={leaving === c.id || undefined}>
                <button className="td-row" aria-current={open?.id === c.id || undefined} onClick={() => setPicked(c.id)}>
                  <Face c={c} />
                  <span className="grow"><b>{first(c)}</b><span className="td-one">{c.message}</span></span>
                  <time>{timeAgo(c.at)}</time>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          items.map((c) => (
            <div key={c.id} className="td-fold" data-leaving={leaving === c.id || undefined}>
              <article className="td-card"><Detail app={app} c={c} onDone={() => settle(c.id)} reload={t.reload} /></article>
            </div>
          ))
        )}
      </section>
    );

  return (
    <div className="page today" data-split={(wide && drafted.length > 0) || undefined}>
      <div className="td-main">
        <h1>Today</h1>
        <AgentLine d={d} />
        {list(d.replies, d.replies.length === 1 ? "1 reply to check" : `${d.replies.length} replies to check`)}
        {d.live.length > 0 && (
          <section className="td-group">
            <h2>Is this live?</h2>
            <ul className="td-list">
              {d.live.map((c) => (
                <li key={c.id} data-leaving={leaving === c.id || undefined}>
                  <LiveRow app={app} c={c} onYes={() => setTelling(c)} onNo={() => settle(c.id)} />
                </li>
              ))}
            </ul>
          </section>
        )}
        {list(d.decide, d.decide.length === 1 ? "1 idea" : `${d.decide.length} ideas`)}
        {d.waiting.length > 0 && (
          <section className="td-group">
            <h2>{d.agent.name ? "Waiting for you" : "People waiting for a reply"}</h2>
            <ul className="td-list">
              {d.waiting.map((c) => (
                <li key={c.id}>
                  <Link to={appUrl(app.id, `/r/${c.id}`)} className="td-row">
                    <Face c={c} />
                    <span className="grow"><b>{first(c)}</b><span className="td-one">{c.message}</span></span>
                    <time>{timeAgo(c.at)}</time>
                  </Link>
                </li>
              ))}
            </ul>
            {d.waitingCount > d.waiting.length && <Link to={appUrl(app.id)} className="td-more">See all {d.waitingCount}</Link>}
          </section>
        )}
        {nothing && (
          <div className="td-calm">
            <span className="td-tick"><Icon name="check" size={26} /></span>
            <h2>You're all caught up</h2>
            <p>{d.repliesThisWeek ? `You sent ${d.repliesThisWeek === 1 ? "1 reply" : `${d.repliesThisWeek} replies`} this week.` : "When someone writes in, it shows up here."}{d.workingThisWeek > 0 && ` ${people(d.workingThisWeek)} said your fix is working.`}</p>
          </div>
        )}
      </div>
      {wide && open && (
        <div className="td-pane" key={open.id} data-leaving={leaving === open.id || undefined}>
          <Detail app={app} c={open} onDone={() => settle(open.id)} reload={t.reload} />
        </div>
      )}
      {telling && <TellDialog app={app} c={telling} onClose={() => setTelling(null)} onDone={() => { setTelling(null); settle(telling.id); }} />}
    </div>
  );
}

/** Whether the agent is running, and the one command that starts it. */
export function AgentLine({ d }: { d: TodayData }) {
  const { agent, working } = d;
  if (agent.online) {
    return (
      <p className="td-agent" data-on>
        <i /> {working.length ? `${agent.name} is reading ${working.length === 1 ? `a message from ${first(working[0]!)}` : `${working.length} messages`}…` : `${agent.name} is watching for new messages`}
      </p>
    );
  }
  return (
    <div className="td-start">
      <b>{agent.name ? `${agent.name} isn't running` : "Let your coding agent write the first reply"}</b>
      <p>{agent.name ? "New messages wait here until you start it again, in your app's folder:" : "It reads the message, looks through your code and drafts an answer. You check it and hit send. Run this in your app's folder:"}</p>
      <div className="td-cmd"><code>{WATCH}</code><CopyButton text={WATCH} /></div>
      {!agent.name && <small>Uses the Claude Code you already have. It can read your code but can't change it.</small>}
    </div>
  );
}

function Detail({ app, c, onDone, reload }: { app: WorkspaceApp; c: Drafted; onDone: () => void; reload: () => unknown }) {
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState<"send" | "skip" | null>(null);
  const [fixing, setFixing] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const toast = useToast();
  const fail = useFail();
  const name = first(c);
  const { draft } = c;

  // The box grows with the words, so a long reply never scrolls inside itself.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [text]);

  const act = async (what: "send" | "skip") => {
    setBusy(what);
    try {
      if (what === "send") {
        await appApi(app.id, `/drafts/${draft.id}/send`, { method: "POST", body: text === null ? {} : { body: text } });
        toast(c.from ? `Sent to ${name}` : "Sent");
      } else {
        await appApi(app.id, `/drafts/${draft.id}/dismiss`, { method: "POST" });
        toast("Left for later. You'll find it in Requests.");
      }
      onDone();
    } catch (e) {
      fail(e);
      setBusy(null);
      reload();
    }
  };
  const close = async () => {
    setBusy("skip");
    try {
      await appApi(app.id, `/requests/${c.id}`, { method: "PATCH", body: { status: "closed" } });
      toast("Closed");
      onDone();
    } catch (e) {
      fail(e);
      setBusy(null);
    }
  };

  const facts = [timeAgo(c.at), c.screen && `on ${c.screen}`, c.using].filter((x): x is string => Boolean(x));
  return (
    <>
      <header className="td-who">
        <Face c={c} big />
        <span className="grow"><b>{name}</b><small>{facts.map((f) => <span key={f}>{f}</span>)}</small></span>
        <Link to={appUrl(app.id, `/r/${c.id}`)} className="td-ref">{c.ref}</Link>
      </header>
      <p className="td-say" data-long={c.message.length > 160 || undefined}>{c.message}</p>
      {draft.cause && (
        <div className="td-cause">
          <p><b>{draft.kind === "bug" ? "Likely cause" : "What your agent found"}</b>{draft.cause}</p>
          {draft.kind === "bug" && <Button size="sm" onClick={() => setFixing(true)}>Start the fix</Button>}
        </div>
      )}
      {draft.reply ? (
        <>
          <label className="td-label" htmlFor={`reply-${c.id}`}>{c.private ? `Reply for you to check. Only ${c.from ? name : "this person"} will see it.` : "Reply for you to check. Everyone who asked will see it."}</label>
          {text === null ? (
            <p className="td-draft" id={`reply-${c.id}`}>{draft.reply}</p>
          ) : (
            <textarea ref={box} id={`reply-${c.id}`} className="input td-edit" autoFocus maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
          )}
          <div className="td-btns">
            <Button kind="primary" busy={busy === "send"} disabled={busy !== null || (text !== null && !text.trim())} onClick={() => act("send")}>Send reply</Button>
            {text === null ? <Button disabled={busy !== null} onClick={() => setText(draft.reply ?? "")}>Edit</Button> : <Button disabled={busy !== null} onClick={() => setText(null)}>Undo edits</Button>}
            {text === null && <Button kind="quiet" busy={busy === "skip"} disabled={busy !== null} onClick={() => act("skip")}>Not now</Button>}
          </div>
        </>
      ) : (
        <div className="td-btns">
          <Button kind="primary" busy={busy === "skip"} disabled={busy !== null} onClick={close}>Close it</Button>
          <Link to={appUrl(app.id, `/r/${c.id}`)} className="btn btn-default">Reply yourself</Link>
        </div>
      )}
      {fixing && <BuildDialog app={app} r={{ id: c.id, number: c.number, title: c.title, private: c.private, status: c.status, votes: c.people } as Req} onClose={() => setFixing(false)} />}
    </>
  );
}

function LiveRow({ app, c, onYes, onNo }: { app: WorkspaceApp; c: LiveCheck; onYes: () => void; onNo: () => void }) {
  const [busy, setBusy] = useState(false);
  const fail = useFail();
  const no = async () => {
    setBusy(true);
    try {
      await appApi(app.id, `/live/${c.id}`, { method: "POST", body: { live: false } });
      onNo();
    } catch (e) {
      fail(e);
      setBusy(false);
    }
  };
  return (
    <div className="td-live">
      <span className="grow">
        <Link to={appUrl(app.id, `/r/${c.id}`)} className="td-title">{c.title}</Link>
        <small>{people(c.people)} asked. Commit {c.sha} mentions it.</small>
      </span>
      <span className="td-pair">
        <Button size="sm" kind="quiet" busy={busy} onClick={no}>Not yet</Button>
        <Button size="sm" disabled={busy} onClick={onYes}>Yes, tell {c.people === 1 ? "them" : `all ${c.people}`}</Button>
      </span>
    </div>
  );
}

/** The words people get. They start from the commit, so they're always shown before anything is sent. */
function TellDialog({ app, c, onClose, onDone }: { app: WorkspaceApp; c: LiveCheck; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState(c.note ?? "");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const fail = useFail();
  const tell = async () => {
    setBusy(true);
    try {
      const out = await appApi<{ notified: number }>(app.id, `/live/${c.id}`, { method: "POST", body: { live: true, note } });
      toast(`${people(out.notified)} told it's live`);
      onDone();
    } catch (e) {
      fail(e);
      setBusy(false);
    }
  };
  return (
    <Dialog title={`Tell ${people(c.people)} it's live`} onClose={onClose}>
      <p className="muted">They'll see "{c.title}" marked as shipped, with this note. It goes out once and can't be taken back.</p>
      <textarea className="input" rows={3} autoFocus maxLength={500} aria-label="What they'll read" placeholder="What changed, in their words. For example: it's in Settings, under Appearance." value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="dialog-actions">
        <Button kind="quiet" onClick={onClose}>Cancel</Button>
        <Button kind="primary" busy={busy} onClick={tell}>Tell {people(c.people)}</Button>
      </div>
    </Dialog>
  );
}
