// Today: only what wants a decision. Your coding agent reads each new message and leaves a reply here;
// nothing reaches a user until someone taps Send. List and detail side by side on a desktop, cards on a phone.
import { useEffect, useRef, useState } from "react";
import { appApi, explain, type Opened, type Req, type Setup, type WorkspaceApp } from "../api";
import { lastVisit, startOfYesterday, whoCame } from "../quiet";
import { Link } from "../router";
import { appUrl, useSession } from "../session";
import { Button, CopyButton, Dialog, ErrorState, Icon, Skeleton, timeAgo, useFail, useInterval, useLoad, useMedia, useToast } from "../ui";
import { KindChoice, type Kind } from "../components";
import { BuildDialog, DeleteDialog } from "./Detail";

export type TodayCard = {
  id: string; ref: string; number: number; title: string; status: Req["status"]; private: boolean; from: string | null;
  message: string; at: number; screen: string | null; using: string | null; people: number; stuck?: boolean; fixAt?: number | null;
};
type Draft = { id: string; agent: string; kind: "bug" | "question" | "idea" | "other"; cause: string | null; files: string[]; reply: string | null; at: number };
type Drafted = TodayCard & { draft: Draft };
type LiveCheck = TodayCard & { sha: string; note: string | null; kind?: Kind | null; asks?: boolean };
export type TodayData = {
  /** Left out by servers that don't know yet; the page then acts as if everything is set up. */
  setup?: Setup;
  agent: { name: string | null; seenAt: number | null; online: boolean };
  replies: Drafted[]; live: LiveCheck[]; decide: Drafted[]; working: TodayCard[]; waiting: TodayCard[]; waitingCount: number; pendingCount: number; repliesThisWeek: number; workingThisWeek: number;
};

const WATCH = { claude: "npx youasked watch", codex: "npx youasked watch --agent codex" };
const KIND: Record<Draft["kind"], string> = { bug: "Bug", question: "Question", idea: "Idea", other: "Other" };

/**
 * A reply is on its way for a few seconds before it really goes, so a slip can be taken back. It goes at once if the
 * page is left. Kept outside the screen, so moving to another page doesn't lose it.
 */
const HOLD_MS = 7000;
const held = new Map<string, () => void>();
/** Drafts that went out or were put away, so a list loaded a moment before can't show them again. */
const finished = new Set<string>();
/** Words someone changed, kept through an undo or a send that failed. */
const edits = new Map<string, string>();
const flushAll = () => [...held.values()].forEach((go) => go());
addEventListener("pagehide", flushAll);
document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && flushAll());

function hold(id: string, go: () => Promise<unknown>, after: (error?: unknown) => void) {
  const run = () => {
    clearTimeout(timer);
    if (!held.delete(id)) return;
    go().then(() => after(), after);
  };
  const timer = setTimeout(run, HOLD_MS);
  held.set(id, run);
  return () => {
    clearTimeout(timer);
    return held.delete(id);
  };
}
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
  const toast = useToast();
  const fail = useFail();

  // Drafts arrive while the page is open. Not while one is on its way out, or it would jump back in.
  useInterval(() => {
    if (document.visibilityState === "visible" && !leaving) t.reload();
  }, 12_000);

  /** Puts the card away now and does the thing in a few seconds, unless it's undone. */
  const later = (c: Drafted, [doing, done, back]: [string, string, string], path: string, body?: object, method = "POST") => {
    const undo = hold(c.id, () => appApi(app.id, path, { method, body, keepalive: true }), (error) => {
      if (error) toast(explain(error), "error", undefined, c.id);
      else {
        toast(done, "ok", undefined, c.id);
        edits.delete(c.draft.id);
        finished.add(c.draft.id);
        t.set((d) => ({ ...d, replies: d.replies.filter((x) => x.id !== c.id), decide: d.decide.filter((x) => x.id !== c.id) }));
      }
      bump();
      t.reload();
    });
    setLeaving(c.id);
    setTimeout(() => { setLeaving(null); setPicked(null); }, 300);
    toast(doing, "ok", { label: "Undo", ms: HOLD_MS, run: () => { if (undo()) { setPicked(c.id); t.reload(); toast(back, "ok", undefined, c.id); } } }, c.id);
  };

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

  const here = <T extends TodayCard>(xs: T[]) => xs.filter((x) => !held.has(x.id) || leaving === x.id);
  const drafted = here([...d.replies, ...d.decide]).filter((x) => !finished.has(x.draft.id));
  const firstEver = here(d.waiting).find((x) => x.number === 1 && !x.stuck);
  const waiting = here(d.waiting).filter((x) => x !== firstEver);
  const open = drafted.find((x) => x.id === picked) ?? drafted[0] ?? null;
  const fresh = d.setup && !d.setup.asked ? d.setup : null;
  const nothing = !fresh && drafted.length + d.live.length + d.waitingCount + d.pendingCount + d.working.length === 0;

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
                  <span className="grow"><span className="td-top"><b>{first(c)}</b><Tag c={c} /><time>{timeAgo(c.at)}</time></span><span className="td-one">{c.message}</span></span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          items.map((c) => (
            <div key={c.id} className="td-fold" data-leaving={leaving === c.id || undefined}>
              <article className="td-card"><Detail app={app} c={c} later={later} /></article>
            </div>
          ))
        )}
      </section>
    );

  return (
    <div className="page today" data-split={(wide && drafted.length > 0) || undefined}>
      <div className="td-main">
        <h1>Today</h1>
        {fresh ? <Fresh app={app} setup={fresh} /> : null}
        {d.agent.name && <AgentLine d={d} />}
        {firstEver && <FirstRequest app={app} c={firstEver} onGone={() => { bump(); t.reload(); }} />}
        {list(drafted, drafted.length === 1 ? "1 message to check" : `${drafted.length} messages to check`)}
        {d.live.length > 0 && (
          <section className="td-group">
            <h2>{d.live.length === 1 ? "1 change to confirm" : `${d.live.length} changes to confirm`}</h2>
            <ul className="td-list">
              {d.live.map((c) => (
                <li key={c.id} data-leaving={leaving === c.id || undefined}>
                  <LiveRow app={app} c={c} onYes={() => setTelling(c)} onNo={() => settle(c.id)} />
                </li>
              ))}
            </ul>
          </section>
        )}
        {waiting.length > 0 && (
          <section className="td-group">
            <h2>{firstEver ? "Also waiting for a reply" : d.waitingCount === 1 ? "1 person waiting for a reply" : `${d.waitingCount} people waiting for a reply`}</h2>
            <ul className="td-list">
              {waiting.map((c) => (
                <li key={c.id}>
                  <Link to={appUrl(app.id, `/r/${c.id}`)} className="td-row">
                    <Face c={c} />
                    <span className="grow"><span className="td-top"><b>{first(c)}</b>{c.stuck && <em className="td-tag" data-warn>Still stuck</em>}<time>{timeAgo(c.at)}</time></span><span className="td-one">{c.message}</span></span>
                    <span className="td-go">Reply</span>
                  </Link>
                </li>
              ))}
            </ul>
            {d.waitingCount > d.waiting.length && <Link to={appUrl(app.id)} className="td-more">See all {d.waitingCount}</Link>}
          </section>
        )}
        {d.pendingCount > 0 && (
          <Link to={appUrl(app.id)} className="td-pending"><span>{d.pendingCount === 1 ? "1 request" : `${d.pendingCount} requests`} to approve for your public board</span><Icon name="right" size={16} /></Link>
        )}
        {nothing && (
          <div className="td-calm">
            <span className="td-tick"><Icon name="check" size={26} /></span>
            <h2>You're all caught up</h2>
            <p>{d.repliesThisWeek ? `You sent ${d.repliesThisWeek === 1 ? "1 reply" : `${d.repliesThisWeek} replies`} this week.` : "When someone writes in, it shows up here."}</p>
            {d.workingThisWeek > 0 && <p>{people(d.workingThisWeek)} said your fix is working.</p>}
            <Visitors app={app} />
          </div>
        )}
        {!d.agent.name && !fresh && <AgentLine d={d} />}
      </div>
      {wide && open && (
        <div className="td-pane" key={open.id} data-leaving={leaving === open.id || undefined}>
          <Detail app={app} c={open} later={later} />
        </div>
      )}
      {telling && <TellDialog app={app} c={telling} onClose={() => setTelling(null)} onDone={() => { setTelling(null); settle(telling.id); }} />}
    </div>
  );
}

const useOpened = (app: WorkspaceApp, on: boolean) => {
  const o = useLoad(() => (on ? appApi<Opened>(app.id, `/opened?since=${startOfYesterday()}`) : Promise.resolve(null)), [app.id, on]);
  // A page left open overnight is about yesterday by the morning.
  useInterval(() => document.visibilityState === "visible" && o.reload(), on ? 10 * 60_000 : null);
  return o;
};

/** All caught up: one line that says people still come by. */
function Visitors({ app }: { app: WorkspaceApp }) {
  const { data } = useOpened(app, true);
  return data?.people ? <p>{whoCame(app.name, data)}.</p> : null;
}

/** It's in the app and out in the world, and nobody has written yet. */
function Quiet({ app, setup, o }: { app: WorkspaceApp; setup: Setup; o: Opened }) {
  const invite = o.people > 0 && !o.message;
  return (
    <section className="td-start td-fresh" data-on>
      <span className="td-tick"><Icon name="users" size={28} /></span>
      <b>{whoCame(app.name, o)}</b>
      {o.people ? (
        <p>Nobody has written yet.{invite ? " A short message from you in the corner of the app can invite them to." : ""}</p>
      ) : (
        <p>So there was nobody to write to you. {lastVisit(o)}YouAsked is working, and this page tells you when people come.</p>
      )}
      {invite ? (
        <Link to={appUrl(app.id, "/message")} className="btn btn-primary">Write your message</Link>
      ) : (
        !setup.alerts && <Link to={appUrl(app.id, "/integrations")} className="btn btn-default">Get alerts in Telegram, Slack or Discord</Link>
      )}
      {o.people > 0 && <small>If you opened it yourself, you're in that number too.</small>}
      {o.mail && !setup.alerts && <small>The first message also goes to the owner's email.</small>}
    </section>
  );
}

/** Before anything has arrived: the one thing to do next, then the one thing worth setting up while you wait. */
function Fresh({ app, setup }: { app: WorkspaceApp; setup: Setup }) {
  const opened = useOpened(app, setup.seen && app.live);
  if (!setup.seen && setup.cli) {
    return (
      <section className="td-start td-fresh">
        <b>Now open {app.name} once</b>
        <p>{app.live ? "YouAsked is on. " : ""}This page notices by itself when it loads in your app.</p>
        <p className="td-wait"><span className="pulse" /> Waiting for {app.name}</p>
        <small>Can't see YouAsked in your app? <Link to={appUrl(app.id, "/install")}>Check the install steps</Link></small>
      </section>
    );
  }
  if (!setup.seen) {
    return (
      <section className="td-start td-fresh">
        <b>Add YouAsked to {app.name}</b>
        <p>Your coding agent can do it, or you run one command. What people ask for then shows up here.</p>
        <Link to={appUrl(app.id, "/install")} className="btn btn-primary">Show me how</Link>
        <small>Already added it? Open {app.name} once and this page will notice.</small>
      </section>
    );
  }
  if (opened.loading && !opened.data) return <Skeleton rows={2} />;
  if (opened.data && opened.data.liveSince !== null) return <Quiet app={app} setup={setup} o={opened.data} />;
  return (
    <section className="td-start td-fresh" data-on>
      <span className="td-tick"><Icon name="check" size={28} /></span>
      <b>YouAsked is working in {app.name}</b>
      <p>Try it: write something in your app and watch it land here. {app.live ? "So far it has only been opened on your own computer. Once this version is online, you'll see here how many people open it." : "For now it works on your own computer."}</p>
      {!setup.alerts && <Link to={appUrl(app.id, "/integrations")} className="btn btn-default">Get alerts in Telegram, Slack or Discord</Link>}
    </section>
  );
}

/** The very first thing anyone asked for gets the top of the page. It's often their own test, so that's one tap to remove. */
function FirstRequest({ app, c, onGone }: { app: WorkspaceApp; c: TodayCard; onGone: () => void }) {
  const [removing, setRemoving] = useState(false);
  return (
    <section className="td-start td-fresh td-first">
      <h2>Your first request is here</h2>
      <p className="td-say">{c.message}</p>
      <small>{first(c)}, {timeAgo(c.at)}</small>
      <Link to={appUrl(app.id, `/r/${c.id}`)} className="btn btn-primary">Reply</Link>
      <button type="button" className="linkish" onClick={() => setRemoving(true)}>This was my test, remove it</button>
      {removing && <DeleteDialog app={app} r={{ id: c.id, number: c.number, title: c.title } as Req} onClose={() => setRemoving(false)} onDone={() => { setRemoving(false); onGone(); }} />}
    </section>
  );
}

/** What kind of message it is. "Still stuck" comes first: they've already waited for one fix. */
const Tag = ({ c }: { c: Drafted }) => (c.stuck ? <em className="td-tag" data-warn>Still stuck</em> : c.draft.kind === "other" ? null : <em className="td-tag">{KIND[c.draft.kind]}</em>);

/** Whether the agent is running, and the one command that starts it. */
/** under: the card above it has already said what this does. */
export function AgentLine({ d, under }: { d: TodayData; under?: boolean }) {
  const { agent, working } = d;
  const [codex, setCodex] = useState(agent.name === "Codex");
  const phone = useMedia("(max-width: 860px)");
  if (agent.online) {
    return (
      <p className="td-agent" data-on>
        <i /> {working.length ? `${agent.name} is reading ${working.length === 1 ? `a message from ${first(working[0]!)}` : `${working.length} messages`}…` : `${agent.name} is watching for messages`}
      </p>
    );
  }
  const command = codex ? WATCH.codex : WATCH.claude;
  const where = phone ? "On your computer, run this in your app's folder:" : "Run this in your app's folder:";
  return (
    <div className="td-start">
      {(agent.name || !under) && <b>{agent.name ? <><i />{agent.name} stopped {agent.seenAt ? timeAgo(agent.seenAt) : ""}</> : d.waitingCount ? "Or let your coding agent draft it" : "Let your coding agent write the first reply"}</b>}
      <p>{agent.name ? "Messages still arrive, but new ones won't get a draft. " : under ? "" : "It reads the message, looks through your code and drafts an answer. You check it and hit send. "}{where}</p>
      <div className="td-cmd"><code>{command}</code><CopyButton text={command} /></div>
      {phone && typeof navigator.share === "function" && (
        <Button className="td-share" onClick={() => navigator.share({ text: `Run this in your app's folder:\n${command}` }).catch(() => {})}><Icon name="share" size={16} /> Share it to my computer</Button>
      )}
      <small>
        The first time, it opens your browser to connect. {codex ? "Uses the Codex you already have. It can't change anything, but it can read other files on your computer. " : "Uses the Claude Code you already have. It can read your code but can't change it. "}
        <button type="button" className="linkish" onClick={() => setCodex(!codex)}>{codex ? "Use Claude Code instead" : "Use Codex instead"}</button>
      </small>
    </div>
  );
}

type Later = (c: Drafted, says: [doing: string, done: string, back: string], path: string, body?: object, method?: string) => void;

function Detail({ app, c, later }: { app: WorkspaceApp; c: Drafted; later: Later }) {
  const { draft } = c;
  const [text, setText] = useState<string | null>(edits.get(draft.id) ?? null);
  const [fixing, setFixing] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const name = first(c);
  const change = (v: string | null) => {
    setText(v);
    if (v === null) edits.delete(draft.id);
    else edits.set(draft.id, v);
  };

  // The box grows with the words, so a long reply never scrolls inside itself.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  const changed = text !== null && text !== draft.reply;
  // Older requests from when everyone could read them: while only you can, a reply goes to that person.
  const only = c.private || Boolean(app.privateMode);
  const send = () => {
    if (!changed) change(null);
    const to = only ? (c.from ? ` to ${name}` : "") : null;
    later(c, to === null ? ["Posting…", "Posted", "Not posted. Your draft is still here."] : [`Sending${to}…`, `Sent${to}`, "Not sent. Your draft is still here."], `/drafts/${draft.id}/send`, changed ? { body: text } : {});
  };
  const facts = [timeAgo(c.at), c.screen, c.using].filter((x): x is string => Boolean(x));
  return (
    <>
      <header className="td-who">
        <Face c={c} big />
        <span className="grow"><b>{name}</b><small>{facts.map((f) => <span key={f}>{f}</span>)}</small></span>
        <Link to={appUrl(app.id, `/r/${c.id}`)} className="td-ref" title="See the whole conversation">{c.ref}</Link>
      </header>
      {c.stuck && <p className="td-stuck"><Icon name="warn" size={15} /> Still stuck after your fix{c.fixAt ? ` on ${new Date(c.fixAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}` : ""}</p>}
      <p className="td-say" data-long={c.message.length > 160 || undefined}>{c.message}</p>
      {!c.message.includes(c.title.replace(/…$/, "")) && <p className="td-about">They first wrote: “{c.title}”</p>}
      {draft.cause && (
        <div className="td-cause">
          <div className="grow">
            <b>{draft.kind === "bug" ? (c.stuck ? "What the fix may have missed" : "Likely cause") : `What ${draft.agent} found`}</b>
            <p>{draft.cause}</p>
            {draft.files.length > 0 && <ul className="td-files" aria-label="Files it looked at">{draft.files.map((f) => <li key={f}><code>{f}</code></li>)}</ul>}
          </div>
          {draft.kind === "bug" && <Button size="sm" onClick={() => setFixing(true)}>Get fix prompt</Button>}
        </div>
      )}
      {draft.reply ? (
        <>
          <label className="td-label" htmlFor={`reply-${c.id}`}>Draft by {draft.agent}. {only ? `Only ${c.from ? name : "this person"} will see it.` : `Anyone using ${app.name} can read it.`}</label>
          {text === null ? (
            <p className="td-draft" id={`reply-${c.id}`}>{draft.reply}</p>
          ) : (
            <textarea ref={box} id={`reply-${c.id}`} className="td-draft td-edit" autoFocus rows={1} maxLength={2000} value={text} onChange={(e) => change(e.target.value)} />
          )}
          <div className="td-btns">
            <Button kind="primary" disabled={text !== null && !text.trim()} onClick={send}>{only ? "Send reply" : "Post publicly"}</Button>
            {text === null ? <Button onClick={() => change(draft.reply ?? "")}>Edit</Button> : <Button onClick={() => change(null)}>{changed ? "Discard changes" : "Cancel"}</Button>}
            {text === null && <Button kind="quiet" onClick={() => later(c, ["Moving to Requests…", "Moved to Requests", "Back on Today"], `/drafts/${draft.id}/dismiss`)}>Later</Button>}
          </div>
        </>
      ) : (
        <div className="td-btns">
          <Button kind="primary" onClick={() => later(c, ["Closing…", "Closed", "Still open"], `/requests/${c.id}`, { status: "closed" }, "PATCH")}>Close it</Button>
          <Link to={appUrl(app.id, `/r/${c.id}`)} className="btn btn-default">Reply yourself</Link>
        </div>
      )}
      {fixing && <BuildDialog app={app} r={{ id: c.id, number: c.number, title: c.title, private: c.private, status: c.status, votes: c.people } as Req} fix onClose={() => setFixing(false)} />}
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
        <Link to={appUrl(app.id, `/r/${c.id}`)} className="td-title">Is “{c.title}” live?</Link>
        <small>{people(c.people)} asked for it. Commit <code>{c.sha}</code> mentions it.</small>
      </span>
      <span className="td-pair">
        <Button size="sm" kind="quiet" busy={busy} onClick={no}>Not yet</Button>
        <Button size="sm" disabled={busy} onClick={onYes}>Yes, tell {c.people === 1 ? "them" : `all ${c.people}`}…</Button>
      </span>
    </div>
  );
}

/** The words people get. They start from the commit, so they're always shown before anything is sent. */
function TellDialog({ app, c, onClose, onDone }: { app: WorkspaceApp; c: LiveCheck; onClose: () => void; onDone: () => void }) {
  // A note that only repeats the title says nothing: better to ask for one.
  const plain = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const [note, setNote] = useState(c.note && plain(c.note) !== plain(c.title) ? c.note : "");
  const guess: Kind | null = c.stuck || c.asks ? "broken" : (c.kind ?? null);
  const [kind, setKind] = useState<Kind | null>(guess);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const fail = useFail();
  const tell = async () => {
    if (!kind) return setMissing(true);
    setBusy(true);
    try {
      const out = await appApi<{ notified: number }>(app.id, `/live/${c.id}`, { method: "POST", body: { live: true, note, bug: kind === "broken" } });
      toast(`${people(out.notified)} told it's live`);
      onDone();
    } catch (e) {
      fail(e);
      setBusy(false);
    }
  };
  const everyone = c.people === 1 ? "them" : `all ${c.people}`;
  return (
    <Dialog title={`Tell ${people(c.people)} it's live`} onClose={onClose}>
      <KindChoice value={kind} guess={guess} missing={missing} onPick={(k) => { setKind(k); setMissing(false); }} />
      <label className="td-label" htmlFor="tell-note">Add a note (optional)</label>
      <textarea id="tell-note" className="input" rows={2} maxLength={500} placeholder="For example: update the app, then look in Settings." value={note} onChange={(e) => setNote(e.target.value)} />
      <p className="td-label td-seen">What they'll see in {app.name}</p>
      <div className="td-preview">
        {!kind ? <p>Say what it was, and you'll see it here.</p> : kind === "broken" ? <><small>We think this is fixed</small><b>Is it working now?</b><p>You told us: “{c.title}”</p></> : <><small>You asked for</small><b>{c.title}</b><p className="td-islive"><Icon name="check" size={14} /> It's live</p></>}
        {kind && note.trim() && <p>{note.trim()}</p>}
      </div>
      <p className="muted small">It goes out once and can't be taken back.</p>
      <div className="dialog-actions">
        <Button kind="quiet" onClick={onClose}>Cancel</Button>
        <Button kind="primary" busy={busy} onClick={tell}>Tell {everyone}</Button>
      </div>
    </Dialog>
  );
}
